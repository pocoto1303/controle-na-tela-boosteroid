import http.server, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self' 'unsafe-inline'; img-src 'none'")
        super().end_headers()
http.server.HTTPServer(('localhost', 8767), H).serve_forever()
