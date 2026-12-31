"""Python 3.9+. Launch one trusted MIU installation. All captures stay in memory."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import struct
import subprocess
import threading
from time import monotonic


class MiuError(Exception):
    pass


class Miu:
    """A custom timeout in seconds overrides both the cold and warm request budgets."""

    def __init__(self, executable, *, timeout=None, app=None):
        if timeout is not None and not 0 < timeout <= threading.TIMEOUT_MAX:
            raise ValueError("timeout must be a positive number of seconds within threading.TIMEOUT_MAX")
        self._exe = str(Path(executable).resolve(strict=True))
        self._args = [self._exe]
        if app is not None:  # Unpackaged Electron during development only.
            self._args.append(str(Path(app).resolve(strict=True)))
        self._args.append("--miu-stdio")
        self._timeout = timeout
        self._last_processed = None
        self._child = None
        self._lock = threading.Lock()
        self._serial = 0
        self.last_result = None

    def _start(self):
        env = {k:v for k,v in os.environ.items()
               if k.upper() not in {"ELECTRON_RUN_AS_NODE", "NODE_OPTIONS"}}
        self._child = subprocess.Popen(self._args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                       stderr=subprocess.DEVNULL, env=env, shell=False,
                                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))

    def _read(self, size):
        data = self._child.stdout.read(size)
        if len(data) != size:
            raise MiuError("DISCONNECTED")
        return data

    @contextmanager
    def _request_slot(self):
        if not self._lock.acquire(blocking=False):
            raise MiuError("BUSY")
        expired = False
        self.last_result = None
        try:
            # A connected peer can unload its renderer after a period of inactivity.
            now = monotonic()
            cold = self._last_processed is None or now - self._last_processed >= 75
            deadline = now + (self._timeout if self._timeout is not None else (420 if cold else 90))
            if self._child is None:
                self._start()
            child = self._child

            def expire():
                nonlocal expired
                expired = True
                child.kill()

            remaining = deadline - monotonic()
            if remaining <= 0:
                child.kill()
                raise MiuError("TIMEOUT")
            timer = threading.Timer(remaining, expire)
            timer.daemon = True
            timer.start()
            try:
                yield child
            finally:
                # cancel() alone cannot stop a callback that has already started.
                # Finish it before the next request can reuse this process.
                timer.cancel()
                timer.join()
            now = monotonic()
            if expired or now >= deadline:
                raise MiuError("TIMEOUT")
            self._last_processed = now
        except BaseException as e:
            self.last_result = None
            if expired and isinstance(e, Exception):
                self.close()
                raise MiuError("TIMEOUT") from None
            if isinstance(e, MiuError) and str(e) in {"NO_UID", "REVIEW_REQUIRED"}:
                self._last_processed = monotonic()
            elif not isinstance(e, MiuError) or str(e) not in {"WINDOW_DENIED", "WINDOW_UNAVAILABLE", "AMBIGUOUS_WINDOW"}:
                self.close()
            raise
        finally:
            self._lock.release()

    def _request(self, op, data=b"", **options):
        with self._request_slot() as child:
            if self._serial == 0:
                greeting = self._read(5)
                if greeting[:2] == b"\r\n":
                    greeting = greeting[2:] + self._read(2)
                if greeting != b"MIU1\n":
                    raise MiuError("PROTOCOL")
            self._serial += 1
            meta = dict(options, v=1, op=op, id=self._serial, length=len(data))
            header = json.dumps(meta, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
            if len(header) > 16384 or len(data) > 96000000:
                raise MiuError("LIMIT")
            child.stdin.write(struct.pack(">I", len(header)) + header)
            child.stdin.write(data)
            child.stdin.flush()
            count, = struct.unpack(">I", self._read(4))
            if not 0 < count <= 65536:
                raise MiuError("PROTOCOL")
            result = json.loads(self._read(count))
            if result.get("v") != 1 or result.get("id") != self._serial:
                raise MiuError("PROTOCOL")
            if op == "prepare" and result.get("status") == "ready" and result.get("length") == 0:
                return
            if result.get("status") != "masked":
                raise MiuError(result.get("code", "FAILED"))
            n = result["length"]
            if result["type"] != "image/png" or result["masks"] < 1 or not 24 <= n <= 104857600:
                raise MiuError("PROTOCOL")
            png = self._read(n)
            if (png[:8] != b"\x89PNG\r\n\x1a\n" or
                    struct.unpack(">II", png[16:24]) != (result["width"], result["height"])):
                raise MiuError("PROTOCOL")
            self.last_result = result
            return png

    def prepare(self):
        """Run this off the UI thread when the player enables the checkbox."""
        return self._request("prepare")

    def mask(self, image, **options):
        """Pass encoded bytes, or BGRA/RGBA bytes with format, width and height."""
        return self._request("mask", bytes(image), **options)

    def capture(self, title, **options):
        """Exact window title. The first capture requires the user's permission."""
        return self._request("capture", title=title, **options)

    def close(self):
        child, self._child = self._child, None
        self._serial = 0
        self._last_processed = None
        if child is not None:
            try:
                child.stdin.close()
                child.wait(timeout=2)
            except (OSError, subprocess.TimeoutExpired):
                child.kill()
                try:
                    child.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    # Windows may still be releasing the process after kill().
                    # Reap it without replacing the original MIU result or error.
                    threading.Thread(target=child.wait, daemon=True).start()
            finally:
                child.stdout.close()

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()
