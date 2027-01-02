"""Build an isolated, static, on-demand edition from the supplied local site.

Usage: python tools/war/build.py SOURCE_SITE NEW_DIRECTORY
"""
import argparse
from array import array
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct
import sys
import zlib

import localize

HERE = Path(__file__).resolve().parent
GUN = 'gunship/v-94973a40b1'
MAIN = {
    'gunship': 'v-94973a40b1/c-ffdc1a6d75/main.js',
    'sniper': 'main.0e961897f0.js',
    'submarine': 'main.c04e854d49.js',
}
CAMP = 'camp.0d7a195b4d.js'
MISSIONS = ('hotrun', 'convoy', 'rotors', 'blackout', 'whiteout', 'lastman')
ASSETS = {'.avif', '.bin', '.json', '.png', '.svg', '.webp', '.woff2', '.z'}
EXCLUDED_MISSIONS = ('{id:"boat",title:"Backwater",game:"boat",soon:!0},'
                     '{id:"apache",title:"Danger Close",game:"apache",soon:"named"},')


def once(text, old, new):
    """Reject changed source snapshots rather than silently shipping partial patches."""
    if text.count(old) != 1:
        raise ValueError(f'Expected one occurrence of {old!r}, found {text.count(old)}')
    return text.replace(old, new, 1)


def span(text, start, end, new):
    a = text.index(start)
    b = text.index(end, a + len(start))
    return once(text, text[a:b], new)


def digest(data):
    return hashlib.sha256(data).hexdigest()[:20]


def module(folder, source):
    data = gzip.compress(source.encode(), compresslevel=9, mtime=0)
    name = 'code-' + digest(data) + '.bin'
    (folder / name).write_bytes(data)
    return f'await WarAssets.run("{name}");'


def strip_bank(code, excluded):
    # Audio is stored in binary banks with opaque filenames.
    pattern = r'"data/snd/[^"]+":\["([^"]+)",[01]\],'
    names = re.findall(pattern, code)
    if len(names) not in (3, 5):
        raise ValueError('Unexpected sound manifest')
    excluded.update(names)
    return re.sub(pattern, '', code)


def silent_camp(code):
    code = re.sub(r'"[a-f0-9]{12}\.mp3"', 'null', code)
    return span(code, 'var Ms={},zs={},ei={}', 'var we=null,ai=-1', """
    var ei={},tt={
      begin(){},ready(){},stop(){},hush(){},talking:0,
      fresh(t,e){return performance.now()-(ei[t]??-1e9)<e*1e3},
      line(t){
        let e=Xt.say[t];
        if(!e)return 0;
        ei[t]=performance.now();
        if(e[2])q().UI.message(e[2],e[1]*1e3+900);
        return e[1];
      },
      snd(){return {set(){},stop(){}}}
    };""")


def glb_parts(path):
    """The supplied GLBs put compressed geometry between JSON and images."""
    raw = zlib.decompress(path.read_bytes())
    if raw[:4] != b'glTF':
        raise ValueError(path)
    json_end = 20 + struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:json_end])
    start = json_end + 8
    images = [doc['bufferViews'][image['bufferView']] for image in doc['images']]
    spans = sorted((start + v.get('byteOffset', 0), v['byteLength']) for v in images)
    return raw, [(start, spans[0][0] - start), *spans]


def lighting(path):
    # Both HDR layers have constant alpha. Encode RGB as deltas of the raw
    # float bit patterns. Integer arithmetic preserves all the original bits.
    raw = zlib.decompress(path.read_bytes())
    previous = (0, 0, 0)
    deltas = bytearray()
    for pixel in struct.iter_unpack('<4I', raw):
        if pixel[3] != 0x3f800000:
            raise ValueError('Unexpected HDR opacity')
        for c in range(3):
            deltas.extend(struct.pack('<I', (pixel[c] - previous[c]) & 0xffffffff))
        previous = pixel
    return zlib.compress(b''.join(deltas[i::12] for i in range(12)), 9)


