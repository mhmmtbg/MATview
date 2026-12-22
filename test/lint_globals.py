# Ortak global ad alanı denetimi: build.py tüm src/*.js dosyalarını tek <script>'te art arda ekler. Aynı adlı iki üst düzey
# `function` / `var` bildirimi hata vermeden birbirini ezer (sonraki kazanır) — bu denetim böyle çakışmaları yakalar.
# Telemetri modülünde (iframe) her <script> bloğu kendi içinde denetlenir. İzinli bilinçli yeniden tanımlar: ALLOW.
import re, sys, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, ROOT)
build = open(os.path.join(ROOT, 'build.py'), encoding='utf-8').read()
files = eval(re.search(r"FILES = (\[[^\]]*\])", build).group(1))
ALLOW = set()   # 'dosya:ad' — bilinçli üzerine yazma varsa buraya
DECL = re.compile(r"^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(|^(?:var|let|const|class)\s+([A-Za-z_$][\w$]*)\b", re.M)
def top_level(src):
    # yalnız sütun 0'da başlayan bildirimler (iç içe işlevler girintili): kodda kullanılan biçim
    return [(m.group(1) or m.group(2), src.count('\n', 0, m.start()) + 1) for m in DECL.finditer(src)]
seen, bad = {}, []
for f in files:
    src = open(os.path.join(ROOT, 'src', f), encoding='utf-8').read()
    if f == 'dsp.js' or f.startswith('mlab'): continue   # bunlar build'de üretici işlev gövdesine sarılır (kendi kapsamları)
    for name, ln in top_level(src):
        if name in seen and (f + ':' + name) not in ALLOW: bad.append(f"{name}: {seen[name]} ve {f}:{ln}")
        else: seen.setdefault(name, f"{f}:{ln}")
# mlab*.js ve dsp.js kendi aralarında
for grp in (['dsp.js'], [x for x in files if x.startswith('mlab')]):
    s2 = {}
    for f in grp:
        for name, ln in top_level(open(os.path.join(ROOT, 'src', f), encoding='utf-8').read()):
            if name in s2: bad.append(f"{name}: {s2[name]} ve {f}:{ln}")
            else: s2[name] = f"{f}:{ln}"
# telemetri: her script bloğu
t = open(os.path.join(ROOT, 'src/tlm/telemetri.html'), encoding='utf-8').read()
for mm in re.finditer(r"<script([^>]*)>([\s\S]*?)</script>", t):
    body, base = mm.group(2), t.count('\n', 0, mm.start(2))
    # bir blok içinde ayrı IIFE'ler ("(function () {" ile sütun 0'da başlayan) ayrı kapsamdır
    off = 0
    for seg in re.split(r"(?m)^\(function \(\) \{\s*$", body):
        names = [(m.group(1), base + body.count('\n', 0, off + m.start()) + 1) for m in re.finditer(r"(?m)^(?:async )?function ([\w$]+)\s*\(", seg)]
        cnt = {}
        for n, ln in names: cnt.setdefault(n, []).append(ln)
        for n, lns in cnt.items():
            if len(lns) > 1: bad.append(f"telemetri.html{mm.group(1)[:16]}: '{n}' aynı kapsamda {len(lns)} kez (satır {', '.join(map(str, lns))}) — sonuncusu öncekini ezer")
        off += len(seg)
if bad:
    print('Global ad çakışması:'); [print('  ' + b) for b in bad]; sys.exit(1)
print('OK', len(seen), 'üst düzey ad, çakışma yok')
