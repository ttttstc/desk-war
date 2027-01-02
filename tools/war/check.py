"""Measure server response bodies for the supplied site and the reduced build."""
import argparse
import re
from collections import Counter
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import gzip
import hashlib
import json
from pathlib import Path
import threading
from urllib.parse import urlsplit
import zlib

from playwright.sync_api import sync_playwright
import build

ROUTES = ('gunship/?ac130', 'gunship/?campaign=convoy', 'sniper/', 'submarine/?campaign')
PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
MIB = 2**20


@contextmanager
def serve(root):
    # Disable HTTP revalidation hits in both cases. A repeat visit has to rely
    # on the game's cache. Requests from service workers count as transfers too.
    traffic = []

    class Handler(SimpleHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'
        extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

        def __init__(self, *args):
            super().__init__(*args, directory=str(root))

        def do_GET(self):
            del self.headers['If-Modified-Since']
            super().do_GET()

        def copyfile(self, source, outputfile):
            # Count bytes written, including partially streamed background
            # transfers when the observation stops partway through a file.
            row = [urlsplit(self.path).path, 0]
            traffic.append(row)
            try:
                while chunk := source.read(64 * 1024):
                    row[1] += outputfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

        def log_message(self, *args):
            pass

    class Server(ThreadingHTTPServer):
        request_queue_size = 96

    with Server(('127.0.0.1', 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/', traffic
        finally:
            server.shutdown()
            thread.join()


def enter(page, route, touch, reduced=False):
    def press(css):
        button = page.locator(css + ':visible').first
        button.tap() if touch else button.click()

    page.wait_for_function('()=>window.ready', timeout=90000)
    page.wait_for_timeout(320)
    if reduced:
        title = page.locator('.scr.on h1:visible').first
        assert title.evaluate('''el => {
          const r=el.getBoundingClientRect()
          return parseFloat(getComputedStyle(el).fontSize) <= Math.max(34, Math.min(52,innerHeight*.09))
            && r.left>=-1 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1
        }'''), (route, title.inner_text())
    if route.startswith('gunship/'):
        if 'ac130' in route:
            press('[data-a=play]')
            page.wait_for_function('()=>app.UI.cur==="start"')
        press('[data-a=fly]')
        page.wait_for_function('()=>["mode","story"].includes(app.UI.cur)||app.Game.state==="play"')
        if page.evaluate('()=>app.UI.cur==="mode"'):
            press('[data-pick=casual]')
        page.wait_for_timeout(550)
        if page.locator('[data-a=skip]:visible').count():
            press('[data-a=skip]')
    else:
        press('[data-a=play]')
    page.wait_for_function('()=>app.Game.state==="play"', timeout=30000)
    if touch:
        page.locator('#touch [data-t=fire]').first.wait_for(state='visible')
    page.wait_for_timeout(3500)


def shoot(page, route):
    if route == 'sniper/':
        page.locator('#touch [data-t=scope]').first.tap()
        page.wait_for_timeout(820)
    session = page.context.new_cdp_session(page)
    box = page.locator('#touch [data-t=fire]').first.bounding_box()
    touch = {'x': box['x'] + box['width']/2, 'y': box['y'] + box['height']/2}
    session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [touch]})
    page.wait_for_timeout(280)
    session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    session.detach()
    page.wait_for_function('()=>app.Game.stats.shots>0||app.Game.stats.fired>0', timeout=5000)
    page.wait_for_timeout(1750)


def summarize(traffic):
    return {'requests': len(traffic), 'bytes': sum(size for _, size in traffic)}


def verify_assets(browser, root, source):
    """Exercise the real browser decoders against both original graphics tiers."""
    def pack(text):
        data = text.split('define_PACK_default={files:', 1)[1]
        full, split = json.JSONDecoder().raw_decode(data)
        lite, size = json.JSONDecoder().raw_decode(data[split+6:])
        tail = data[split+6+size:]
        sharp = json.JSONDecoder().raw_decode(tail[7:])[0] if tail.startswith(',sharp:') else {}
        return full, lite, sharp

    jobs = []
    checked = 0
    for game in ('sniper', 'submarine'):
        ref = pack((source / game / build.MAIN[game]).read_text('utf8'))
        module = max((root / game).glob('code-*.bin'), key=lambda f: f.stat().st_size)
        actual = pack(gzip.decompress(module.read_bytes()).decode())
        assert actual[2] == ref[2]
        for filename in {f for group in ref[2].values() for f in group.values()}:
            rel = Path(game, 'a', filename)
            assert (source / rel).read_bytes() == (root / rel).read_bytes(), rel
            checked += 1
        for tier in (0, 1):
            for key, (filename, compressed) in ref[tier].items():
                if key.startswith('data/snd/'):
                    continue
                entry = actual[tier][key]
                data = (source / game / 'a' / filename).read_bytes()
                expected = zlib.decompress(data) if compressed else data
                if len(entry) > 2 or key == 'data/world/sky.bin':
                    sky = key == 'data/world/sky.bin'
                    if sky:
                        expected = zlib.decompress(expected)
                    jobs.append([game + '/a/' + entry[0], entry, 'sky' if sky else 'model', expected])
                else:
                    body = (root / game / 'a' / entry[0]).read_bytes()
                    assert (zlib.decompress(body) if entry[1] else body) == expected, key
                checked += 1
    for path in (source / build.GUN / 'data').rglob('*'):
        if not path.is_file() or path.suffix not in build.ASSETS:
            continue
        rel = path.relative_to(source)
        if {'story', 'hangar', 'snd'} & set(rel.parts):
            continue
        if path.parent.name == 'veh' and path.suffix == '.bin':
            jobs.append([rel.as_posix(), None, 'car', gzip.decompress(path.read_bytes())])
        elif path.name == 'shaders.json':
            assert zlib.decompress((root / rel.with_suffix('.z')).read_bytes()) == path.read_bytes()
        else:
            assert (root / rel).read_bytes() == path.read_bytes(), rel
        checked += 1
    with serve(root) as (url, _):
        page = browser.new_page()
        page.goto(url)
        page.add_script_tag(url=url + 'boot.js')
        page.add_script_tag(path=str(build.HERE / 'vehicles.js'))
        for path, entry, kind, data in jobs:
            actual = page.evaluate("""async ([path,entry,kind])=>{
              const response=await fetch(path);
              if(!response.ok)throw Error(path);
              let bytes;
              if(kind==='model'){
                entry[2]='../'+path.split('/')[0]+'/a/'+entry[2];
                bytes=await (await WarAssets.decode(response,entry)).arrayBuffer();
              }else if(kind==='sky'){
                const decoded=new Response(response.body.pipeThrough(new DecompressionStream('deflate')));
                bytes=WarAssets.lighting(new Uint8Array(await decoded.arrayBuffer())).buffer;
              }else{
                const b=await response.arrayBuffer();
                const tail=path.includes('/lite/') ? null :
                  await (await fetch(path.replace('/veh/','/lite/veh/'))).arrayBuffer();
                bytes=await unpackVehicle({b,tail});
              }
              const hash=await crypto.subtle.digest('SHA-256',bytes);
              return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
            }""", [path, entry, kind])
            assert actual == hashlib.sha256(data).hexdigest(), path
        page.close()
    print(f'{checked} graphics and data checks, {len(jobs)} decoded in Chrome', flush=True)


def measure(browser, url, traffic, route, reduced, desktop=False):
    context = browser.new_context(viewport={'width': 1280, 'height': 720}) if desktop else browser.new_context(
        viewport={'width': 844, 'height': 390}, screen={'width': 844, 'height': 390},
        is_mobile=True, has_touch=True, device_scale_factor=2, user_agent=PHONE)
    page = context.new_page()
    if reduced:
        page.add_init_script("""window.audioStarts=0;
          for(const key of ['Audio','AudioContext','OfflineAudioContext']){
            if(window[key])window[key]=new Proxy(window[key],{
              construct(t,args){window.audioStarts++;return Reflect.construct(t,args)}
            });
          }""")
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:180]))
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.on('console', lambda m: errors.append(m.text[:180]) if m.type == 'error' or
            (m.type == 'warning' and m.text.startswith(('rehearsal', 'playing without sound', 'late audio',
               'sharp ', 'vehicle ', 'ship file', 'reinforcements'))) else None)
    rows = []
    try:
        for visit in (('desktop',) if desktop else ('first', 'repeat')):
            traffic.clear()
            page.goto(url + route, wait_until='domcontentloaded')
            enter(page, route, not desktop, reduced)
            if reduced:
                assert page.locator('html').get_attribute('lang') == 'zh-CN'
                visible = page.locator('body').inner_text()
                goal = ('拦截车队' if route.startswith('gunship/') else
                        '剩余敌人' if route.startswith('sniper/') else '击沉')
                assert goal in visible, (route, visible)
                assert not re.search(r'Stop the convoy|Nightjar|Thistle|hostiles? left|cargo ships', visible)
            row = dict(route=route, visit=visit, start=summarize(traffic))
            if desktop:
                # The original other.js arms a timer after a successful start.
                page.wait_for_timeout(24000)
                row['after_24s'] = summarize(traffic)
                if reduced and route == 'sniper/':
                    page.wait_for_function('()=>app.Sharp.done>0 && app.Sharp.left===0', timeout=90000)
                    row['initial_hd'] = summarize(traffic)
                    first = page.evaluate('()=>app.Sharp.done')
                    page.mouse.click(640, 360)
                    page.wait_for_function('t=>app.G.zoom>1 && app.Sharp.done>t && !app.Sharp.left',
                                           arg=first, timeout=60000)
                    row['scoped_hd'] = summarize(traffic)
            else:
                shoot(page, route)
                row['after_shot'] = summarize(traffic)
            row['paths'] = dict(Counter(path.split('/')[1] for path, _ in traffic))
            print(json.dumps(row), flush=True)
            rows.append(row)
            assert not errors, errors[:5]
            if reduced:
                assert page.evaluate('()=>audioStarts===0&&!app.Snd.ctx&&!document.querySelector("#vol,[data-a=sound]")')
                assert page.evaluate('()=>!!navigator.serviceWorker.controller')
                allowed = {route.split('/')[0], 'boot.js', 'sw.js', 'joint.js'}
                assert not set(row['paths']) - allowed, row
                if visit == 'repeat':
                    assert row['start']['bytes'] < MIB, row
                if not desktop:
                    budget = {'gunship': 14, 'sniper': 32, 'submarine': 7.5}[route.split('/')[0]]
                    assert row['start']['bytes'] < budget*MIB, row
    finally:
        context.close()
    return rows


