#!/usr/bin/env python3
"""Gerçek Android'de (emülatör) duman testi: APK kurulu ve adb bağlı olmalı. Sayfa WebView hata ayıklama köprüsüyle (CDP) sürülür.
Sistem pencereleri (dosya seç / kaydet / klasör) uiautomator ile gerçekten tıklanır. Yalnız sentetik veri."""
import json, os, re, subprocess, sys, time, urllib.request
import websocket
PKG = 'com.mhmmtbg.matview'; bad = []; OUT = sys.argv[1] if len(sys.argv) > 1 else '.'; os.makedirs(OUT, exist_ok=True)
def adb(*a, ok=True): r = subprocess.run(['adb', *a], capture_output=True, timeout=120); return r.stdout.decode(errors='replace')
def sh(c): return adb('shell', c)
def chk(c, m, x=''):
    print('ok  ' if c else 'HATA', m, '' if c else x, flush=True)
    if not c: bad.append(m)
def shot(n): open(f'{OUT}/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
class Page:
    def __init__(s):
        for _ in range(60):
            pid = sh('pidof ' + PKG).strip()
            if pid:
                adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid)
                try:
                    t = [x for x in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=5)) if x['type'] == 'page' and '127.0.0.1' in x['url']]
                    if t: s.ws = websocket.create_connection(t[0]['webSocketDebuggerUrl'], timeout=120, suppress_origin=True); s.n = 0; s.url = t[0]['url']; return
                except Exception as e: s.err = e
            time.sleep(2)
        raise SystemExit('sayfaya bağlanılamadı')
    def cmd(s, m, **p):
        s.n += 1; s.ws.send(json.dumps({'id': s.n, 'method': m, 'params': p}))
        while True:
            r = json.loads(s.ws.recv())
            if r.get('id') == s.n: return r.get('result', r)
    def ev(s, js):
        try: r = s._ev(js)
        except websocket.WebSocketConnectionClosedException:   # adb bağlantısı koptuysa yeniden bağlan; süreç öldüyse __canli denetimi yakalar
            print('   CDP bağlantısı koptu; pid', sh('pidof ' + PKG).strip(), [l[-200:] for l in adb('logcat', '-d').splitlines() if re.search('Killing.*matview|lowmemorykiller: Kill|Process com.mhmmtbg', l)][-3:], flush=True); s.__init__(); r = s._ev(js)
        if 'exceptionDetails' in r: raise RuntimeError(json.dumps(r['exceptionDetails'])[:600])
        return r['result'].get('value')
    def _ev(s, js):
        return s.cmd('Runtime.evaluate', expression=js, awaitPromise=True, returnByValue=True, userGesture=True)
    def wait(s, js, t=60):
        e = time.time() + t
        while time.time() < e:
            try:
                if s.ev(js): return True
            except RuntimeError: pass
            time.sleep(.4)
        return False
