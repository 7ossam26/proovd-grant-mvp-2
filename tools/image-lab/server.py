"""Run with python tools/image-lab/server.py. Inputs are only held in memory."""
import base64
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit

from PIL import Image, UnidentifiedImageError
from compress import encode_image

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT.parents[1] / "frontend/public"
SAMPLES = {
    "/portrait.jpg": PUBLIC / "campaign-reference/assets/2bb088f4b33bdec910ad83fe7233be41.jpg",
    "/course.png": PUBLIC / "campaign-reference/assets/course-thumbnail.png",
    "/logo.png": PUBLIC / "assets/proovd-logo.png",
}
SLOTS = BoundedSemaphore(1)
PORT = 5186


class Lab(BaseHTTPRequestHandler):
    def trusted(self):
        host = self.headers.get("Host")
        origin = self.headers.get("Origin")
        return host in (f"127.0.0.1:{PORT}", f"localhost:{PORT}") and (not origin or origin == f"http://{host}")

    def send(self, body, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.trusted():
            return self.send_error(403)
        path = urlsplit(self.path).path
        if path == "/":
            self.send((ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")
        elif path in SAMPLES:
            self.send(SAMPLES[path].read_bytes(), "image/jpeg" if path.endswith(".jpg") else "image/png")
        else:
            self.send_error(404)

    def do_POST(self):
        if not self.trusted():
            return self.send_error(403)
        if self.path not in ("/encode/strict", "/encode/exact", "/encode/compact"):
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
        except ValueError:
            size = 0
        if not 0 < size <= 32 * 1024 * 1024:
            return self.send_error(413)
        if not SLOTS.acquire(blocking=False):
            return self.send(b"An image is already processing. Try again when it finishes.", "text/plain", 429)
        try:
            data = self.rfile.read(size)
            result, winner = encode_image(data, self.path.rsplit("/", 1)[1])
            result["mime"] = "image/webp"
            result["image"] = base64.b64encode(winner).decode("ascii")
            self.send(json.dumps(result).encode(), "application/json")
        except ValueError as error:
            self.send(str(error).encode(), "text/plain; charset=utf-8", 422)
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError):
            self.send(b"This image could not be decoded safely.", "text/plain; charset=utf-8", 422)
        finally:
            SLOTS.release()


if __name__ == "__main__":
    print(f"Image lab at http://localhost:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Lab).serve_forever()