def share_pack(code, bank, out, excluded, desktop):
    """Store each common mesh once. Keep both sets of original textures."""
    start = code.index('define_PACK_default={files:') + len('define_PACK_default={files:')
    full, size = json.JSONDecoder().raw_decode(code[start:])
    split = start + size
    if not code.startswith(',lite:', split):
        raise ValueError('Unexpected pack layout')
    lite, size = json.JSONDecoder().raw_decode(code[split+6:])
    end = split + 6 + size
    if code.startswith(',sharp:', end):
        sharp, _ = json.JSONDecoder().raw_decode(code[end+7:])
        desktop.update(out / f for group in sharp.values() for f in group.values())
    for key, mobile in lite.items():
        standard = full[key]
        desktop.add(out / standard[0])
        if not key.endswith('.glb') or not (mobile[1] and standard[1]):
            continue
        variants = [glb_parts(bank / entry[0]) for entry in (mobile, standard)]
        # The first range holds geometry. Identical AVIF material layers can
        # also travel in the same request, even at different offsets.
        parts = [[raw[i:i+n] for i, n in spans] for raw, spans in variants]
        same = [idx for idx, (a, b) in enumerate(zip(*parts)) if a == b]
        common = b''.join(parts[0][idx] for idx in same)
        if len(common) < 96*1024:
            continue
        shared = zlib.compress(common, 9)
        name = digest(shared) + '.bin'
        (out / name).write_bytes(shared)
        for entry, (raw, spans) in zip((mobile, standard), variants):
            # Keep the URLs used by the early loader. Cache keys include content.
            layout = [spans[idx] for idx in same]
            rest = bytearray()
            pos = 0
            for i, n in layout:
                rest.extend(raw[pos:i])
                pos = i+n
            rest.extend(raw[pos:])
            wrapper = zlib.compress(rest, 9)
            (out / entry[0]).write_bytes(wrapper)
            excluded.add(entry[0])
            entry.extend([name, layout])
    if 'data/world/sky.bin' in full:
        name = full['data/world/sky.bin'][0]
        (out / name).write_bytes(lighting(bank / name))
        excluded.add(name)
    return (code[:start] + json.dumps(full, separators=(',', ':')) + ',lite:' +
            json.dumps(lite, separators=(',', ':')) + code[end:])


def pack_vehicle(raw):
    # Each attribute already contains integer deltas. Zigzag and split into
    # byte planes so that the high bytes form long, compressible runs.
    pos = 4 + struct.unpack_from('<I', raw)[0]
    meta = json.loads(raw[4:pos])
    packed = bytearray(raw[:pos])
    for lod in meta['lods']:
        if pos == len(raw):
            break
        for name in ('pos', 'nrm', 'uv', 'id', 'belt', 'idx'):
            if name not in lod:
                continue
            dtype, count, size = lod[name]
            width = {'int8': 1, 'uint8': 1, 'int16': 2, 'uint16': 2, 'uint32': 4}[dtype]
            end = pos + count * size * width
            chunk = raw[pos:end]
            pos = end
            if width == 1:
                packed.extend(chunk)
                continue
            code = 'h' if width == 2 else 'i'
            signed = array(code, chunk)
            if sys.byteorder == 'big':
                signed.byteswap()
            shift = width * 8 - 1
            zig = array(code.upper(), ((v << 1) ^ (v >> shift) for v in signed))
            if sys.byteorder == 'big':
                zig.byteswap()
            buf = zig.tobytes()
            for channel in range(width):
                packed.extend(buf[channel::width])
    if pos != len(raw):
        raise ValueError('Invalid vehicle length')
    return gzip.compress(packed, compresslevel=7, mtime=0)


