import sys,threading,http.server,os
from playwright.sync_api import sync_playwright
S=os.path.dirname(os.path.abspath(__file__)); mov,out=sys.argv[1:3]
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,p): return os.path.join(S,'dec','out','wwwroot',p.lstrip('/') or 'index.html')
    def do_POST(self):
        n=int(self.headers['Content-Length'])
        with open(os.path.join(S,'wav',out),'wb') as f:
            while n: d=self.rfile.read(min(n,1<<20)); f.write(d); n-=len(d)
        self.send_response(200); self.send_header('Content-Length','0'); self.end_headers()
    def log_message(self,*a): pass
H.extensions_map['.js']='text/javascript'
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True); pg=b.new_page(); pg.on('pageerror',lambda e:print('PAGEERR',e))
    pg.goto(f'http://127.0.0.1:{srv.server_port}/'); pg.wait_for_function('window.ready',timeout=10000)
    pg.set_input_files('#f',mov); print(pg.evaluate('go().catch(e=>"ERR "+e+e.stack)')); b.close()
