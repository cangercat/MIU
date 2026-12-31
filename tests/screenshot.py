"""Real desktop peer. No desktop capture or operating system clipboard access."""
from pathlib import Path
import struct
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "examples"))
from miu_client import Miu, MiuError


def main():
    exe, profile, *app = sys.argv[1:]
    data = sys.stdin.buffer.read()
    with Miu(exe, app=app[0] if app else None) as miu:
        miu._args.append("--user-data-dir=" + profile)
        miu.prepare()
        peer = miu._child.pid
        png = miu.mask(data)
        assert miu.last_result["status"] == "masked" and miu.last_result["mode"] == "auto"
        assert miu.last_result["masks"] == len(miu.last_result["boxes"]) > 0
        def send(out):
            sys.stdout.buffer.write(struct.pack(">I", len(out)) + out)
        send(png)
        try:
            miu.mask(b"\x22\x44\x55\xff" * (320*180), format="rgba",
                     width=320, height=180, profile="right")
            raise AssertionError("a fixed guard turned a blank scan into a success")
        except MiuError as error:
            assert str(error) == "NO_UID", str(error)
            assert miu.last_result is None
        for fmt, raw in [("rgba", b"\x12\x34\x56\xff"), ("bgra", b"\x56\x34\x12\xff")]:
            out = miu.mask(raw * (1024*600), format=fmt, width=1024, height=600,
                           mode="fixed", areas=[dict(x=2, y=8, width=10, height=6)])
            assert miu.last_result["masks"] == 1 and miu.last_result["mode"] == "fixed"
            assert miu._child.pid == peer
            send(out)
        for name in ("uid.avif", "uid.jxl"):
            fixture = (Path(__file__).parent / "fixtures" / name).read_bytes()
            result = miu.mask(fixture, mode="fixed", areas=[dict(x=2, y=8, width=10, height=6)])
            assert result.startswith(b"\x89PNG\r\n\x1a\n")
            assert miu.last_result["status"] == "masked" and miu.last_result["masks"] == 1
        try:
            miu.mask(b"no image header here" * 3)
            raise AssertionError("invalid input was released")
        except MiuError as error:
            assert str(error) == "UNSUPPORTED", str(error)
            assert miu.last_result is None
    # Some integrations send the first frame directly, without prepare.
    with Miu(exe, app=app[0] if app else None) as first:
        first._args.append("--user-data-dir=" + profile + "-direct")
        send(first.mask(data))
        assert first.last_result["id"] == 1 and first.last_result["status"] == "masked"


if __name__ == "__main__":
    main()
