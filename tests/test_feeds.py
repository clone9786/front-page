"""Feed parsing survives the usual broken XML, and the offline worker stays same-site."""
import http.client
import os
import sys
import time
import unittest
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import frontpage as fp  # noqa: E402


class FeedTest(unittest.TestCase):
    def test_xml_repair(self):
        bad = (b'\xef\xbb\xbf \n<?xml version="1.0"?><rss><channel><item><title>Mind &amp; Body &mdash; Q&A\x0b</title>'
               b'<link>https://x.y/?a=1&b=2</link></item></channel></rss>')
        with self.assertRaises(ET.ParseError):
            ET.fromstring(bad)
        root = ET.fromstring(fp.xml_repair(bad))
        self.assertEqual(root.find(".//title").text, "Mind & Body — Q&A")
        self.assertEqual(root.find(".//link").text, "https://x.y/?a=1&b=2")

    def test_offline_worker(self):
        sw = (HERE / "sw.js").read_text(encoding="utf-8")
        self.assertIn("url.origin !== self.location.origin", sw, "never cache other sites")


if __name__ == "__main__":
    unittest.main()


class RefusingSite(unittest.TestCase):
    """Once a site has refused a few requests to the end, the rest of that update's aren't sent."""
    def run_all(self, answer, n=130):
        from concurrent.futures import ThreadPoolExecutor
        from unittest import mock
        sent, out = [], []

        def urlopen(req, timeout=0):
            sent.append(req.full_url)
            raise answer(req.full_url)

        def one(i):
            try:
                fp.http_get(f"https://busy.example/{i}")
            except Exception as e:
                return e
        fp.HOST_REFUSED.clear()
        self.addCleanup(fp.HOST_REFUSED.clear)
        with mock.patch.object(fp.urllib.request, "urlopen", urlopen), mock.patch.object(fp.time, "sleep", lambda s: None), \
                mock.patch("builtins.print"), ThreadPoolExecutor(16) as ex:
            out = list(ex.map(one, range(n)))
        return sent, out

    def test_rate_limited_and_silent_sites_are_left_alone(self):
        for answer in (lambda u: urllib.error.HTTPError(u, 503, "busy", {}, None), lambda u: urllib.error.URLError(TimeoutError("timed out"))):
            sent, out = self.run_all(answer)
            self.assertLess(len(sent), 100)          # 650 before, for the rate limit
            self.assertGreater(sum(isinstance(e, fp.HostBusy) for e in out), 100)

    def test_a_plain_error_never_stops_a_site(self):
        sent, out = self.run_all(lambda u: urllib.error.HTTPError(u, 404, "no", {}, None), 30)
        self.assertEqual(len(sent), 30)
        self.assertFalse(any(isinstance(e, fp.HostBusy) for e in out))


class SlowSite(unittest.TestCase):
    """A site that trickles its answer is given up on; a normal or cut-off one behaves as before."""
    def serve(self, handler):
        import threading
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                try:
                    handler(self)
                except OSError:
                    pass

            def log_message(self, *a):
                pass
        srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
        srv.daemon_threads = True
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        return opener.open(f"http://127.0.0.1:{srv.server_port}/", timeout=5)

    def test_trickle_is_given_up_on(self):
        def trickle(h):
            h.send_response(200)
            h.end_headers()
            for _ in range(100):
                h.wfile.write(b"x")
                h.wfile.flush()
                time.sleep(0.05)
        with self.serve(trickle) as r:
            t = time.monotonic()
            with self.assertRaises(TimeoutError):
                fp.read_all(r, 0.3)
            self.assertLess(time.monotonic() - t, 2)

    def test_whole_and_cut_off(self):
        def send(n):
            def go(h):
                h.send_response(200)
                h.send_header("Content-Length", "200000")
                h.end_headers()
                h.wfile.write(b"y" * n)
            return go
        with self.serve(send(200000)) as r:
            self.assertEqual(len(fp.read_all(r, 5)), 200000)
        with self.serve(send(1000)) as r:
            with self.assertRaises(http.client.IncompleteRead):
                fp.read_all(r, 5)


class PageScriptTest(unittest.TestCase):
    def test_inline_script_parses(self):
        """A syntax error in frontpage.html's script blanks the whole app; catch it here."""
        import re
        import shutil
        import subprocess
        import tempfile
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        for i, js in enumerate(re.findall(r"<script>(.*?)</script>", html, re.S)):
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, "--check", f.name], capture_output=True, text=True)
            os.unlink(f.name)
            self.assertEqual(r.returncode, 0, f"script {i}: {r.stderr[:400]}")
        r = subprocess.run([node, "--check", str(HERE / "private.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:400])

    def test_private_code_is_separate(self):
        """The paused Private section loads on demand, so the main page stays within budget."""
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertNotIn("function pvLoad(", html)
        self.assertIn('"private.js', html)
        self.assertIn('"/private.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))
