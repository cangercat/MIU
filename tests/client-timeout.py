"""Offline adapter checks using in-memory replies and one deliberately stalled child."""
import base64
from contextlib import contextmanager
from io import BytesIO
import json
from pathlib import Path
import struct
import subprocess
import sys
import threading
import time
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "examples"))
import miu_client
from miu_client import Miu, MiuError

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==")


class SlowExit(unittest.TestCase):
    def test_slow_exit_does_not_replace_the_request_error(self):
        child = peer()
        done = threading.Event()

        def wait(timeout=None):
            if timeout is not None:
                raise subprocess.TimeoutExpired("MIU", timeout)
            done.set()

        child.wait.side_effect = wait
        with patch.object(miu_client.subprocess, "Popen", return_value=child):
            with Miu(sys.executable) as miu:
                with self.assertRaisesRegex(MiuError, "^STARTUP_TIMEOUT$"):
                    miu.capture("STARTUP_TIMEOUT")
                self.assertIsNone(miu.last_result)
                self.assertIsNone(miu._child)
        self.assertTrue(done.wait(5))
        child.kill.assert_called_once()


def peer(*args, **kwargs):
    child = Mock(stdout=BytesIO(b"\r\nMIU1\n"))
    request = bytearray()
    child.stdin.write.side_effect = request.extend

    def reply():
        end = 4 + struct.unpack(">I", request[:4])[0]
        q = json.loads(request[4:end])
        assert len(request) == end + q["length"]
        request.clear()
        title = q.get("title")
        if title == "disconnect":
            return
        r = dict(v=1, id=q["id"], length=0)
        if q["op"] == "prepare":
            r.update(status="ready")
        elif title in {"NO_UID", "WINDOW_DENIED", "STARTUP_TIMEOUT", "PROCESSING_TIMEOUT"}:
            r.update(status="review" if title == "NO_UID" else "error", code=title)
        else:
            r.update(status="masked", type="image/png", length=len(PNG), width=1, height=1, masks=1)
        header = json.dumps(r).encode()
        child.stdout = BytesIO(struct.pack(">I", len(header)) + header + PNG[:r["length"]])

    child.stdin.flush.side_effect = reply
    return child


@contextmanager
def client(**kwargs):
    with patch.object(miu_client.subprocess, "Popen", side_effect=peer), Miu(sys.executable, **kwargs) as m:
        yield m


class Deadlines(unittest.TestCase):
    def test_budget_for_each_operation(self):
        with patch.object(miu_client, "monotonic") as now, \
                patch.object(threading, "Timer", wraps=threading.Timer) as timer, client() as m:
            for request in (m.prepare, lambda: m.mask(b"frame"), lambda: m.capture("game")):
                now.return_value = 100
                request()
                self.assertEqual(timer.call_args.args[0], 420)
                now.return_value = 174
                request()
                self.assertEqual(timer.call_args.args[0], 90)
                now.return_value = 249
                request()
                self.assertEqual(timer.call_args.args[0], 420)
                m.close()

    def test_denial_before_start_and_review_after_scan(self):
        with patch.object(miu_client, "monotonic", return_value=100), \
                patch.object(threading, "Timer", wraps=threading.Timer) as timer, client() as m:
            for code in ("WINDOW_DENIED", "NO_UID"):
                with self.assertRaisesRegex(MiuError, code):
                    m.capture(code)
                self.assertEqual(timer.call_args.args[0], 420)
            m.prepare()
            self.assertEqual(timer.call_args.args[0], 90)

    def test_custom_budget_includes_launch(self):
        with patch.object(miu_client, "monotonic", side_effect=[0, 3, 4, 5, 5, 6, 81, 81, 82]), \
                patch.object(threading, "Timer", wraps=threading.Timer) as timer, client(timeout=90) as m:
            for remaining in (87, 90, 90):
                m.prepare()
                self.assertEqual(timer.call_args.args[0], remaining)

    def test_client_timeout(self):
        with Miu(sys.executable, app=__file__, timeout=0.5) as m:
            with self.assertRaisesRegex(MiuError, "^TIMEOUT$"):
                m.capture("hang")
            self.assertIsNone(m._child)
            self.assertIsNone(m.last_result)

    def test_peer_failures_are_distinct(self):
        with client() as m:
            for title, code in (("disconnect", "DISCONNECTED"), ("STARTUP_TIMEOUT", "STARTUP_TIMEOUT"),
                                ("PROCESSING_TIMEOUT", "PROCESSING_TIMEOUT")):
                with self.assertRaisesRegex(MiuError, "^" + code + "$"):
                    m.capture(title)
                self.assertIsNone(m._child)
            self.assertEqual(m.mask(b"frame"), PNG)

    def test_timeout_racing_a_complete_reply(self):
        # Model an expiry callback already running when cancel() is called.
        with client() as m:
            with patch.object(threading, "Timer") as timer:
                def finish_callback():
                    self.assertTrue(m._lock.locked())
                    timer.call_args.args[1]()
                timer.return_value.join.side_effect = finish_callback
                with self.assertRaisesRegex(MiuError, "^TIMEOUT$"):
                    m.mask(b"frame")
            self.assertIsNone(m.last_result)
            self.assertIsNone(m._child)
            self.assertEqual(m.mask(b"frame"), PNG)


if __name__ == "__main__":
    if sys.argv[1:] == ["--miu-stdio"]:
        sys.stdout.buffer.write(b"MIU1\n")
        sys.stdout.buffer.flush()
        time.sleep(5)
    else:
        unittest.main()
