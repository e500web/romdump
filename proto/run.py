import sys, threading, http.server, functools, os, time
from playwright.sync_api import sync_playwright
kind, wav, limit = sys.argv[1], sys.argv[2], float(sys.argv[3])
S=os.path.dirname(os.path.abspath(__file__))
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,p):
        p=p.split('?')[0]
        return os.path.join(S,'wav',p[5:]) if p.startswith('/wav/') else os.path.join(S,kind,'out','wwwroot',p.lstrip('/') or 'index.html')
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin'); self.send_header('Cross-Origin-Embedder-Policy','require-corp'); super().end_headers()
    def log_message(self,*a): pass
H.extensions_map['.wasm']='application/wasm'; H.extensions_map['.js']='text/javascript'
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True); pg=b.new_page()
    log=[]
    pg.on('console',lambda m:log.append(m.text)); pg.on('pageerror',lambda e:log.append('PAGEERR '+str(e)))
    pg.goto(f'http://127.0.0.1:{srv.server_port}/')
    try:
        pg.wait_for_function('window.ready',timeout=30000)
        pg.evaluate("u=>{window.res=null;go(u).then(r=>window.res=r,e=>window.res='ERR '+e+(e.stack||''))}",f'/wav/{wav}')
        t=time.time()
        while time.time()-t<limit:
            r=pg.evaluate('window.res')
            if r: break
            time.sleep(.5)
        print(kind,wav,r or f'TIMEOUT after {limit}s')
    except Exception as e: print('EXC',e)
    print('\n'.join(log[:3]+['...']+log[-6:]))
    b.close()