def vehicles(src, dest):
    for file in (src / 'veh').glob('*.bin'):
        high = gzip.decompress(file.read_bytes())
        low = gzip.decompress((src / 'lite/veh' / file.name).read_bytes())
        start = 4 + struct.unpack_from('<I', low)[0]
        if not high.endswith(low[start:]):
            raise ValueError(f'Cannot share vehicle LODs for {file.name}')
        for directory, data in [('veh', high[:start-len(low)]), ('lite/veh', low)]:
            path = dest / directory / file.name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(pack_vehicle(data))


def vehicle_decoder(code, worker=False):
    decoder = (HERE / 'vehicles.js').read_text('utf-8')
    if worker:
        return span(code, 'async function ye({b:e})', 'let r=new DataView(e).getUint32(0,!0)',
                    decoder + '\nasync function ye(input){let e=await unpackVehicle(input);')
    return span(code, 'async function wI({b:i})', 'let e=new DataView(i).getUint32(0,!0)',
                decoder + '\nasync function wI(input){let i=await unpackVehicle(input);')


def gunship(code):
    code = vehicle_decoder(code)
    code = once(code, 'gn(`data/veh/${t}.bin`).then(l=>tn.do("car",{b:l},{give:[l]}))',
                'Promise.all([gn(`data/veh/${t}.bin`),re.on?null:gn(`data/lite/veh/${t}.bin`)])'
                '.then(([b,tail])=>tn.do("car",{b,tail},{give:tail?[b,tail]:[b]}))')
    code = once(code, EXCLUDED_MISSIONS, '')
    code = span(code, 'story_checked:[3,', 'lost_friends:[', '')
    code = span(code, 'var T1={rotors:', 'UT=()=>', 'var T1={rotors:{after:"convoy"},'
                'blackout:{after:"rotors"},whiteout:{after:"blackout"}},NT=PT,Hz=/[?&]still\\b/.test(location.search),')
    code = span(code, 'Zr={},on={on:', 'wants(i){let t=T1', 'on={on:false,just:null,told:null,files(){return []},')
    code = span(code, 'async load(i){if(!T1[i])', 'try{let r=UT().filter(Boolean)', """
        async load(i){return !!T1[i]},
        async play(i){
          if(!T1[i])return false;
          this.just=null;this.told=i;this.on=true;
          Nt.unlock();Fe.hush();Pt.subtitle();Pt.wait(false);Pt.screen("story");
          let close;
          try{
            await new Promise(done=>{this.skip=done;close=briefing(i,done)});
          }finally{
            this.on=false;this.skip=null;close?.();
    """)
    code = span(code, '<video muted playsinline disablepictureinpicture', '<button class="act" data-a="skip">', '')
    code = once(code, 'data-a="skip">Skip</button>', 'data-a="skip">跳过</button>')
    panels = (HERE / 'panels.js').read_text('utf-8')
    code = span(code, ';var xn=i=>({value:i}),iu=', ';var yb={hotrun:', ';' + panels + '\nvar ni=hangar()')
    code = span(code, 'boat:{a:1.7778', 'lastman:{a:', '')
    code = once(code, 'boat:"Stop the barge",apache:"Find the missile",', '')
    # The module runs from a blob. Its sibling worker stays at its original URL.
    code = once(code, 'new URL("work.js",import.meta.url)',
                f'new URL("{Path(MAIN["gunship"]).parent.as_posix()}/work.js",document.baseURI)')
    # Keep the subtitle queue and its completion promises without audio.
    code = span(code, 'async open(i={}){try{aT(yp)', 'say:gz,',
                'async open(){},async need(){},async tale(){},play(){return wp},loop(){return wp},')
    code = span(code, 'async ahead(){let i=this.list', 'async fetch(i=this.at)', '')
    code = once(code, 'done:a,d:mz(i)', 'done:a,d:null')
    code = once(code, '<label for="vol">Sound</label><input id="vol" type="range" min="0" max="1" step=".05">', '')
    code = span(code, 'let t=je("#sens"),e=je("#vol")', 'let n=()=>{Be.state',
                'let t=je("#sens");t.value=Math.log(Nt.sens)/1.25;'
                't.oninput=()=>{Nt.sens=Ts.sens=Math.exp(t.value*1.25),Bp()};')
    code = once(code, 'await gn("data/shaders.json")', 'await wg("data/shaders.z","deflate")')
    code = once(code, '"people/people.z","shaders.json"', '"people/people.z","shaders.z"')
    code = once(code, 're.on?[...nS,"shaders.json"]:[]', 're.on?[...nS,"shaders.z"]:[]')
    # Keep the original late loader and its completion guard. Unlock it before
    # changing maps as well: World.use waits for first even from the title screen.
    code = once(code, '["Broken",()=>st.late(),10]',
                '["Broken",()=>Dt.mission.id==="convoy"&&!Yp?null:st.late(),10]')
    code = once(code, 'Yp||iE();_.on("phase",i=>{i.n>1&&window.whole&&Dt.ahead()});',
                'if(!Yp&&(Dt.mission.id!=="convoy"||Dt.phase>1))startLate();'
                'function startLate(skipMap=false){return Ze.lateJob??=iE(skipMap)}')
    code = once(code, 'async function iE(){', 'async function iE(skipMap=false){')
    code = once(code, 'await t(()=>st.late(i)),await t(()=>ge.late(i))',
                'skipMap||await t(()=>st.late(i)),await t(()=>ge.late(i))')
    # The first phase can also end by timeout without a single shot. Fetch before
    # its handover or immediately if the player damages an out-of-the-way building.
    code = once(code, 'w.hot=w.t,J.later(.9', 'startLate(),w.hot=w.t,J.later(.9')
    code = once(code, 's.due=[i.clone(),t]', 's.due=[i.clone(),t],startLate()')
    code = once(code, 'this.live&&this.done&&_.time-this.done>this.pause&&st.whole',
                'this.live&&this.done&&startLate();this.live&&this.done&&_.time-this.done>this.pause&&st.whole')
    code = once(code, 'await this.first,await this.tail',
                'startLate(true),await this.first,await this.tail')
    return code