def ui():
    for _ in range(4):
        sh('uiautomator dump /sdcard/ui.xml'); x = sh('cat /sdcard/ui.xml')
        w = re.search(r'text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x) if "isn't responding" in x.replace('&apos;', "'") else None
        if w: b = list(map(int, w.groups())); print('   (emülatör: ' + re.search(r'text="([^"]*responding)', x).group(1) + ' → Wait)', flush=True); sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(2); continue
        if '<node' in x: return x
        time.sleep(1)
    return ''
def tap(pat, t=25, last=False):   # metni / kimliği eşleşen öğeye dokun
    e = time.time() + t
    while time.time() < e:
        m = [n for n in re.findall(r'<node [^>]*>', ui()) if re.search(pat, n)]
        if m:
            b = list(map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', m[-1 if last else 0]).groups())); sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(1.2); return True
        time.sleep(1)
    print('   bulunamadı:', pat, [re.search(r'text="([^"]*)"', n).group(1) for n in re.findall(r'<node [^>]*>', ui())][:40]); return False

def emu():
    try: return subprocess.run(['adb', 'get-state'], capture_output=True, timeout=15).stdout.decode().strip() == 'device'
    except subprocess.TimeoutExpired: return False
def coktu(t, e, tb):   # emülatör programının kendisi kapandıysa iş akışı denemeyi baştan yapar; uygulama hatası sayılmaz
    if emu(): return sys.__excepthook__(t, e, tb)
    open(OUT + '/EMULATOR_COKTU', 'w').write(str(e)); print('EMÜLATÖR ÇÖKTÜ (uygulama değil); deneme yinelenecek', '· o ana kadarki hatalar:', bad, flush=True); os._exit(1)
sys.excepthook = coktu
import atexit
@atexit.register
def son():
    shot('son'); open(OUT + '/logcat.txt', 'w').write(adb('logcat', '-d')); print('--- çökme günlüğü ---\n' + adb('logcat', '-d', '-b', 'crash')[-3500:]); print('\n'.join(l for l in adb('logcat', '-d').splitlines() if re.search('Killing.*matview|lowmemorykiller: Kill|matview.*(died|crash)|cr_|chromium', l))[-4000:])
csv = 't,a,b\n' + ''.join(f'{i/100:.2f},{i%50},{(i*7)%31}\n' for i in range(3000)); open('/tmp/mvtest.csv', 'w').write(csv)
sh('mkdir -p /sdcard/Download/mv'); adb('push', '/tmp/mvtest.csv', '/sdcard/Download/mvtest.csv'); adb('push', '/tmp/mvtest.csv', '/sdcard/Download/mv/ic.csv')
sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/mvtest.csv')
sh('settings put global hide_error_dialogs 1')   # yavaş emülatörde başka uygulamaların “yanıt vermiyor” penceresi önü kapatmasın
sh('pm disable-user --user 0 com.google.android.gms'); time.sleep(20)   # yeni emülatörde Google hizmetleri güncellenirken ona bağlı süreçleri öldürüyor
sh('setprop debug.matview.cdp 1; settings put global stay_on_while_plugged_in 7'); sh(f'am start -W -n {PKG}/.MainActivity'); P = Page()
print('WebView', P.ev('navigator.userAgent')); chk(P.wait("typeof androidInit === 'function' && !!AND.info && document.body.classList.contains('mob')", 180), 'uygulama açıldı, telefon düzeni'); shot('1_acilis')
print('SharedArrayBuffer', P.ev('typeof SharedArrayBuffer'), 'isolated', P.ev('window.crossOriginIsolated'), 'bellek', P.ev('navigator.deviceMemory'))
errs = "window.__e = []; addEventListener('error', e => __e.push(e.message)); addEventListener('unhandledrejection', e => __e.push(String(e.reason))); 1"; P.ev(errs)
# dosya seç
P.ev("$('#fileIn').click()"); time.sleep(3); shot('2_secici')
if not tap('text="mvtest.csv"', 12): tap('content-desc="Show roots"', 6); tap('text="Downloads"', 8); tap('text="mvtest.csv"', 12)
ok = P.wait("S.files.length > 0 || !$('#modal').classList.contains('hidden')", 30); P.ev("$('#modal').classList.contains('hidden') || $('#mfoot button.primary').click()")
chk(ok and P.wait('S.files.length === 1', 20), 'sistem seçicisinden dosya açıldı'); chk(P.ev('S.files.length && S.files[0].name') == 'mvtest.csv', 'dosya adı doğru', P.ev('S.files.length && S.files[0].name')); time.sleep(1); shot('3_grafik')
# kaydet
P.ev("window.__r = null; saveBlob(new Blob([new Uint8Array(40 << 20).fill(65)]), 'cikti.mat').then(r => __r = r, e => __r = 'hata ' + e.message); 1"); time.sleep(3); shot('4_kaydet'); chk(tap('text="(SAVE|Save|KAYDET|Kaydet)"'), 'kaydetme penceresi')
chk(P.wait('__r === true', 60), 'kaydedildi', P.ev('String(__r)')); s = sh('find /sdcard/ -name "cikti.mat*" -exec ls -l {} \\; 2>/dev/null'); chk(' 41943040 ' in s and 'cikti.mat' in s, 'dosya telefonda tam', s)
# klasör
P.ev("window.__d = null; mvPickFolder().then(p => __d = p); 1"); time.sleep(3)
if not tap('text="mv"', 10): tap('content-desc="Show roots"', 6); tap('text="Downloads?"', 6); tap('text="mv"', 10)
shot('5_klasor'); tap('text="(USE THIS FOLDER|Use this folder)"'); tap('text="(ALLOW|Allow)"', 15); chk(P.wait('!!__d', 20), 'klasör izni', P.ev('String(__d)')); d = P.ev('__d'); print('klasör', d)
if d:
    r = P.ev("""(async () => { const d = new AndDir(__d), sub = await d.getDirectoryHandle('alt', {create: true}), f = await sub.getFileHandle('y.mat', {create: true}), w = await f.createWritable(); await w.write(new Uint8Array(20 << 20).fill(66)); await w.close();
      const n = []; for await (const [k, v] of d.entries()) n.push(k + ':' + v.kind); const t = await (await (await d.getFileHandle('ic.csv')).getFile()).text(); return [n.sort(), t.length, (await (await (await d.getDirectoryHandle('alt')).getFileHandle('y.mat')).getFile()).size, MVAndroid.allowDir(__d)]; })()""")
    chk(r == [['alt:directory', 'ic.csv:file'], len(csv), 20 << 20, True], 'klasöre yaz / listele / oku', r); s = sh('ls -l /sdcard/Download/mv/alt'); chk('20971520' in s, 'klasördeki dosya tam', s)
# telemetri: sentetik kayıt çöz → MATView'e aç, tek .mat'ı klasöre akıt
r = P.ev("""(async () => {
  const N = 2000, FL = 512, b = new Uint8Array(N * FL), dv = new DataView(b.buffer); for (let k = 0; k < N; k++) { b[k*FL] = 0xC3; b[k*FL+1] = 0x5A; dv.setUint16(k*FL+2, k & 65535, true); dv.setUint32(k*FL+4, k, true); dv.setFloat32(k*FL+8, Math.sin(k/50), true); }
  const H = ['Birim','Index','Değişken','Tip','Eleman Sayısı','Formül','Byte Endian','Bit Endian','Örnek Sayısı','Undersample Header','isUndersample'], R = (...a) => H.map((_, i) => a[i] || '');
  const js = JSON.stringify({app: 'telemetryParser', settings: {version: 1, cols: 32, rows: 16, header: 'C3 5A', headerPos: 'start', counterEnabled: true, counterIndex: 2, counterType: 'uint16', frameTypes: [{name: 'T', id: '0', templateName: 't', templateRows: [H, R('A','4','n','uint32'), R('A','8','s','float32')]}]}});
  await openFiles([new File([js], 'ayarlar.json')]); for (let i = 0; i < 100 && !(TLM.ready && TLM.win.TPHost.hasTemplates()); i++) await new Promise(r => setTimeout(r, 200));
  tlmShow('file'); TLM.win.TPHost.addFiles([new File([b], 'k.bin')]); await new Promise(r => setTimeout(r, 800)); const n0 = S.files.length; TLM.win.document.querySelector('#btnRunMv').click();
  for (let i = 0; i < 150 && S.files.length === n0; i++) await new Promise(r => setTimeout(r, 200)); const f = S.files[S.files.length - 1], c = f.channels.find(c => /n$/.test(c.name)); if (!c) return [f.name, f.channels.map(c => c.name)]; await ensureLoaded(c); return [f.channels.length, c.data.length, c.data[1999]]; })()""")
chk(r[1:] == [2000, 1999], 'telemetri binary telefonda çözüldü', r); shot('6_telemetri')
P.ev("switchView('time'); addToNewAxes(S.files[S.files.length - 1].channels.slice(0, 2)); 1"); time.sleep(1.5); shot('7_telemetri_grafik')
# işlem çubuğu: kutu seçimi → Sil → Geri al (klavyesiz)
r = P.ev("""(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), bt = t => [...document.querySelectorAll('#actbar button')].find(b => b.textContent === t); setMode('box'); const ax = S.plot.axes[0]; S.plot.makeSelection({axes: ax, type: 'box', x0: ax.xlim[0], x1: (ax.xlim[0] + ax.xlim[1]) / 2, y0: ax.ylim[0], y1: ax.ylim[1]}); await w(300);
  const n = selCount(), d = () => S.files.reduce((a, f) => a + f.channels.reduce((b, c) => b + (c.delCount || 0), 0), 0); window.__n = [n, bt('Sil') ? 1 : 0]; bt('Sil').click(); await w(400); __n.push(d()); bt('Geri al').click(); await w(400); __n.push(d()); setMode('pan'); return __n; })()""")
chk(r[0] > 0 and r == [r[0], 1, r[0], 0], 'işlem çubuğundan sil / geri al', r)
# kod + UDP + spektrum
P.ev("switchView('code'); codeSetText('x = 0:0.1:1; y = sum(x)'); 1"); time.sleep(1); P.ev("codeRunText('y = sum(0:10)', 0, 'komut', 'komut'); 1"); chk(P.wait("/55/.test($('#codeCon').innerText)", 30), 'kod çalıştı', P.ev("$('#codeCon').innerText.slice(-300)")); shot('8_kod')
r = P.ev("""(async () => { const i = await mvLiveInfo(), ws = new WebSocket(`ws://127.0.0.1:${i.port}/udp?t=${i.token}&port=50555&local=&src=&mcast=`); return await new Promise(res => { ws.onmessage = e => res(e.data); ws.onerror = () => res('hata'); setTimeout(() => res('süre'), 6000); }); })()"""); chk('UDP dinleniyor' in str(r), 'canlı UDP kaynağı', r)
r = P.ev("(async () => (await fetch('/list?p=/&t=yanlis')).status)()"); chk(r == 403, 'anahtarsız istek reddedilir', r)
# “MATView ile aç”: başka uygulamadan content:// adresiyle
m = re.search(r'_id=(\d+)', sh('content query --uri content://media/external/file --projection _id --where "_display_name=\'mvtest.csv\'"')); n0 = P.ev('S.files.length')
if m:
    P.ev("document.querySelectorAll('#modal').forEach(m => m.classList.add('hidden')); 1"); a = sh(f'am start -a android.intent.action.VIEW -t text/csv -d content://media/external/file/{m.group(1)} --grant-read-uri-permission -n {PKG}/.MainActivity')
    ok = P.wait(f"S.files.length > {n0} || !$('#modal').classList.contains('hidden')", 20); P.ev("$('#modal').classList.contains('hidden') || $('#mfoot button.primary').click(); 1"); chk(ok and P.wait(f'S.files.length > {n0}', 20), 'MATView ile aç', a + sh('logcat -d | grep -i "permission denial" | tail -3') + str(P.ev("$('#toast').innerText"))); shot('8b_ile_ac')
else: print('atlandı: medya kaydı yok')
P.ev('window.__canli = 1')
# geri: önce çekmece, sonra arkaya alma (uygulama ölmez)
P.ev("togglePane('l'); 1"); time.sleep(.6); shot('10_kanallar'); sh('input keyevent 4'); time.sleep(1.2); chk(P.ev("!document.body.classList.contains('mob-l')"), 'geri tuşu çekmeceyi kapattı')
P.ev("switchView('time'); 1"); sh('input keyevent 4'); time.sleep(2); chk(PKG not in sh('dumpsys activity activities | grep -m1 ResumedActivity'), 'geri tuşu arkaya aldı'); sh(f'am start -W -n {PKG}/.MainActivity'); time.sleep(1.5); chk(P.ev('window.__canli') == 1, 'dönünce veriler duruyor')
chk(P.ev('__e') == [], 'sayfa hatası yok', P.ev('__e'))
c = sh('logcat -d -b crash'); chk(PKG not in c and ('ANR in ' + PKG) not in sh('logcat -d'), 'uygulama çökmesi / donması yok', c[-1500:])
# döndürme en sonda: emülatörün grafik katmanı geri döndürürken çökebiliyor; sayfa yeniden yüklenmez
if int(sh('getprop ro.build.version.sdk')) >= 35: print('atlandı: döndürme (Android 15 emülatörü döndürünce kendisi çöküyor)')
else:
    try: sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); time.sleep(3); chk(P.ev('window.__canli') == 1 and P.ev('innerWidth > innerHeight'), 'döndürmede veriler duruyor'); P.ev("switchView('time'); 1"); time.sleep(1); shot('9_yatay')
    except Exception:
        if emu(): raise
        print('atlandı: döndürme (emülatörün kendisi çöktü)'); print('duman testi:', 'OK' if not bad else 'HATA', flush=True); os._exit(1 if bad else 0)
print('duman testi:', 'OK' if not bad else 'HATA'); sys.exit(1 if bad else 0)
