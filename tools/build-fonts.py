#!/usr/bin/env python3
"""Cut the interface fonts down to the characters the pages use.

    python3 tools/build-fonts.py <folder with the unpacked npm packages>

Sources (all SIL Open Font License 1.1): @fontsource/noto-sans-sc,
@chinese-fonts/dyh (Smiley Sans) and @fontsource/barlow-condensed. The Chinese
packages come as many small slices; the ones that are needed are joined here.
Needs fonttools and brotli. Run it again after adding interface text.
"""
import glob, io, os, re, sys
from fontTools import merge, subset
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mirror')
SOURCE = sys.argv[1]
text = set()
for pattern in ('*.html', '*.js', '9/js/*.js', 'desk-battle/index.html', 'war/polar/*.html', 'war/polar/js/*.js'):
    for path in glob.glob(os.path.join(ROOT, pattern)):
        text |= set(open(path, encoding='utf-8').read())
han = {ord(c) for c in text if '\u2e80' <= c <= '\uffef'}
latin = set(range(0x20, 0x7f)) | {ord(c) for c in '·×÷°±–—‘’“”…←→↑↓‹›«»©№'}

def slices(folder):
    return sorted(glob.glob(os.path.join(SOURCE, folder), recursive=True))

def build(name, files, wanted, features=('kern', 'palt', 'tnum')):
    parts, left = [], set(wanted)
    for path in files:
        font = TTFont(path)
        have = left & set(font.getBestCmap())
        if not have:
            continue
        left -= have
        options = subset.Options(layout_features=list(features), hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 13, 14])
        cutter = subset.Subsetter(options)
        cutter.populate(unicodes=have)
        cutter.subset(font)
        for tag in ('GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE', 'STAT', 'DSIG', 'meta'):
            if tag in font and len(files) > 1:
                del font[tag]
        font.flavor = None
        data = io.BytesIO()
        font.save(data)
        data.seek(0)
        parts.append(data)
    font = TTFont(parts[0]) if len(parts) == 1 else merge.Merger().merge(parts)
    font.flavor = 'woff2'
    target = os.path.join(ROOT, 'fonts', name + '.woff2')
    os.makedirs(os.path.dirname(target), exist_ok=True)
    font.save(target)
    print(f'{name}: {len(wanted) - len(left)} characters, {os.path.getsize(target) // 1024} KiB; missing', ''.join(map(chr, sorted(left)))[:60])

noto = '**/noto-sans-sc-*-{}-normal.woff2'
build('desk-sans-500', slices(noto.format(500)), han | latin)
build('desk-sans-800', slices(noto.format(800)), han | latin)
build('desk-title', slices('**/SmileySans-Oblique/*.woff2'), han | latin)
build('desk-number', slices('**/barlow-condensed-latin-600-normal.woff2'), latin)