def sniper(code):
    code = once(code, 'new Float32Array(raw2.buffer,0,w*h*8)', 'WarAssets.lighting(raw2)')
    code = once(code, 'f[1]&&r5.ok?new Response(r5.body.pipeThrough(new DecompressionStream("deflate"))):r5',
                'f[1]&&r5.ok?WarAssets.decode(r5,f):r5')
    # Use the engine's existing staged vehicle loader for the standalone game.
    # Last Man uses the helicopter during the story so it keeps its normal loader.
    code = once(code, 'EASY=!Lite.on,FIRST=', 'EASY=!Lite.on||!document.documentElement.classList.contains("camp"),FIRST=')
    code = once(code, 'Lite.on&&models.push(...behind.splice(0))',
                '!EASY&&models.push(...behind.splice(0))')
    code = once(code, 'Lite.on&&(Vehicles.spawn("snowmobile"', '!EASY&&(Vehicles.spawn("snowmobile"')
    code = once(code, 'soon(behind);Lite.fine()', 'Lite.fine()')
    # Phase 1 only finishes after an alert. Avoid polling while a player is
    # still on the title screen, and keep the original phase 2 readiness guard.
    code = once(code, 'Game.state==="play"&&Game.phase<2&&Game.t<10',
                'Game.state==="play"&&!Alert.on&&Game.phase<2&&Game.t<10')
    code = once(code, 'this.state="play",this.begin(1)', 'this.state="play",Sharp.started?.(),this.begin(1)')
    # Wrecks are invisible before a shot. Keep the original base materials
    # ready for immediate hits. Stream their desktop enhancement when aiming.
    code = once(code, 'async run(g){if(G=g,!want.length&&this.done)return;',
                '''async run(g,defer=false){if(G=g,!want.length&&this.done)return;
                let queued=want.splice(0);
                if(defer)queued=queued.filter(w=>{
                  if(!w.url.endsWith("_wreck.glb"))return true;
                  want.push(w);return false;
                });''')
    code = once(code, 'want.sort((a,b)=>rank(a.url)-rank(b.url))', 'queued.sort((a,b)=>rank(a.url)-rank(b.url))')
    code = once(code, 'for(let w of want.splice(0))', 'for(let w of queued)')
    code = span(code, 'FX.late(!0).then(()=>Promise.all([Promise.resolve(Snd.music', 'var raw=16,', '''
    FX.late(!0).then(async()=>{
      const story=!!app3.Camp;
      const playing=Lite.on||story||Game.state!=="title"
        ? Promise.resolve() : new Promise(done=>Sharp.started=done);
      const alerted=story||Alert.on ? Promise.resolve() : new Promise(done=>G2.on("alert",done));
      const aiming=Lite.on||story||Alert.on ? Promise.resolve() :
        Promise.race([alerted,new Promise(done=>G2.on("scope",done))]);
      const detailed=playing.then(()=>Sharp.run(G2,!Lite.on&&!story&&!Alert.on));
      await Promise.all([
        Promise.all([aiming,detailed]).then(()=>Sharp.run(G2)),
        alerted.then(()=>Vehicles.late(quiet2)).then(()=>{Sharp.hold=false;Ahead.end()})
      ]);
      return Sharp.run(G2);
    });''')
    code = span(code, 'async load(progress,o={}){typeof progress', '}}});init_define_PACK();init_define_PACK();var live=',
                'async load(){},play(){return quiet},loop(){return quiet},scope(){},'
                'blast(){},update(){},pause(){},mood(){},volume(){return 0}')
    code = once(code, '<label for="vol">Volume</label><input id="vol" type="range" min="0" max="1" step=".05">', '')
    code = once(code, 'let s=$("#sens"),v=$("#vol");', 'let s=$("#sens");')
    code = once(code, 'v.oninput=()=>window.app?.Snd?.volume?.(+v.value),', '')
    code = once(code, 'volume(){$("#vol").value=window.app?.Snd?.volume?.()??.85},', '')
    code = once(code, 'this.volume(),this.screen("pause")', 'this.screen("pause")')
    return code


