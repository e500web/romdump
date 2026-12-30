import subprocess,threading,http.server,os,sys,tempfile
S=os.path.dirname(os.path.abspath(__file__)); kind,wav,limit=sys.argv[1],sys.argv[2],float(sys.argv[3]); log=[]; done=threading.Event()
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,p):
        if p.startswith('/wav/'): return os.path.join(S,'wav',p[5:])
        return os.path.join(S,kind,'out','wwwroot',p.split('?')[0].lstrip('/') or 'index.html')
    def do_GET(self):
        if self.path.startswith('/log'): from urllib.parse import unquote; log.append(unquote(self.path[5:])); 'DONE' in self.path and done.set(); self.send_response(204); self.end_headers(); return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin'); self.send_header('Cross-Origin-Embedder-Policy','require-corp'); super().end_headers()
    def log_message(self,*a): pass
for e,t in {'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript'}.items(): H.extensions_map[e]=t
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    p=subprocess.Popen([r'C:\Program Files\Google\Chrome\Application\chrome.exe','--headless=new','--no-first-run','--user-data-dir='+d,f'http://127.0.0.1:{srv.server_port}/raw.html?wav={wav}'])
    ok=done.wait(limit); p.terminate(); p.wait()
print(kind,wav,'ok' if ok else 'TIMEOUT'); print('\n'.join(log[:2]+['...']+log[-3:]))
