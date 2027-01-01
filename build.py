import re, os, shutil, json
d = os.path.dirname(os.path.abspath(__file__)) + '/'
MOD_RE = r"if \(typeof module !== 'undefined'\) module\.exports = \w+;\n"
def src(f): return re.sub(MOD_RE, '', open(d + 'src/' + f, encoding='utf-8').read())
FILES = ['ui.js', 'mat.js', 'h5.js', 'xlsx.js', 'bin.js', 'frm.js', 'unv.js', 'tdms.js', 'mdf.js', 'dxd.js', 'dsp.js', 'expr.js', 'plot.js', 'store.js', 'ctime.js', 'ktag.js', 'app1.js', 'app2.js', 'app3.js', 'app4.js', 'app5.js', 'app6.js', 'app7.js', 'app8.js', 'app9.js', 'rep2.js', 'app10.js', 'rename.js', 'refrng.js', 'app11.js', 'qual.js', 'testan.js', 'xan.js', 'xan2.js', 'xan3.js', 'xan4.js', 'ana2.js', 'app12.js', 'mlab1.js', 'mlab2.js', 'mlab3.js', 'mlab4.js', 'mlab5.js', 'mlab6.js', 'mlab7.js', 'mlab8.js', 'mlab9.js', 'mlab10.js', 'mlab11.js', 'sim1.js', 'sim2.js', 'sim3.js', 'sim4.js', 'simc.js', 'simc2.js', 'sim5.js', 'sim6.js', 'sim7.js', 'sim8.js', 'sim9.js', 'sim10.js', 'figr.js', 'app13.js', 'codeed.js', 'chcode.js', 'wsp.js', 'ide.js', 'tlm.js', 'aclive.js', 'camv.js', 'app14.js', 'matx.js', 'simui.js', 'simui2.js', 'simui3.js', 'simui4.js', 'mobile.js']
SIMF = ['sim1.js', 'sim2.js', 'sim3.js', 'sim4.js', 'simc.js', 'simc2.js', 'sim5.js', 'sim6.js', 'sim7.js', 'sim8.js', 'sim9.js', 'sim10.js']
ML = ['mlab1.js', 'mlab2.js', 'mlab3.js', 'mlab4.js', 'mlab5.js', 'mlab6.js', 'mlab7.js', 'mlab8.js', 'mlab9.js', 'mlab10.js', 'mlab11.js']
# DSP ve MATLAB yorumlayıcısı yalnız bir kez gömülür: kod bir üretici işlevin gövdesidir; işçiler (Web Worker)
# kaynaklarını çalışma zamanında Function.prototype.toString ile bu işlevden alır (eskiden ayrıca JSON dizesi olarak gömülüyordu).
parts = []
for f in FILES:
    if f == 'dsp.js': parts.append('function __dspFactory() {\n' + src(f) + '\nreturn DSP;\n}\nconst DSP = __dspFactory();\n')
    elif f in ML:
        if f == ML[0]: parts.append('function __mlFactory() {\n' + ''.join(src(m) + '\n' for m in ML) + 'return MLAB;\n}\nconst MLAB = __mlFactory();\n')
    elif f in SIMF:   # blok diyagramı motoru: işçi kaynağını toString ile alır
        if f == SIMF[0]: parts.append('function __simFactory(MLAB) {\n' + ''.join(src(m) + '\n' for m in SIMF) + 'return SIM;\n}\nconst SIM = __simFactory(MLAB);\n')
    else: parts.append(src(f) + '\n')
js = ''.join(parts)
js = js.replace('/*DSPSRC*/', "const __DSP_SRC = 'const DSP = (' + __dspFactory.toString() + ')();\\n';")
js = js.replace('/*MLSRC*/', "const __ML_SRC = 'const MLAB = (' + __mlFactory.toString() + ')();\\n';")
# Telemetri modülü (iframe srcdoc): '<' kaçışlı JSON dizesi — dış <script> içinde </script> / <!-- dizileri oluşmaz
tlm = open(d + 'src/tlm/telemetri.html', encoding='utf-8').read().replace('/*MVUI*/', src('ui.js'))
js = js.replace('/*TLMSRC*/', 'const __TLM_HTML = ' + json.dumps(tlm, ensure_ascii=False).replace('<', '\\u003c') + ';')
html = open(d + 'src/index.html', encoding='utf-8').read().replace('/*CSS*/', open(d + 'src/style.css', encoding='utf-8').read()).replace('/*JS*/', js.replace('</script>', '<\\/script>'))
open(d + 'dist/matview.html', 'w', encoding='utf-8').write(html); print(len(html) // 1024, 'KB')
shutil.copy(d + 'dist/matview.html', d + 'launcher/matview.html')
