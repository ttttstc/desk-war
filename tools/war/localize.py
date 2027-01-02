"""Translate visible strings at build time. Ship no dictionary or observer."""
import json
from pathlib import Path
import re

DATA = json.loads(Path(__file__).with_name('zh-CN.json').read_text('utf-8'))
LABELS = DATA['labels']

# Thermal instruments keep the original bitmap font. Use the same dimensions
# for measuring and drawing Chinese markers so the collision checks still work.
HUD = """
zhLabel(value,scale,x,y,align,black,alpha){
 const c=this.c,d=this.d,size=Math.round(14*this.s*scale*d);
 c.save();
 c.font='700 '+size+'px system-ui,sans-serif';
 const w=c.measureText(value).width;
 if(x!==undefined){
  c.globalAlpha=alpha;
  c.textAlign='left';
  c.textBaseline='middle';
  c.lineJoin='round';
  c.lineWidth=2*this.rim;
  c.strokeStyle='rgba(0,0,0,.85)';
  c.fillStyle=black?'black':'white';
  const left=Math.round(x*d-align*w),mid=Math.round(y*d+size/2);
  if(!black)c.strokeText(value,left,mid);
  c.fillText(value,left,mid);
 }
 c.restore();
 return w/d;
},
"""

DYNAMIC = {
    'gunship': {
        'text(i,t,e,n=0,s=1,r=!1,a=1){': HUD + 'text(i,t,e,n=0,s=1,r=!1,a=1){if(/[一-鿿]/.test(i))return this.zhLabel(i,s,t,e,n,r,a);',
        'wide(i,t){let e=Math.round(14': 'wide(i,t){if(/[一-鿿]/.test(i))return this.zhLabel(i,t);let e=Math.round(14',
        '${vb[l.id]||""}': '${vb[l.id]===l.title?"":vb[l.id]||""}',
        'l.textContent=vb[e.id]||e.phases[0].task':
            'l.textContent=vb[e.id]||e.phases[0].task,l.hidden=l.textContent===e.title',
        'Mission ${t.number(e)} of ${t.all.length}': '第 ${t.number(e)} / ${t.all.length} 关',
        'Mission ${i.number(s)}, ${s.title}': '第 ${i.number(s)} 关 · ${s.title}',
        '"After mission "+Dt.needs(s)': '"通过第 "+Dt.needs(s)+" 关解锁"',
        '${["","One missile","Two missiles","Three missiles","Four missiles"][l]||l+" missiles"}${h>2?" and ground fire":""} hit the plane':
            '飞机遭 ${l} 枚导弹${h>2?"及地面火力":""}击中',
        'r=s?" from the "+s:""': 'r=s?"从"+({north:"北",east:"东",south:"南",west:"西"}[s])+"侧":""',
        'o+" hit the trucks"+r': 'o+r+"击中了卡车"',
        '${o} reached ${a||"the team"}${r}': '${o}${r}逼近了${a||"the team"}',
        '${o} hit the team on the way to the helicopter': '${o}击中了前往直升机的小队',
    },
    'sniper': {
        '${n2} ${n2===1?"hostile":"hostiles"} left': '剩余敌人 ${n2} 名',
        '${Lite.hand?"Look":"Mouse"} speed': '${Lite.hand?"瞄准":"鼠标"}灵敏度',
    },
    'submarine': {
        'o.fired)} of ${o.fired}': 'o.fired)} / ${o.fired}',
        'Sink ${c5} cargo ships': '击沉 ${c5} 艘货船',
        '${In.kind==="pad"?"LT":"Scroll"} to zoom ${last3?"out":"in"}': '${In.kind==="pad"?"按 LT":"滚动滚轮"}${last3?"缩小":"放大"}',
        'add("Ships",o.ships': 'add("击沉舰船",o.ships',
    },
}

# The radio scheduler uses the English character count for subtitle duration.
QUOTED = {k: v for k, v in LABELS.items() if k != 'Ships'}
for original, line in DATA['radio'].items():
    speaker, message = original.split('|')
    length = len(re.sub(r'\[.*?\]\s*', '', message))
    QUOTED[original] = f'{speaker}|{line}|{length}'


def pattern(keys):
    return re.compile('|'.join(map(re.escape, keys)))


STRINGS = pattern('"' + key + '"' for key in QUOTED)
MARKUP = pattern('>' + key + '<' for key in LABELS)


def translate(game, code, main=False):
    if main:
        for old, new in DYNAMIC[game].items():
            if code.count(old) != 1:
                raise ValueError(f'{game}: changed UI template {old}')
            code = code.replace(old, new)
        if game in ('gunship', 'submarine'):
            field, var = ('c', 'r') if game == 'gunship' else ('text', 's')
            code = code.replace(field + '.length*.052', f'Number({var}.split("|")[2])*.052')
    code = code.replace('lang="en"', 'lang="zh-CN"').replace(r'\u2019', '’')
    for label in ('Main menu', 'Whole plane', 'Back'):
        code = code.replace('}' + label + '</button>', '}' + LABELS[label] + '</button>')
    code = code.replace('aria-label="to"', 'aria-label="至"')
    code = code.replace('"Star shell<i>', '"照明弹<i>')

    def quoted(match):
        # Keep names of loading stages and modules.
        if code.startswith(',()=>', match.end()):
            return match[0]
        return '"' + QUOTED[match[0][1:-1]] + '"'

    code = STRINGS.sub(quoted, code)
    code = MARKUP.sub(lambda m: '>' + LABELS[m[0][1:-1]] + '<', code)
    if main and game in ('gunship', 'submarine'):
        expected = 147 if game == 'gunship' else 67
        if len(re.findall(r'"(?:crew|ground|xo|sonar)\|[^"|]+\|\d+"', code)) != expected:
            raise ValueError(f'{game}: radio translation mismatch')
    return code