def submarine(code):
    # The first two phases only use cargo vessels and the escort. Load the
    # remaining originals during the alarm, with a readiness barrier before
    # leaving the convoy. Keep the conservative startup on recovery devices.
    code = once(code, 'async late(){await Promise.all(KINDS3.map(loadModel));try{',
                '''reinforce(){
                  return this.pending ||= Promise.all(KINDS3.map(loadModel))
                    .then(()=>{this.reinforced=true})
                    .catch(e=>{this.pending=null;console.warn("reinforcements",e.message)});
                },
                async late(){if(Lite.safe)await this.reinforce();try{''')
    code = once(code, 'for(let k of KINDS3){let g4=new Rig(k).group',
                'for(let k of KINDS3){if(!models[k])continue;let g4=new Rig(k).group')
    code = once(code, 'step1(){let cargo=Ships.list.filter',
                'step1(){if(AI.alarmed&&!Ships.pending)Ships.reinforce();let cargo=Ships.list.filter')
    code = once(code, '!this.done&&h2>16&&(!left.length', '!this.done&&Ships.reinforced&&h2>16&&(!left.length')
    code = once(code, 'e2?.[1]&&r.ok?new Response(r.body.pipeThrough(new DecompressionStream("deflate"))):r',
                'e2?.[1]&&r.ok?WarAssets.decode(r,e2):r')
    code = once(code, 'Mission 1 of 8', 'Mission 1 of 6')
    code = span(code, 'async function fill2(o){', 'var Snd={lines:LINES', '')
    code = span(code, 'async load(o={}){try{wire(game)', 'say,mood(m)',
                'async load(){},late(){},play(){return quiet},loop(){return quiet},')
    code = span(code, 'say,mood(m){m=MOOD', 'clear(){let old=q2', 'say,mood(){},soon(){},')
    code = span(code, 'slam(k=1){if(!ready||!live2)', '},RADIO=1.2,todo=',
                'slam(){},update(dt=1/60){if(!held&&dt>0){now+=dt;speak()}},'
                'pause(on){held=!!on},unlock(){},settled:async()=>{}')
    code = once(code, '<button data-a="sound"></button>', '')
    code = once(code, 'this.sound(store2.mute?1:0),', '')
    code = span(code, 'sound(m){this.mute=!!m', 'device(){if(this.built)', '')
    code = span(code, 'if(a8==="sound")return this.sound', 'if(a8==="play"){if(Lite.pc', '')
    return code


