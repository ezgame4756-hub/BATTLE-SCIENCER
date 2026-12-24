"""Start a local-only web server and open the game."""
import functools
import http.server
import os
import threading
import webbrowser

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
try:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 4185), handler)
except OSError:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
url = f'http://127.0.0.1:{server.server_address[1]}/'
print('배틀 싸이언서 실행 중:', url, flush=True)
print('게임을 끝내려면 이 창을 닫거나 Ctrl+C를 누르세요.', flush=True)
threading.Timer(.5, lambda: webbrowser.open(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