def run(browser, root, reduced):
    assert (root / 'index.html').is_file()
    rows = []
    with serve(root) as (url, traffic):
        if reduced:
            for path in root.rglob('*'):
                if not path.is_file():
                    continue
                assert path.suffix.lower() not in {'.mp3', '.wav', '.ogg', '.m4a', '.aac', '.mp4'}, path
                assert not {'snd', 'hangar', 'story'} & set(path.relative_to(root).parts), path
                if path.suffix == '.bin':
                    with path.open('rb') as handle:
                        assert handle.read(3) != b'ID3', path
            page = browser.new_page()
            page.goto(url)
            assert page.locator('nav a').evaluate_all('a=>a.map(e=>e.getAttribute("href"))') == list(ROUTES)
            page.wait_for_timeout(1000)
            assert [path for path, _ in traffic] == ['/'], traffic
            print('selector', summarize(traffic), flush=True)
            page.close()
        for route in ROUTES:
            rows.extend(measure(browser, url, traffic, route, reduced))
        for route in (ROUTES[1:] if reduced else ROUTES[1:2]):
            rows.extend(measure(browser, url, traffic, route, reduced, desktop=True))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build', type=Path)
    parser.add_argument('--compare', type=Path, help='also run the original local site')
    parser.add_argument('--assets', type=Path, help='check original site assets, including desktop graphics')
    parser.add_argument('--report', type=Path, help='write a new JSON file with the measured response sizes')
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', args=[
            '--no-proxy-server', '--mute-audio', '--use-angle=d3d11', '--enable-gpu',
            '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ])
        result = {'chrome': browser.version}
        if args.assets or args.compare:
            verify_assets(browser, args.build.resolve(), (args.assets or args.compare).resolve())
        if args.compare:
            print('original', flush=True)
            result['original'] = run(browser, args.compare.resolve(), False)
        print('reduced', flush=True)
        result['reduced'] = run(browser, args.build.resolve(), True)
        browser.close()
    if args.report:
        with args.report.open('x', encoding='utf-8') as report:
            json.dump(result, report, indent=2)
            report.write('\n')


if __name__ == '__main__':
    main()