def page(game, html, entry, version):
    html = once(html, '<script src="../card-music.js" async></script>',
                f'<script src="../../shell.js"></script><script src="../boot.js?v={version}"></script>')
    html = once(html, '<script type="module" src="../other.js"></script>', '')
    html = once(html, ' data-soon="boat apache"', '')
    html = once(html, f'<link rel="modulepreload" href="{MAIN[game]}"' +
                (' fetchpriority="high"' if game == 'gunship' else '') + '>', '')
    html = once(html, f'<script type="module" src="{MAIN[game]}"></script>',
                f'<script type="module">{entry}</script>')
    # Don't embed the original host in local previews.
    html = re.sub(r'<meta property="og:(?:image|url)"[^>]+>\s*', '', html)
    if game == 'gunship':
        html = once(html, 'localStorage["whitehot-campaign"]',
                    'localStorage[Q.has("ac130") ? "whitehot-ac130" : "whitehot-campaign"]')
        html = re.sub(r'snd/[a-z0-9_.]+ ', '', html)
        html = once(html, 'title: "shaders.json ', 'title: "shaders.z ')
        html = once(html, 'for (const k in FILES) {',
                    'if (!ENV) { FILES.ready = FILES.ready.split(" ").filter(f => '
                    '!/^world\\/b_(depot|hamlet)_x\\./.test(f)).join(" "); delete FILES.late; } '
                    'for (const k in FILES) {')
    elif game == 'sniper':
        html = once(html, f'<script type="module" src="{CAMP}"><\\/script>', '')
    styles = (HERE / 'screen.css').read_text('utf-8')
    html = once(html, '</head>', '<style>' + styles + '</style></head>')
    return localize.translate(game, html)


def copy_assets(src, dest, excluded):
    # Allow-list the three games, their common mission selector and no other lobby.
    for game in MAIN:
        for p in (src / game).rglob('*'):
            if not p.is_file():
                continue
            rel = p.relative_to(src).as_posix()
            if rel.startswith((GUN + '/c-6dfa3e5c86/', GUN + '/data/story/', GUN + '/data/hangar/')):
                continue
            if p.suffix not in ASSETS and rel != GUN + '/c-ffdc1a6d75/work.js':
                continue
            if rel.startswith(GUN + '/data/snd/') or p.name in excluded:
                continue
            out = dest / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            if p.name == 'work.js':
                out.write_text(vehicle_decoder(p.read_text('utf-8'), worker=True), encoding='utf-8')
            elif p.parent.name == 'veh' and p.suffix == '.bin':
                continue
            elif p.name == 'shaders.json':
                out.with_suffix('.z').write_bytes(zlib.compress(p.read_bytes(), 9))
            else:
                shutil.copyfile(p, out)
    vehicles(src / GUN / 'data', dest / GUN / 'data')
    (dest / 'media').mkdir()
    for mission in MISSIONS:
        for p in (src / 'media').glob(f's-{mission}-*'):
            if p.suffix in ('.webp', '.avif'):
                shutil.copyfile(p, dest / 'media' / p.name)
    joint = once((src / 'joint.js').read_text('utf-8'), EXCLUDED_MISSIONS, '')
    (dest / 'joint.js').write_text(localize.translate("joint", joint), encoding='utf-8')
    shutil.copyfile(HERE / 'index.html', dest / 'index.html')
    shutil.copyfile(HERE / 'boot.js', dest / 'boot.js')


