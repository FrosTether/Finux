#!/usr/bin/env python3
"""Stand-in for llama-server, for testing the governor without a model."""
import http.server, json, sys, time

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        body = b'{"status":"ok"}'
        self.send_response(200); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        end = time.time() + float(sys.argv[2]) if len(sys.argv) > 2 else time.time() + 2
        while time.time() < end:  # burn CPU like a model would
            sum(i * i for i in range(20000))
        body = json.dumps({"choices": [{"message": {"role": "assistant", "content": "hi from fake Virgo"}}],
                           "echo": req}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)

class S(http.server.ThreadingHTTPServer): daemon_threads = True
S(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
