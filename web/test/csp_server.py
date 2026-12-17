import http.server, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "script-src 'self' 'sha256-'; require-trusted-types-for 'script'")
        super().end_headers()
http.server.HTTPServer(('localhost', 8766), H).serve_forever()