def build(src, dest):
    src = src.resolve(strict=True)
    dest = dest.resolve()
    if dest == src or src in dest.parents or dest.exists():
        raise ValueError('Select a new output directory outside the source site.')
    for game, filename in MAIN.items():
        if not (src / game / filename).is_file():
            raise ValueError(f'Unsupported source: expected {game}/{filename}')
    dest.mkdir(parents=True)
    excluded = {'b9de8c1038b2.json'}
    desktop = set()
    pages = {}
    for game, filename in MAIN.items():
        folder = dest / game
        (folder if game == 'gunship' else folder / 'a').mkdir(parents=True)
        code = (src / game / filename).read_text('utf-8')
        html = (src / game / 'index.html').read_text('utf-8')
        entry = ''
        if game != 'gunship':
            code = share_pack(code, src / game / 'a', folder / 'a', excluded, desktop)
        if game == 'gunship':
            variants, _ = json.JSONDecoder().raw_decode(code.split('var nS=', 1)[1])
            desktop.update(dest / GUN / 'data' / f for f in variants)
            code = gunship(code)
        elif game == 'sniper':
            bank = src / game / 'a'
            code = sniper(strip_bank(code, excluded))
            # The pack's existing decompressor understands the second tuple value.
            shaders = bank / 'b9de8c1038b2.json'
            blob = zlib.compress(shaders.read_bytes(), 9)
            name = digest(blob) + '.bin'
            code = once(code, '["b9de8c1038b2.json",0]', f'["{name}",1]')
            (folder / 'a' / name).write_bytes(blob)
            camp = once((src / game / CAMP).read_text('utf-8'), 'Mission 8 of 8', 'Mission 6 of 6')
            desktop.update(folder / 'a' / f for f in re.findall(r'(?:plane|missile|cabin):\["(\w+\.bin)"', camp))
            entry = 'if(document.documentElement.classList.contains("camp"))' + module(folder, localize.translate("camp", silent_camp(camp)))
        else:
            code = submarine(strip_bank(code, excluded))
        entry += module(folder, localize.translate(game, code, main=True))
        pages[game] = (html, entry)
    copy_assets(src, dest, excluded)
    revisions = {}
    for p in sorted(dest.rglob('*')):
        if p.is_file() and p.suffix != '.html' and p.name != 'boot.js':
            revisions[p.relative_to(dest).as_posix()] = digest(p.read_bytes())
    worker = 'const revisions=' + json.dumps(revisions, separators=(',', ':')) + ';\n'
    worker += (HERE / 'worker.js').read_text('utf-8')
    (dest / 'sw.js').write_text(worker, encoding='utf-8')
    # Select the current worker before looking up assets reused across builds.
    version = digest(worker.encode() + (dest / 'boot.js').read_bytes())
    for game, (html, entry) in pages.items():
        (dest / game / 'index.html').write_text(page(game, html, entry, version), encoding='utf-8')
    total = sum(p.stat().st_size for p in dest.rglob('*') if p.is_file())
    extra = sum(p.stat().st_size for p in desktop if p.is_file())
    print(f'{len(revisions)} cacheable files, {total/2**20:.2f} MiB total, '
          f'{extra/2**20:.2f} MiB desktop variants, {(total-extra)/2**20:.2f} MiB remaining')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_site', type=Path)
    parser.add_argument('new_directory', type=Path)
    args = parser.parse_args()
    build(args.source_site, args.new_directory)
