/* ===== Faz 5: Arka plan işçisi (D1), hata günlüğü / sürüm / yardım (D3, D4), analiz şablonları (C3), toplu özet (C4) ===== */

/*DSPSRC*/
/* ---------- D1: DSP için Web Worker (yoksa ana iş parçacığına düşer) ---------- */
const DSPW = (() => {
  let w = null, dead = false, seq = 0; const pend = new Map();
  function fallback(fn, args) { return DSP[fn](...args); }
  function start() {
    if (w || dead) return !!w;
    try {
      if (typeof Worker === 'undefined' || typeof __DSP_SRC !== 'string') throw new Error('worker yok');
      // sonuçtaki tamponlar kopyalanmadan geri aktarılır (Transferable)
      const src = __DSP_SRC + '\nconst bufs = (r, s) => { if (r && ArrayBuffer.isView(r)) { if (!(typeof SharedArrayBuffer !== \'undefined\' && r.buffer instanceof SharedArrayBuffer)) s.add(r.buffer); } else if (r && typeof r === \'object\') for (const k in r) { const v = r[k]; if (v && (ArrayBuffer.isView(v) || typeof v === \'object\')) bufs(v, s); } return s; };\nonmessage = e => { const {id, fn, args} = e.data; let last = 0; DSP.onProg(p => { if (p - last >= 0.01) { last = p; postMessage({id, p}); } }); try { const r = DSP[fn](...args); postMessage({id, r}, [...bufs(r, new Set())]); } catch (err) { postMessage({id, err: String(err && err.message || err)}); } };';
      w = new Worker(URL.createObjectURL(new Blob([src], {type: 'text/javascript'})));
      w.onmessage = e => { const p = pend.get(e.data.id); if (!p) return; if (e.data.p != null) { if (p.prog && S.prog === p.prog) p.prog.unit(e.data.p); return; } pend.delete(e.data.id); if (p.prog && S.prog === p.prog) p.prog.next(); if (e.data.err) p.rej(new Error(e.data.err)); else p.res(e.data.r); };
      w.onerror = e => { dead = true; try { w.terminate(); } catch (_) {} w = null; if (typeof logErr === 'function') logErr('worker', e && e.message || 'worker hatası'); for (const [, p] of pend) { try { p.res(fallback(p.fn, p.args)); } catch (er) { p.rej(er); } } pend.clear(); };
    } catch (_) { dead = true; w = null; }
    return !!w;
  }
  // büyük bir tamponun küçük bir görünümü klonlanırken tüm tampon kopyalanmasın
  const slim = a => (ArrayBuffer.isView(a) && a.buffer.byteLength > a.byteLength * 1.5) ? a.slice() : a;
  // own: çağıranın bir daha kullanmayacağı geçici diziler (ör. DSP.segment çıktısı) — kopyalanmadan işçiye aktarılır
  function run(fn, args, own) {
    const prog = S.busyDepth && S.prog ? S.prog : null;
    if (!start()) return Promise.resolve().then(() => { const r = fallback(fn, args); if (prog) prog.next(); return r; });
    return new Promise((res, rej) => {
      const id = ++seq; pend.set(id, {res, rej, fn, args, prog});
      try {
        const sent = args.map(a => own && own.includes(a) ? a : slim(a)), tr = [];
        if (own) for (const a of own) if (a && ArrayBuffer.isView(a) && a.byteOffset === 0 && a.byteLength === a.buffer.byteLength && !tr.includes(a.buffer)) tr.push(a.buffer);
        w.postMessage({id, fn, args: sent}, tr);
      } catch (e) { pend.delete(id); try { res(fallback(fn, args)); } catch (er) { rej(er); } }
    });
  }
  // işçi ölmüşse/yoksa ana iş parçacığında: hata durumunda veri (aktarıldıysa) kaybolmasın diye fallback args ile çalışır
  // İptal: işçi sonlandırılır (uzun bir hesap ortasında da durur), bekleyen işler Cancelled ile reddedilir; sonraki
  // istekte yeni işçi açılır
  function cancel() {
    if (!w) return; try { w.terminate(); } catch (_) {} w = null;
    const err = typeof Cancelled === 'function' ? new Cancelled() : new Error('İşlem iptal edildi');
    for (const [, p] of pend) { try { p.rej(err); } catch (_) {} } pend.clear();
  }
  return {run, cancel, get active() { return !!w; }, get dead() { return dead; }, start};
})();

/* ---------- D3: hata günlüğü ---------- */
S.errLog = (() => { try { return JSON.parse(sessionStorage.getItem('mv.errlog') || '[]'); } catch (_) { return []; } })();
function logErr(kind, msg, stack) {
  S.errLog.push({t: Date.now(), kind, msg: String(msg == null ? '' : msg).slice(0, 400), stack: String(stack || '').slice(0, 1200)}); if (S.errLog.length > 100) S.errLog.shift();
  try { sessionStorage.setItem('mv.errlog', JSON.stringify(S.errLog)); } catch (_) {}
}
window.addEventListener('error', e => logErr('hata', e.message, e.error && e.error.stack));
window.addEventListener('unhandledrejection', e => logErr('söz', e.reason && e.reason.message || e.reason, e.reason && e.reason.stack));

const CHANGELOG = [
  {v: '3.15', d: 'Model: durum şeması, adım adım çalıştırma, float C, Simulink’e kaydetme', items: [
    'Model: durum şeması bloğu (Stateflow benzeri). Bloğa çift tıklayınca şema açılır: durumlar, iç içe ve paralel durumlar, kavşaklar, tarihçe, olaylar, veriler, entry / during / exit eylemleri, after(2, sec) gibi zaman koşulları, MATLAB işlevleri. C ya da MATLAB eylem dili seçilir. C koduna çevrilir',
    'Model: .slx / .mdl içindeki Stateflow şemaları da açılır ve çalışır. Desteklenmez: Moore türü şema, doğruluk tablosu, Simulink işlevi, atomik alt şema, etkin durum çıkışı, işlev çağrısıyla uyanan şema; bunlar açılışta raporda yazar',
    'Model ▸ Adım adım: model tek adım, 10 adım ya da verilen zamana kadar ilerletilir; bir adım geri alınabilir. Değerler çizgilerin üstünde, etkin durumlar şemada görünür. Kesme noktası konabilir (sinyal bir değeri aşınca, altına inince, değişince). Zaman, adım ve tamamlanma yüzdesi yazar',
    'Model: çizgiye çift tıklayınca o sinyal sonuç grafiğinde görünür; Scope bağlamak gerekmez',
    'C kodu: float (32 bit) seçilebilir; float ile double arasındaki fark çıkış çıkış gösterilir. Tamsayı ve mantıksal sinyaller kendi türünde saklanabilir. İstenirse test_main.c eklenir: derlenen kod MATView sonuçlarıyla karşılaştırılır ve GEÇTİ / KALDI yazar',
    'Model ▸ Kaydet: Simulink modeli (.slx, R2019b ve sonrası) ya da modeli Simulink’te kuran MATLAB betiği (R2016b ve sonrası). Alt sistemler, maskeler, durum şemaları, MATLAB Function blokları ve çözücü ayarları yazılır. MATView kanalı blokları verisiyle birlikte From Workspace olur. Karşılığı olmayan bloklar listelenir',
    'Simulink modeli açarken bazı seçenekler sessizce atlanıyordu: State-Space başlangıç koşulu, yeni sürümlerdeki Manual Switch konumu, .slx maskelerinin başlangıç kodu, sıfırdan başlayan Multiport Switch, Rate Limiter başlangıç koşulu, örnek tabanlı Sine Wave, tek bus çıkışlı Bus Selector. Düzeltildi; bu seçenekleri kullanan modelleri yeniden açın',
    'Model: Rate Transition bloğu yavaştan hızlıya geçişte Simulink gibi bir yavaş örnek geciktirir, hızlıdan yavaşa geçişte çıkış zamanında örnekler (önceden girişi aynen geçiriyordu)',
  ]},
  {v: '3.14', d: 'Model: test verisine uydurma, Monte Carlo, Bode, PID ayarı, sim()', items: [
    'Model ▸ Analiz ▸ Parametre taraması / Monte Carlo: seçilen değişkenler ve blok parametreleri dağılımlarıyla (normal, düzgün, üçgen, log-normal) ya da değer listeleriyle değiştirilir, model birden çok çekirdekte (en çok 8) koşut çalıştırılır. Tamamlanma yüzdesi, biten / toplam ve kalan süre yazar; durdurulunca yapılanlar kalır',
    'Sonuçta zarf (en küçük – en büyük, %5 – %95, ortanca), ölçüt dağılımı, hangi parametrenin etkili olduğu ve çalıştırma tablosu vardır. Ölçüt konursa (ör. aşım ≤ %10) başarı yüzdesi ve güven aralığı verilir; tablodan bir çalıştırma açılabilir; CSV, kanal ve rapor çıkışı var',
    'Model ▸ Analiz ▸ Test verisine uydur: model sinyali ölçülen kanalla eşlenir, seçilen parametreler ölçüme en iyi uyacak biçimde bulunur. Önce / sonra grafiği, kalan fark, uyum yüzdesi ve her değerin belirsizliği gösterilir; birbirini telafi eden ya da sınırda kalan parametreler yazılır. Değerler tek düğmeyle modele yazılır',
    'Model ▸ Analiz ▸ Doğrusallaştır, Bode: model istenen anda (ya da denge noktasında) doğrusallaştırılır; Bode, Nyquist, basamak yanıtı, kutuplar, faz / kazanç / gecikme payı. Saf gecikme yaklaşık alınmaz. Örneklemeli modeller de çalışır; durum uzayı matrisleri Kod sekmesine aktarılır',
    'Model ▸ Analiz ▸ PID ayarla: hız ve dayanıklılık sürgüleriyle P, I, D değerleri anında bulunur; şimdiki ve yeni ayar yan yana karşılaştırılır, değerler bloğa (ya da bloğun kullandığı değişkenlere) yazılıp model çalıştırılır',
    'Model: MATView kanalı bloğu artık grafikte görünen zamanı kullanır (zaman ekseni yapılan parametre ve kaydırma dahil; önceden dosyanın ham zamanı alınıyordu) ve “model t = 0 anı” verilebilir: 120 s’de başlayan kayıt modele 0’dan başlatılır',
    'Kod: sim(\'model\', …) ile model betikten çalıştırılır (out.tout, out.yout, To Workspace ve Scope verileri). Model sekmesindeki model ya da klasördeki .slx / .mdl kullanılır. set_param, get_param, find_system, Simulink.SimulationInput ve parsim de çalışır',
    'Kod düzeltmesi: V(end+1,:) = {…} ile boş hücre dizisine satır eklemek sessizce boş dizi veriyordu; artık satır eklenir',
  ]},
  {v: '3.13', d: 'Model: S-Function, matris, uçuş blokları; her yerde yüzde', items: [
    'İlerleme gösterilen her yerde tamamlanma yüzdesi ve uzun işlerde kalan süre yazar: dosya açma, kanal yükleme, spektrum ve diğer bütün analizler, temizleme, akustik, dışa aktarma, kaydetme, rapor, istatistik ve model simülasyonu. Kod sekmesinde en dıştaki for döngüsünün, ode45 çözümünün ya da waitbar’ın yüzdesi Durdur düğmesinin yanında görünür',
    'Model: .m S-Function (Level-1 ve Level-2) çalışır; Simulink dosyasındaki S-Function blokları .m kaynaklarıyla açılır. Çoğu doğrudan çevrilir (hızlı çalışır, C koduna girer); çevrilemeyen yorumlayıcıyla çalışır ve bu yazılır. Derlenmiş .mex çalışmaz',
    'Model: matris sinyaller — matris çarpımı ve tersi, devrik, birleştirme, eleman seçme ve atama, yeniden boyutlandırma; boyutlar tutmuyorsa hangi blokta olduğu yazılır',
    'Model: uçuş blokları — 6 serbestlik dereceli hareket (Euler ve kuaterniyon), 3 serbestlik, standart atmosfer (1976) ve ISA, WGS84 yerçekimi, dönüşüm matrisi ve kuaterniyon işlemleri, hücum / yana kayma açısı, aerodinamik kuvvetler, düz yer ↔ enlem-boylam. Aerospace Blockset’teki karşılıkları dosyadan tanınır',
    'Model: cebirsel döngüler yinelemeyle çözülür; çözülemezse nedeni yazılır. If, Switch Case, Merge, Data Store, Bus Assignment, sayaç, eşik geçişi ve benzeri bloklar eklendi',
    'Model: bağlı modeller (Model Reference) birlikte seçilen .slx dosyalarından gömülür. Eksik .m dosyaları Kod sekmesinde ya da açık klasörde aranır, bulunamazsa raporda listelenir',
    'Kod: repmat ya da [p p] ile çoğaltılan yapı dizisinde bir elemanı değiştirmek diğerlerini de değiştiriyordu; düzeltildi'
  ]},
  {v: '3.12', d: 'Model sekmesi: blok diyagramı, simülasyon, C kodu, Simulink dosyaları', items: ['Model: blok diyagramı çizilip çalıştırılır. 85 kadar blok: kaynaklar, sürekli ve ayrık sistemler, PID, tablolar, mantık, doğrusal olmayanlar, MATLAB Function, alt sistem (etkinleştirmeli / tetiklemeli), Mux, bus, Goto / From. Çözücüler: ode1–ode5 sabit adım, ode45 ve ode23s değişken adım', 'Model: Simulink modelleri (.slx, .mdl) açılır; alt sistemler, maskeler, MATLAB Function betikleri ve çözücü ayarları okunur. Tanımsız değişkenler ve desteklenmeyen bloklar / seçenekler raporda listelenir; desteklenmeyen blok varken simülasyon çalışmaz, sessizce yanlış sonuç verilmez', 'Model: C kodu üretilir (C99; .h, .c ve örnek main.c). Başlatma ve adım işlevi, giriş / çıkış / parametre yapıları; dinamik bellek kullanılmaz', 'Model: MATView kanalı doğrudan modele giriş olur; sonuçlar “Kanal yap” ile soldaki listeye eklenir. Kod sekmesindeki değişkenler ve .m dosyaları modelde kullanılır', 'Desteklenmeyenler: S-Function, Stateflow şeması, Simscape, model referansı, matris sinyaller, sabit noktalı türler (bütün hesap double). Model .mvsim olarak kaydedilir; .slx olarak yazılamaz']},
  {v: '3.11', d: 'Soldaki parametreler kodda adıyla', items: ['Kod: soldaki listede açık olan parametreler betikte ve komut satırında adıyla doğrudan tanınır: max(abs(ivme_X)), plot(ivme_X_t, ivme_X). Adın sonuna _t eklenirse zaman ekseni (s), _fs eklenirse örnekleme frekansı gelir', 'Kod: parametreyi soldan tutup betiğe ya da komut satırına sürükleyince adı bırakılan yere yazılır; birden çok seçiliyse adlar virgülle yazılır. Sağ tık menüsünde “Adını koda yaz” da var (dokunmatik ekranda basılı tutun)', 'Kod: aynı ad birden çok dosyada varsa hangi dosyanın kullanıldığı yazılır; belirli dosya için ad_dosya biçimi kullanılır (sürükleyince kendiliğinden). Boşluk, Türkçe harf, / gibi karakterler alt çizgiye ya da karşılığına çevrilir', 'Kod: otomatik tamamlama kanal adlarını da önerir; kanal adları için “tanımsız” uyarısı verilmez. Kendi değişkeniniz aynı adlı kanaldan önceliklidir']},
  {v: '3.10', d: 'Yeni analizler, algılayıcı listesi, görev rehberi', items: [
    'Yorulma hasar spektrumu (Test sekmesi): sahada ölçülen titreşimi test profiliyle hasar açısından karşılaştırır, aynı hasarı istenen sürede veren PSD’yi hesaplar ve profil olarak kaydeder',
    'Zarf spektrumu (Analiz): rulman, dişli ve gevşeklik darbelerinin tekrar frekansı; bandı spektral basıklıkla kendisi bulur',
    'Sinüs tarama (Test): kontrol kanalını izleyerek genlik, geçirgenlik, faz, rezonans ve Q',
    'Genlik dağılımı (Analiz): histogram, Gauss karşılaştırması, çarpıklık, basıklık, 3σ dışı oranı',
    'Algılayıcı ve kalibrasyon listesi (Çıktı): duyarlılık, seri no, geçerlilik, belirsizlik; gerilim kanalını birime çevirir, rapora ve oturuma girer. Kaynak dosyanın SHA-256 özeti rapora yazılabilir',
    'Araç ara (Ctrl+K), göreve göre adım adım rehber ve tümü yapay örnek kayıt (Ayarlar ▾ ya da karşılama ekranı)'
  ]},
  {v: '3.09', d: 'Veri güvenilirliği: sessiz hatalar kapatıldı', items: [
    'Oturum: silinen noktalar, izler, fazlar ve roller artık kanalın dosyasıyla birlikte saklanır; aynı adlı kanalı olan dosyalar karışmaz. Eski oturumda ad belirsizse hangi dosyaya ait olduğu sorulur. Zaman ekseni eşlemesi ve işlem geçmişi de oturuma yazılır',
    'Spektrum, oktav, SRS, FRF, uygunluk, şok, toplu özet, süzgeç ve spektrogram gerçek zamanı kullanır: kayıp paketler doğru yerine konur, “dosyanın zaman ekseni yap” ile verilen zamandaki örnekleme hızı geçerlidir. Zaman eşlemesinin kendisi değişmedi',
    'Dolgusu %10’u aşan bölütler ortalamaya girmez; eksik örnek sayısı sonucun yanında ve rapor yöntem metninde yazar',
    'FRF ve kontrol / cevap: başlangıcı ya da kaybı farklı kanallar ortak zamana hizalanır',
    'Uygunluk, toplu özet ve şok kararında üçüncü sonuç: YETERSİZ VERİ — ölçülmeyen bant, düşük serbestlik derecesi, kaba Δf ya da çok eksik örnek varken GEÇTİ denmez; nedeni yazılır',
    'Uzun kayıtta spektrum verinin tamamını kullanır (önceden 4000 bölütten sonrası seyreltiliyordu); spektrogram kareleri de aradaki veriyi atlamaz',
    'Büyük ofsetli kanalda standart sapma, Min / Maks / Ort doğru ve yeterli basamakla gösterilir; birimleri farklı izlerin spektrumu ayrı eksene çizilir'
  ]},
  {v: '3.08', d: 'Bildirim geçmişi', items: [
    'Ekranda kısa süre görünen bildirimler artık saatiyle tutulur: sağ alttaki “Bildirimler” ya da Ayarlar ▾ › Bildirim geçmişi. Arama, panoya kopyalama ve temizleme var; art arda aynı bildirim tek satırda sayılır (×3)',
    'Son 300 bildirim uygulama kapanınca da kalır ve yalnız bu cihazda saklanır'
  ]},
  {v: '3.07', d: '.fig çizgileri: “x artan olmalı” hatası', items: [
    'Figür › Kanal olarak aç: X ekseninde tekrar eden (single / yuvarlanmış zaman), boş (NaN) ya da tek tük geri giden değer olan çizgiler artık reddedilmez. Eşit aralıklı zamanda örnekler olduğu gibi kalır; yapılan düzeltme bildirimde yazar',
    'Sağdan sola çizilmiş çizgiler çevrilir; NaN ile bölünmüş çizgide boşluk korunur; X geri dönüyorsa (üst üste kayıtlar, çevrim eğrisi) her parça ayrı kanal olur. Aktarılamayan çizginin nedeni bildirilir'
  ]},
  {v: '3.06', d: 'Alt grafikler taşınca da tekerlekle yakınlaştırma', items: [
    'Alt grafikler ekrandan taştığında fare tekerleği artık az grafikteki gibi çalışır: grafikte X, Shift ile Y, Ctrl ile ikisi, eksen kenarında yalnız o eksen (önceden yalnız sayfa kayıyordu). Zaman, Spektrum ve Dağılım grafiklerinde geçerli',
    'Sayfayı kaydırmak için Alt+tekerlek ya da sağdaki kaydırma çubuğu kullanılır. Eski davranışı isteyen Düzen ▾ › Taşınca tekerlek: Kaydır seçebilir; o zaman da Y ekseni kenarında yakınlaştırma çalışır',
    'Fare lejantın ya da grafik arasındaki boyutlandırma şeridinin üzerindeyken de tekerlek yakınlaştırır'
  ]},
  {v: '3.05', d: 'Yatay izleme çizgileri dikeydekiler gibi kalıcı', items: [
    'Spektrum ya da Dağılım yeniden hesaplanınca sabit yatay çizgiler, etiketleri ve taşınan kutular yerinde kalır (önceden siliniyordu). Y birimi ya da ölçeği değişirse çizgi gizlenir, eskisine dönünce geri gelir',
    'İzleme ▾ menüsünden yön seçilince Gez aracına geçilir; böylece ilk tık çizgiyi sabitler. Diğer araçlarda bildirim bunu söyler'
  ]},
  {v: '3.04', d: 'İzleme: etiketleri gizle, yatay izleme', items: [
    'İzleme ▾ menüsü: gezinirken görünen değer etiketi gizlenip gösterilir (kısayol Shift+X); gizliyken imleçle birlikte yalnız çizgi hareket eder. Sabitlenen çizgilerin etiketleri ayrıca gizlenebilir (PNG / SVG çıktısında da)',
    'Yatay izleme: yön Dikey, Yatay ya da İkisi. Yatay çizgi imlecin olduğu alt grafikte Y değerini gösterir; tıklayınca sabitlenir, kutusu sürüklenir, kendi etiketiniz ve kesin Y değeri yazılabilir (ör. sınır çizgisi). Oturum kaydına ve dışa aktarmaya girer'
  ]},
  {v: '3.03', d: 'Ad değiştirince kanal ağaçta yerinde kalır', items: [
    'Adı değiştirilen parametre dosyasındaki, cihazındaki ve grubundaki (ör. ivme ▸ X, Y, Z) yerinde kalır ve yeni adıyla yazılır; önce grup içinde eski adı görünmeye devam ediyor ya da kanal grubundan çıkıyordu',
    'Ad değişince parametre soldaki listede bulunduğu yerde açılıp seçilir; bildirimde dosyası ve grubu yazar',
    'Türetilmiş kanallar ilk kez oluşunca açık dosyanın listesi artık kapanmaz'
  ]},
  {v: '3.02', d: 'Lejantta ad değiştirince kısa ad', items: [
    'Lejantta adı değiştirilen parametre (özellikle adında boşluk varsa) Kısa seçiliyken de tam yolla görünüyordu; artık yalnız yazdığınız ad görünür, Tam yol önündeki yolu da gösterir',
    'Kısa ad açıkken lejantta ad düzenlemek yalnız son parçayı değiştirir, yol korunur'
  ]},
  {v: '3.01', d: 'Lejantta kısa ad düzeltmesi', items: [
    'Lejant ▸ Ad ▸ Kısa artık .mat yapılarındaki noktalı adlarda (B.obc.sicaklik → sicaklik), grup adı boşluk içeren kanallarda, birden çok dosyadan gelen aynı adlı kanallarda ve Spektrum sayfasında da çalışır; önce yalnız “/” ile ayrılan adlar kısalıyordu'
  ]},
  {v: '3.00', d: 'Parametre etiketleri: kendi kurallarınız', items: [
    'Ayarlar ▸ Parametre etiketleri: ad kalıbına göre etiket (tür) verilir, ör. alpha, beta → Konum/Açı; tsxp → Titreşim. Kurallar eklenir, silinir, düzenlenir, sıralanır; her kuralın açık dosyalarda kaç parametreye uyduğu yazarken görünür',
    'Hazır listede olmayan türler için kendi etiketiniz (ad ve renk) tanımlanır; ağaçta, süzgeçlerde ve Y ekseni adında kullanılır',
    'Ağaçta sağ tık ▸ Etiketini değiştir: seçili parametrelere doğrudan etiket. Kurallar bu bilgisayarda saklanır, dosyaya aktarılıp başka bilgisayarda alınabilir'
  ]},
  {v: '2.99', d: 'Akustik: hız çarpanı kendiliğinden değişmez', items: [
    'Hız çarpanı düşük örneklemeli kanalda kendiliğinden yükseltilip öyle kalıyordu (200 Hz kanalda ×40). Artık yalnız siz değiştirince değişir; düşük örneklemeli kanal gerçek süresinde çalınır ve WAV olarak kaydedilir',
    'Kaynak kartında Kanal seçimi: Otomatik, başka bir alt grafikte aralık değiştirilse de dinlenen ses kanalında kalır; istenen kanal listeden sabitlenebilir'
  ]},
  {v: '2.98', d: 'Rapor düzenleme, izleme etiketleri, lejantta katman ve ad', items: [
    'Rapor: eklenen her şey art arda birikir ve bu bilgisayarda saklanır; pencere yenilense, program kapansa ya da ikinci pencere açılsa da kaybolmaz. Oturum açmak rapordaki öğeleri artık silmez, sona ekler',
    'Raporu düzenle penceresi (Dışa aktar ▾): küçük görselli liste, sürükleyerek sıralama, altyazı, görseli değiştirme, tablo hücresi / satırı / sütunu düzenleme, çıkarma ve geri alma',
    'Altyazılar kendiliğinden yazılır (Şekil 1: Zaman grafiği – parametreler (aralık)); kapaktan sonraki ilk sayfada Şekil listesi ve Tablo listesi bulunur (PDF, HTML ve Word). Word’de numaralar güncellenebilir alandır',
    'Grafikten tablo: spektrumda işaretlenen tepeler (sayısı ayarlanır), zaman grafiğinde görünen aralığın kesim kesim min / maks (zamanlarıyla) / ortalama / RMS / std tablosu, imleç ölçümleri',
    'İzleme çizgilerine kendi metniniz yazılır (ör. “Ateşleme anı”): kutuya çift tık ya da kutunun yanındaki T. Yalnız etiket gösterilebilir ya da altına X ve parametre değerleri eklenebilir; tüm alt grafiklerde ya da yalnız birinde. PNG / SVG / rapor çıktısına ve oturum kaydına girer. Kutuyu otomatik yerine almak için etiket penceresinde “Yerini sıfırla”',
    'Lejantta katman sırası: parametreyi tutup yukarı / aşağı sürükleyin, üstteki izin çizgisi önde çizilir (sağ tık menüsünde En öne getir / En arkaya gönder; telefonda satır başındaki ≡). Renkler ve etkin iz değişmez',
    'Dolu bir grafiğe eklenen iz etkin iz olur, lejantın en üstüne ve öne gelir',
    'Lejanttan ad değiştirme: ada çift tık ya da F2. Ad kanal listesinde, tüm lejantlarda, spektrumda ve dışa aktarmada birlikte değişir',
    'Spektrum, oktav ve SRS çizgileri zaman grafiğindeki renk, kalınlık ve çizgi türüyle çizilir; zaman grafiğinde sonradan yapılan değişiklik ve katman sırası da aktarılır.',
    'Ref Min / Ref Max denetimi kapatılabilir: Ayarlar ▸ Ref Min / Max denetimi ya da Telemetri ▸ Ayarlar ▸ Çıktı. Kapalıyken sınır çizgileri, kırmızı işaretler ve uyarılar gösterilmez',
    '.mat olarak kaydederken Ref Min / Ref Max değerlerinin dosyaya yazılıp yazılmayacağı sorulur (kanalları, grafiği ya da tüm telemetri kaydını kaydederken). “Çöz ve dosyalara yaz” için aynı seçenek Telemetri ▸ Ayarlar ▸ Çıktı bölümündedir'
  ]},
  {v: '2.97', d: 'İzleme kutuları ve grafik yazı boyutu', items: [
    'İzleme: sabitlenen çizgilerin değer kutuları sürüklenerek taşınır; yeri kaydırma ve yakınlaştırmada çizgiyle birlikte korunur, PNG / SVG çıktısında da aynıdır. Çift tık kutuyu otomatik yerine alır',
    'İzleme: birden çok alt grafik varken kutunun üzerine gelince çıkan ✕ (ya da kutuyu seçip Delete; telefonda alttaki “Bu kutuyu sil”) yalnız o alt grafikteki kutuyu siler. Çizgi ve öteki kutular kalır; bildirimdeki “Geri al” ile ya da o grafikte çizgiye tıklayınca geri gelir',
    'Yazı ▾ menüsü: eksen adı, eksen sayıları, başlık ve imleç / izleme kutusu yazı boyutları ayrı ayrı ayarlanır (hazır: Normal, Rapor, Çok büyük). Kenar boşlukları kendiliğinden açılır; ekranda ve PNG, SVG, pano, rapor çıktısında geçerlidir, ayar saklanır. Lejant boyutu eskisi gibi Lejant menüsündedir'
  ]},
  {v: '2.96', d: 'Zaman ekseni parametresi ve ofset video ile sese de uygulanır', items: [
    'Bir parametre dosyanın zaman ekseni yapılınca (ya da ofset eklenince) kamera kayıtları da o zamana yerleşir: grafikteki konum çizgisi, imleçle / sürükleyerek sarma, “İmlece git” ve “Grafik izlesin”',
    'Ses oynatma çizgisi, sarma ve işarete gitme de aynı zamanı kullanır; kayıp paketli kanallarda çizgi artık sesle birebir ilerler',
    'Eşleme ya da ofset değiştiğinde video ve ses sarılmaz; imleçler, konuşma / olay işaretleri, gürültü aralığı ve test fazları verisiyle birlikte taşınır',
    'Ayrı açılan video dosyasına da “Zamana ofset ekle…” ile başlangıç zamanı verilebilir']},
  {v: '2.95', d: 'Titreşim gibi yoğun verilerde akıcı gezinme ve zamana ofset ekleme', items: [
    'Yoğun (titreşim) kanallar çok daha hızlı çizilir: ekran ölçeği %125 / %150 olan bilgisayarlarda ve telefonlarda kaydırma, yakınlaştırma ve arayüz takılmaz. Çizilen veri ve SVG / PNG çıktıları aynıdır; telemetri şekillerinde de geçerli',
    'Lejanttaki Grms (görünen aralık) büyük kanallarda her kaydırmada baştan hesaplanmaz',
    'Zamana ofset ekle: dosyaya ya da kanala sağ tık (telefonda basılı tutma) → dosyanın tüm kanallarının zamanına sabit saniye eklenir. Zaman ekseni eşlemesi varsa korunur, ofset üstüne eklenir; iki imleç arasındaki fark tek düğmeyle ofset yapılabilir',
    '“Bu kanalı dosyanın zaman ekseni yap” penceresine de Ofset alanı eklendi. Ofset türetilmiş kanallara, kameraya, dışa aktarmaya ve oturum dosyasına da yansır']},
  {v: '2.94', d: 'Telefonda klavye kısayollarının yerine grafiğin altında işlem çubuğu', items: [
    'Kutu / kement ile nokta seçince altta düğmeler çıkar: Sil, Geri getir (silinmiş nokta seçildiyse), Buraya yakınlaş, Seçimi kaldır; seçim yokken Kutu / Kement, Geri al, Yinele, Silinenler',
    'İmleç: İmleç ekle, seçili imleci sil, Adlandır, Araya yakınlaş, Hepsini sil · Yakınlaştırma: Yaklaş, Uzaklaş, Önceki, Sığdır · İzleme: Çizgileri kaldır, Kapat. Zaman, Spektrum ve Dağılım görünümlerinde ve telemetri şekillerinde',
    'Silme bildiriminde “Ctrl+Z” yerine Geri al düğmesi var; dokunmatik ekranda düğme ve notlardaki klavye kısayolları gösterilmez',
    'Kanal listesinin altındaki ⋯ düğmesi, seçili kanalların diğer işlemlerini (yeniden adlandır, dışa aktar …) açar; geri tuşu önce seçimi kaldırır, sonra araçtan çıkar']},
  {v: '2.93', d: 'Android sürümü (APK), telefon düzeni ve dokunmatik grafik', items: [
    'Android sürümü (APK): aynı MATView telefonda ve tablette çalışır; internet bağlantısı gerekmez, veriler telefondan çıkmaz',
    'Telefon düzeni: kanallar ve araç paneli çekmece olarak açılır, grafik tüm ekranı kaplar; masaüstü görünümü değişmedi',
    'Dokunmatik grafik: iki parmakla yatay / dikey yakınlaştırma, tek parmakla kaydırma (y ekseni kaymaz), çift dokunuşla sığdırma, basılı tutarak imleç',
    'Android: dosya açma, kaydetme ve klasör telefonun kendi pencereleriyle; dosya yöneticisinden “MATView ile aç”; canlı UDP telemetri; rapor yazdırma / PDF']},
  {v: '2.92', d: 'Telemetri çözücü: sağlam parametrelerin sessizce kaybolduğu durumlar giderildi', items: [
    'Düzeltme: başlığında (header) 1-2 bit hatası olan çerçeve, içindeki parametreler sağlam olsa da tümüyle atılıyordu; yeri ve sonraki başlık doğrulanınca artık korunur (Ayarlar > Bozuk header onarımı, varsayılan açık)',
    'Düzeltme: çözücü verinin içinde tesadüfen geçen başlığa kilitlenip çöp çerçeve üretebiliyor ve ardından gelen sağlam çerçeveyi yutabiliyordu',
    'Düzeltme: tek çerçevede bozuk okunan sayaç değeri, kayıp olmadığı hâlde o sıradaki undersample paketini düşürüyordu; karar artık sonraki çerçevelere bakılarak verilir',
    'Düzeltme: şablonda hatalı bir satır varsa ondan sonraki "auto" index\'li satırlar kayıyor ve yanlış değer okunuyordu',
    'Düzeltme: aynı birimde adı tekrar eden ikinci parametre düşüyordu (artık ad_2); formülü hatalı parametre düşüyordu (artık ham değeriyle ad_ham)',
    'Düzeltme: "Parametreler" ile seçim yapıldıktan sonra şablona eklenen parametreler sessizce çözülmüyordu; artık kendiliğinden seçilir',
    'Yeni: şablonda olup MATView\'e gelmeyen her parametre nedeniyle listelenir (bildirimdeki Gelmeyenleri listele, dosyaya sağ tık, telemetri sonuç paneli ve günlük)',
    'Yeni: 32 bayta kadar bayt dizileri MATView\'e kanal olarak gelir (ad[0], ad[1] …)',
    'Değerlere kalite filtresi uygulanmaz: uç değer, NaN ve Inf olduğu gibi yazılır; bozukluk içermeyen kayıtta çıktı 2.86 ile birebir aynıdır (testle doğrulanır)'
  ]},
  {v: '2.91', d: 'Kod sekmesi: hata ayıklayıcılı IDE, sınıflar, yüzlerce yeni işlev, 3B figürler; bölünmüş .mat parçaları birleşir', items: [
    'Yeni: .mat açılırken 2 GB sınırı yüzünden satırlarından bölünmüş parçalar (<ad>_p1, <ad>_p2 …) kendiliğinden tek değişken olarak birleştirilir; yalnız gerçekten sınır nedeniyle bölünmüş parçalar birleşir, benzer adlı kendi değişkenlerinize dokunulmaz',
    'Yeni: Hata ayıklayıcı (MATView.exe) — satır numarasına tıklayarak kesme noktası, sağ tıkla koşullu kesme noktası, adım (F10), içine gir (F11), dışına çık (Shift+F11), devam (F5), duraklat, hatada dur, çağrı yığını; duraklarken o işlevin değişkenleriyle komut yazılabilir (K>>)',
    'Yeni: Değişken düzenleyici (çalışma alanında çift tık): matris, hücre, yapı, tablo gezinme ve hücre düzenleme; Çiz, Kopyala, .mat olarak kaydet',
    'Yeni: Komut penceresi — Tab ile tamamlama, çok satırlı komut, oturumlar arası geçmiş (↑ yazdığınızla başlayanları arar); input ve keyboard çalışır',
    'Yeni: Anahat (Ctrl+Shift+O), tanıma git (F12), kullanımları bul (Shift+F12), dosyalarda ara (Ctrl+Shift+F), yeniden adlandır (F2), girintiyi düzelt (Ctrl+I), imza ipucu, işlev yardımı (F1), profil (yavaş satırlar), hatada tıklanabilir çağrı yığını',
    'Yeni: Dil — classdef sınıfları (kalıtım, handle, enumeration, olaylar, işleç aşırı yükleme), iç içe işlevler, arguments blokları, dize dizileri, paketler (+paket) ve import, f(ad=değer), N boyutlu genişletme',
    'Yeni: 600 kadar işlev — ode45 / ode23 / ode15s, fmincon, linprog, quadprog, integral2/3, dağılımlar ve testler, cheby1/2, ellip, fir1, firls, freqz, resample, decimate, spectrogram, stft, cwt, rainflow; tf / ss, bode, margin, step, lsim, c2d, lqr (tek giriş-tek çıkış); categorical, tablo birleştirme, JSON, datetime yardımcıları',
    'Yeni: Figürler — çizgi / eksen tutamaçları (h.LineWidth, ax.XLim …), surf, mesh, plot3 (fareyle döndürme), imagesc, contourf, renk çubuğu, yyaxis, gruplu / yığılmış çubuk, pasta, kutupsal, quiver, boxplot, heatmap, xline / yline, text, işaretçi biçimleri; saveas / exportgraphics PNG kaydeder',
    'Düzeltme: birçok işlev seçimlik parametreyi sessizce yok sayıyordu (ör. diag(v,k), round(x,n), accumarray boyutu, unique \'stable\'/\'rows\', hann \'periodic\', filter boyutu, prctile sütunları); 224 kullanım biçimi tek tek sınandı',
    'Düzeltme: karmaşık sayılarda sanal kısmı atan işlevler (prod, cumsum, conv, filter, poly, det, inv, A/B, trapz, diff …) düzeltildi; eig, svd, qr, lu, chol artık karmaşık matris kabul ediyor. Sonuçlar numpy / scipy ile karşılaştırılıyor',
    'Düzeltme: artan olmayan x ile çizim (ör. çember) ve figürde negatif çubuklar yanlış görünüyordu',
    'Binary çözüm ve .mat yazma kodu değişmedi; altın çıktı ve hız testleri geçiyor'
  ]},
  {v: '2.90', d: 'Kod incelemesi: çözüm güvencesi testleri, 2 GB üstü sütunlar, tarayıcı hızı, altyapı', items: [
    'Düzeltme: çözümde 2 GB MAT v5 sınırını tek başına aşan sütun (ör. çok yüksek hızlı parametre) .mat\'e yazılmıyordu; artık satırlarından <ad>_p1, <ad>_p2 … parçalarına bölünür (MATLAB\'da alt alta birleşir), zaman t de aynı şekilde',
    'Düzeltme: MATView\'in "seçili kanalları .mat kaydet" yazıcısında 2 GB\'ı aşan değişkenin boyut alanı taşıp bozuk dosya oluşuyordu; aynı biçimde bölünür',
    'Çerçeve tarayıcısında header araması yerel bellek taramasıyla (indexOf) yapılır: senkron kaybı / bozuk bölgelerde ~10× hızlı. Aynı adı taşıyan ikinci bir işlev bunu fark edilmeden eziyordu (video akışı için ayrı ad verildi)',
    'Tek örnekli / tek elemanlı parametreler için döngüsüz kısa yol',
    'Şablon sütunları tek bir şemadan (TC) okunur: Ref Min / Ref Max / Açıklama ve temel sütunların konumları tek yerde',
    'Başlatıcı: izinli klasör içindeki sembolik bağ / junction üzerinden klasör dışına yazma engellendi; anahtar sabit sürede karşılaştırılır',
    'file:// ile açılışta eski /api/args isteği yapılmaz (konsol hatası)',
    'Testler: altın çıktı karşılaştırması ve 2.86 çekirdeğiyle çapraz doğrulama (t_golden), tarayıcı bulanık testi (t_scanfuzz), hız eşiği (t_perf), 2 GB bölme (t_matsplit, pw_matsplit), global ad çakışması denetimi; test koşucusu paralel (~10 dk → ~5 dk), kararsız testler yeniden denenir; GitHub Actions']},
  {v: '2.89', d: 'Telemetri şablon sütunları başlık adından okunur (ek sütunlar veriyi kaydırmaz)', items: [
    'Düzeltme: 2.87–2.88\'de şablona eklenen sütunların başlığı beklenen yazımda değilse (ör. "Referans Minimum (Ref Min)") ya da araya başka bir sütun eklendiyse sütunlar kayıyor, parametreler yanlış çözülüyor ve hatalı satırlar atlandığı için bir kısmı MATView\'e gelmiyordu',
    'Başlık satırı tanınınca her sütun ADINDAN okunur: Birim, Etiket, Index, Değişken, Tip, Eleman Sayısı, Formül, Byte/Bit Endian, Örnek Sayısı, Undersample Header, isUndersample; sıraları ve araya/sona eklenen sütunlar çözümü etkilemez',
    'Ref Min / Ref Max ve açıklama başlıkları daha esnek tanınır ("Referans Minimum (Ref Min)", "Ref. Alt", "Bit Anlamları" …); tanınmayan sütunlar yok sayılır ve işlem kaydında listelenir',
    'Şablon içe aktarılınca işlem kaydına sütunların nasıl eşlendiği yazılır',
    'Başlık satırı yoksa eski konum düzeni (A Birim, B Etiket, C Index …) kullanılır']},
  {v: '2.88', d: 'Telemetri çözümü hızlandı; şablonda açıklama / bit anlamları sütunu', items: [
    'Çözüm sırasında arka plandaki çerçeve sayımı durdurulur (aynı dosya ikinci kez okunmaz, ağ paylaşımında trafik yarıya iner); sayım gerekirse dosya satırındaki "çerçeveleri say" ile başlatılır',
    'Dosya 16 MB parçalarla ve iki parça önden okunur (okuma ile çözüm üst üste biner); parça sınırında büyük kopya yapılmaz. 1,4 GB sentetik kayıtta çözüm ~9 sn → ~5 sn',
    'Referans aralığı denetimi çözüm sırasında yapılır (veri ikinci kez okunmaz); aralık dışı satırlar .mat\'e K×2 [ilk son] kesimler olarak yazılır (ad_aralikDisi), dosya şişmez',
    'Seçili kanalları .mat kaydetmede kanallar önden yüklenir',
    'Şablonda Açıklama / Bit Anlamları sütunu başlıktan tanınır (yeri serbest, çok satırlı); telemetri ekranında Sütunlar menüsünden açılır, değer ipucunda görünür; çözülen verilere eklenmez',
    'Şablon başlıklarında Türkçe karakterler doğru tanınır (ör. "Referans Üst")',
    'Giriş sayfası kartları 3×2 eşit ızgara']},
  {v: '2.87', d: 'Telemetri şablonunda referans aralığı (Ref Min / Ref Max) denetimi', items: [
    'Çözücü şablondaki Ref Min / Ref Max sütunlarını başlık adından tanır (sütun yeri serbest; "Ref. Min", "ref_min", "Referans Maks" vb.); ondalık virgül kabul edilir',
    'Değeri girilmiş parametrelerde aralık dışı örnekler günlüğe UYARI olarak yazılır (adet, oran, ilk zaman, en küçük / en büyük) ve sonda özet verilir; ref girilmemiş parametreler eskisi gibi çözülür',
    '.mat çıktısına ad_ref ([min max], tanımsız taraf NaN) ve ad_aralikDisi (aralık dışı satır indeksleri) alanları eklenir',
    'Canlı tabloda aralık dışı değerler kırmızı ⚠ ile gösterilir; Ref Min / Ref Max sütunları tabloda düzenlenebilir',
    'MATView: grafikte kesikli kırmızı ref min / ref max çizgileri ve aralık dışı örneklerde kırmızı noktalar; ağaçta ⚠; açılışta özet bildirimi ve "Listele" tablosu; Kalite denetiminde "referans dışı"',
    'Çözücünün yazdığı .mat dosyaları MATView\'de açılınca ad_ref alanı tanınıp kanala bağlanır',
    'Giriş sayfasındaki ayrı "Binary" kartı kaldırıldı (aynı işi "Telemetri binary" yapıyor)']},
  {v: '2.86', d: 'MATLAB .fig grafik figürleri çizilir (arayüz sanılmaz)', items: [
    '.fig dosyası düğme / tablo gibi arayüz öğesi içermiyorsa grafik figürü olarak açılır: eksenler, çizgiler (renk, kalınlık, kesikli / noktalı, işaretçi ve boyutu, DisplayName), başlık, eksen adları, log ölçek ve elle verilmiş eksen sınırları Figür sekmesinde çizilir; alt grafikler figürdeki yerlerine göre ızgaraya yerleşir. Eskiden her .fig GUIDE arayüzü sanılıp yalnız kutu düzeni gösteriliyordu.',
    'Figür sekmesinde “Kanal olarak aç”: figürdeki çizgiler Zaman sekmesine kanal olarak aktarılır (x zaman ekseni olur; aralıklar düzensizse düzenli ızgaraya aradeğerlenir) — imleç, spektrum, istatistik gibi tüm analizler kullanılabilir.',
    'Arayüz .fig’i önizlemede kalır; içinde çizim de varsa “Çizimleri göster” düğmesi çıkar. Çizgi verisi bulunamayan figürde ad ve değer içermeyen yapı raporu gösterilir.',
    '.mat okuyucu: UTF-8 (miUTF8) yazılmış metinlerde Türkçe karakterler bozuluyor ve son harf kırpılıyordu; düzeltildi (kanal açıklamaları, birimler, metin değişkenleri, .fig başlıkları). Figür görünümü art arda açıldığında görünmez grafik bırakmıyor.',
  ]},
  {v: '2.85', d: 'Kanal adlarını değiştirme: toplu bul / değiştir ve tek kanal', items: [
    'Kanal adlarında toplu bul / değiştir: arama kutusunun yanındaki “A→” düğmesi, kanala sağ tık ▸ “Adlarda bul / değiştir…” ya da dosyaya sağ tık ▸ “Kanal adlarında bul / değiştir…”. Konum: adın başında (ör. “harmonic_frequency_for_” silinir, değişken adı kalır), sonunda, her yerde ya da düzenli ifade ($1, $2 ile). Kapsam: seçili kanallar, süzgeçle görünenler, bir dosya ya da tüm dosyalar. Uygulamadan önce eski → yeni ad önizlemesi; boş ya da aynı dosyada çakışan ad varsa hiçbir ad değiştirilmez.',
    'Tek kanal: sağ tık ▸ “Yeniden adlandır…” ya da ağaçta kanal seçiliyken F2.',
    'Yeni ad her yerde geçerli: kanal ağacı, lejant, zaman / spektrum / XY iz etiketleri, imleç tablosu, sık kullanılanlar (★ korunur), dışa aktarma (.mat / CSV / Excel) ve Kod sekmesi. Grup / cihaz öneki (ör. “SİSTEM/…”) korunur. Bildirimdeki “Geri al” ile dönülür. Oturum dosyası ilk adları da saklar: oturum yeniden açılınca adlar yine uygulanır.',
  ]},
  {v: '2.84', d: 'Tüm alt grafiklerin spektrumu, alt alta', items: [
    'Araç çubuğunda “Tüm spektrumlar”: Zaman sekmesindeki her alt grafiğin spektrumu (Analiz ▸ Spektrum ayarlarıyla: PSD / FFT, NFFT, pencere, örtüşme, kapsam) hesaplanır ve Spektrum sayfasında aynı sırayla alt alta gösterilir; her alt grafikteki izler kendi spektrum grafiğinde, ortak frekans ekseni yalnız en altta. Aynı seçenek Analiz ▸ Spektrum kartında (“Tüm grafikler (alt alta)”) ve alt grafik araç çubuğundaki spektrum düğmesinde Shift+tık ile.',
    'Spektrum bilgi metni (Δf, ENBW, bölüt, serbestlik derecesi) alt grafik alt grafik yazılır. UNV spektrumları ve test profili karşılaştırması, alt alta spektrumda etkin (tıklanan) alt grafiğe eklenir.',
  ]},
  {v: '2.83', d: 'Alt alta grafiklerde Y ekseni değerleri görünür', items: [
    'Eksen değer adımı yeniden: görünür aralıkta en az 3 değer kalacak şekilde 1·2·5 × 10ⁿ adımlardan seçilir. Eskiden aralık önce yukarı yuvarlandığı için alçak alt grafiklerde (ör. ±40 aralığa 50’lik adım) Y ekseninde yalnız “0” kalıyordu; artık −40 / −20 / 0 / 20 / 40 gibi değerler yazılır. Aynı düzeltme X ekseni, sağ Y ekseni ve spektrogram / renk çubuğu eksenlerinde de geçerli.',
    'Alt alta grafiklerde bir grafiğin en üst ve en alt Y değeri kutunun içine kaydırılır; komşu grafiklerin uç değerleri (ör. “−50” ile “100”) üst üste binmez.',
  ]},
  {v: '2.82', d: 'Büyük Dewesoft dosyaları (2 GB+): anında açılış, tek geçişte okuma; süzgeçte gizli kanallar belirtilir', items: [
    'Dewesoft .dxd / .d7d dosyası artık belleğe okunmaz: açılışta yalnız dizin, kurulum ve blok dizini okunur (2 GB dosya ~0,6 s’de açılır; 1,9 GB sınırı kalktı). Kanal verisi istenince diskten ~32 MB’lık parçalarla tek geçişte okunur; aynı anda istenen kanallar aynı geçişte çıkar.',
    'Bir geçişte, bellek payına (makinenin belleğine göre 0,4–1,5 GB) sığan diğer kanallar da ham hâlde önbelleğe alınır: sonraki kanallar diske gitmeden anında gelir. Kanal teslim edilince ham kopyası bırakılır, yer kalan kanallara açılır; 2 GB / 72 kanallı dosyanın tamamı en çok iki geçişte okunur. Okuma sırasında ilerleme çubuğu ve İptal; bellek yetmezse önbelleğe alma durur, istenen kanal yine okunur.',
    'Kanal ağacı: tür / arama / ★ süzgeci bir dosyada kanal gizliyorsa dosyanın altında “N kanal süzgeç nedeniyle gizli · Süzgeci kaldır” satırı çıkar (dosya satırındaki “39/72” gibi sayı: görünen / toplam).',
  ]},
  {v: '2.81', d: 'Dewesoft veri dosyaları: .dxd / .dxz (ve eski .d7d)', items: [
    'Dewesoft kayıtları doğrudan açılır (Aç, sürükle-bırak, Klasör paneli; karşılama ekranında “Ölçüm kaydı”). Kurulum ya da Dewesoft kütüphanesi gerekmez. Dosya yapısı resmi Dewesoft okuyucu kütüphanesinin çıktısıyla karşılaştırılarak çözüldü; herkese açık üç örnek dosyada (500 kHz 16 bit analog; zaman damgalı / karmaşık sayılı hesap kanalları ve kayıttan sonra hesaplanmış modül; eski .d7d) tüm kanallar resmi kütüphaneyle birebir aynı.',
    'Senkron kanallar (analog girişler, hesap kanalları; 8/16/32/64 bit tamsayı, float, double; azaltılmış örnekleme SRDiv) dosyanın örnekleme hızında gelir. Kayıt başı / sonu dosyadaki olaylardan alınır; zaman ekseni kayıt başından başlar. Ölçek katsayısı kurulumdan okunur ve her blokta Dewesoft’un yazdığı RMS ile doğrulanır; uymazsa (ör. farklı kart / bit derinliği) katsayı veriden bulunur.',
    'Asenkron (zaman damgalı) kanallar — hesaplanmış GRMS, tepe, frekans gibi — düzenli zaman ızgarasına doğrusal aradeğerlenir; karmaşık sayılı kanallarda genlik alınır. Kayıttan sonra (çevrimdışı) hesaplanmış modüllerin asenkron kanalları da okunur.',
    'Okunmayanlar (açılışta bildirilir): dizi kanallar (FFT / spektrum blokları), çevrimdışı modüllerin senkron kanalları, metin / CAN kanalları, eski .d7d dosyalarının zaman damgalı kanalları. Dosya sağ tık ▸ “Dewesoft tanılama raporu (anonim)”: kanal adı, birim ve ölçüm değeri içermeyen yapı raporu (akışlar, veri tipleri, konumlar, ölçek doğrulaması) — okunamayan bir kanal olursa bu metin yeterli.',
  ]},
  {v: '2.80', d: 'Sağ panelde akordeon: bir bölüm açılınca diğerleri katlanır', items: [
    'Sağ paneldeki bölümler (Analiz, Temizle, Araçlar, Çıktı… sekmelerindeki kartlar) soldaki dosya listesi gibi davranır: bir bölümü açınca aynı sekmedeki diğer açık bölümler kendiliğinden katlanır ve açılan bölüm görünür alana kaydırılır. Açık bölümü yeniden tıklayınca katlanır; sekmeler birbirini etkilemez.',
  ]},
  {v: '2.79', d: 'Ortak x ekseni yalnız en altta; dikey izleme de MATLAB biçiminde', items: [
    'Alt alta grafiklerde “x eksenlerini eşle” açıkken (ve x adı/ölçeği hepsinde aynıyken) x değerleri ve x adı yalnız en alttaki grafikte yazılır; üsttekilerde yalnız tikler kalır ve aradaki boşluk daralır. PNG / SVG çıktısında artık her grafikte x adı yazılıp alttaki grafiğin üstüne binmiyor. Eşleme kapatılınca her grafik kendi x değerlerini gösterir (x adları farklıysa her grafikte ad da yazılır ve boşluk buna göre açılır). Çok sütunlu düzende her sütunun en altı esas alınır.',
    'Dikey izleme (fareyle gezinme ve sabitlenen izleme çizgileri): kutu MATLAB datatip’i gibi — üstte “X değer”, altında her iz için renk çizgisi, kısa ad ve kalın mavi değer; tek izli grafikte yalnız “X / Y”. Kutular lejanta, imleç etiketlerine ve birbirine çakışmayacak yere geçer.',
    'İmleç etiketi yer bulamazsa lejantın altına ya da en az örtüşen yere geçer; noktadan uzak kalırsa ince bir bağlantı çizgisi çizilir.',
    'İmleç paneli ve dışa aktarılan imleç tablosu da kısa adı kullanır (tam ad, paneldeki imleç adının üzerinde).',
    'Düzeltme: PNG / SVG dışa aktarımı sonrası ekrandaki ilk çizimde imleç etiketinin lejantı göremeyip üstüne binmesi.',
  ]},
  {v: '2.78', d: 'MATLAB’a yakın görünüm: yalın imleç etiketi, kısa adlı lejant, kutulu eksen', items: [
    'İmleç etiketi MATLAB datatip’i gibi yalnız “X değer / Y değer” gösterir (değer kalın ve mavi); nokta içi dolu, dikey çizgi yok. Etiket lejanta ya da başka bir imleç etiketine çakışırsa kendiliğinden diğer köşeye geçer; yine tutulup taşınabilir. Eski ayrıntılı kutu (iz adı, C1/C2, i, tepe/çukur) ve imleçte dikey çizgi Lejant menüsünden açılabilir.',
    'Lejant: kanal yolunun yalnız son parçası (aynı alt grafikte çakışırsa gerektiği kadar uzatılır, aynı ad farklı dosyadansa dosya adı eklenir); tam ad satırın üzerine gelince görünür. Katla / taşı başlığı yer kaplamaz, lejantın üzerine gelince belirir. Çerçeve ince ve koyu, çizgi örneği uzun ve ince. “Tam yol” seçeneği Lejant menüsünde.',
    'Eksenler: dört kenarda içe dönük tikler, koyu çerçeve, açık gri figür zemini üzerinde beyaz eksen (PNG / SVG çıktısında zemin beyaz). Otomatik renkler MATLAB’ın varsayılan sırasında (mavi, turuncu-kırmızı, sarı, mor, yeşil, açık mavi, bordo…).',
  ]},
  {v: '2.77', d: 'Zaman ekseni: atılan iyi saat değerleri en uzun tutarlı diziyle geri alınır; raporda imleç çevresi', items: [
    '“Zaman ekseni yap”: iki kabul edilen saat değeri arasındaki atılmış değerlerden, kesin artan ve her adımda ham zamanın izin verdiğinden fazla ilerlemeyen en uzun dizi geri kabul edilir (2.76’da sırayla bakılıyordu: araya giren tek bozuk değer arkasındaki iyi değerleri engelliyordu; raporda imleç noktasında hâlâ 1,6 s sapma). Donmuş değerler (artmayan) ve bozuk sıçramalar diziye giremez.',
    'Zaman tanılama raporu: her imleçte zaman ekseni eşlemesinin o örneği kabul mü ettiği yoksa aradeğerlediği, eşlenmiş − ham farkı, en yakın kabul edilen örnekler, ±200 örnekteki kabul oranı ve ±12 örneklik çevre tablosu (yalnız imleçteki örneğe göre farklar; ad ve ölçüm değeri yok).',
  ]},
  {v: '2.76', d: 'Zaman ekseni: sık bozuk okunan kesimde iyi saat değerleri korunur', items: [
    '“Zaman ekseni yap”: saatin sık bozuk okunduğu kesimlerde (her 2.–3. değer bozuk) iyi değerler kısa parçalar halinde kaldığı için atılıyor, zamanları komşulardan tahmin ediliyordu; kesimde gerçek veri kaybı varsa tahmin saniyelerce sapıyordu (raporda imleç noktasında saat 5577,65 iken eşlenmiş 5581,69 → imleçler arası 415,8 s; saat ve sayaç 419,8 s). Komşu kabul edilen değerlerin arasına artan sırayla ve ham zamanın izin verdiği ilerlemeyle oturan değerler artık kabul edilir.',
  ]},
  {v: '2.75', d: 'Zaman ekseni: sahte boşluğa gizlenen bit hatası; çok bozuk çerçeve sayacında ayıklama devre dışı', items: [
    '“Zaman ekseni yap”: saatte +2^b’lik bozuk kesimin başı çözücünün sahte boşluğuna denk gelince ileri sıçrama olağan ilerleme sayılıyor, yalnız dönüşü bit hatası olarak tanınıyordu: kesimden sonrası kalıcı +2^b kayıyordu (raporda imleçler arası 424 s, saat ve sayaç 420 s; fark tam 4 s = 2²). Dönüş önceki ileri adımla birlikte açıklanıyorsa ikisi birlikte geri alınır (tersi de: −2^b kesimin dönüşü sahte boşluğa gizlenince).',
    'Çözücü: çerçeve sayacı çok bozuksa (değerlerin %35’ten fazlası tutarsız ya da %10’dan fazlası tutarsızken ayıklanan süre ham kuralın 3 katından uzun) ayıklama uygulanmaz, ham kural kalır ve günlüğe uyarı yazılır: dayanıklı ayıklama bozuk hatları gerçek sanıp 2³¹ çerçevelik “doğrulanmış kesinti”lerle kaydı milyarlarca saniyeye uzatabiliyordu. Zaman tanılama raporunda “SAYAÇ ÇOK BOZUK” olarak görünür; doğru zaman için saat parametresiyle “zaman ekseni yap” kullanılır.',
    'Çözücü: 2^22 çerçeveden (~12 saat) uzun ileri sayaç sıçraması kesinti sayılmaz.',
  ]},
  {v: '2.74', d: 'Telemetri: sık sayaç bit hatasında zaman geri gitmez; zaman tanılama raporu hatası düzeltildi', items: [
    '“Telemetri çöz ve MATView’de aç”ta çözücü sayaç ayıklaması açıkken (önerilen) sık bit hatalı kesimlerde bozuk sayaç değerleri bazen kabul ediliyor, çerçeve zamanı geri gidiyordu (197, 198, 199, 1224, 201…): grafiklerde çizgiler zamanda ileri geri gidip yatay karmaşa oluşturuyordu. Ayıklanmış çerçeve zamanı artık hiç geri gitmez (en uzun azalmayan dizi tutulur, kalanlar bozuk sayılıp aradeğerlenir).',
    'Aynı durumda zaman tanılama raporu “Cannot read properties of undefined (reading \'0\')” hatası veriyordu (ayıklanan çerçeve zamanları kesirli olunca boşluk sınıflaması); düzeltildi.',
  ]},
  {v: '2.73', d: 'Zaman ekseni: eşlenmiş zaman geri gitmez, çok bozuk saatte doğru eşleme; raporda zaman ekseni / çözücü ayarı durumu', items: [
    '“Zaman ekseni yap” sonrası bazı grafiklerde çizgiler zamanda geri dönüyor, noktalar aynı anda üst üste yığılıyordu: eşlenmiş zaman bazı yerlerde geri gidiyordu (zaman → örnek araması da bozuluyordu). Eşlenmiş zaman artık ham zamanla birlikte artar (geri giden küçük kesimler komşularıyla aynı zamana çekilir).',
    'Atılan (bozuk) saat değerlerinin zamanı, çözücüde araya sahte boşluk girmişse ham zamana göre değil örnek sırasına göre dağıtılır: önceden örnekler boşluğun bir yanına yığılıyordu (çok sayıda nokta neredeyse aynı zamanda, basamak görünümü).',
    'Çok bozuk saatte (değerlerin %20–40\'ı bozuk) eşleme toleransı bozuk değerlerden etkilenip saniyelerce büyüyordu: bozuk değerler kabul edilip 20–30 s kayma oluşuyordu. Tolerans artık ardışık farkların alt çeyreğinden hesaplanır (%20 bozukta hata 27 s → 0,01 s).',
    'Zaman ekseni eşlemesi yoksa raporun başında “ZAMAN EKSENİ: yok — MATView zamanı çözücü zamanıdır” yazılır (eşlemeli ve eşlemesiz raporlar karıştırılmasın).',
    'Telemetri raporunda çözücünün iki sayaç ayarının (bozuk değerleri kayıp sayma, dayanıklı ayıklama) açık / kapalı durumu yazılır.',
  ]},
  {v: '2.72', d: 'Eksen aralığı penceresi, taşınabilir imleç kutuları; zaman ekseni dönüş düzeltmesi', items: [
    'Alt grafik çubuğuna “Eksen aralığı” düğmesi: X ve Y (varsa sağ Y) en küçük / en büyük elle yazılır (virgül de olur, Enter uygular, Esc kapatır). “Aykırısız Y” görünen aralıktaki verinin %0,5–%99,5 yüzdeliklerine ölçekler: tek tük astronomik gürültü değerleri için defalarca yakınlaştırmak gerekmez. “Otomatik Y”, “Tüm X” (Y ayarı korunur). Pencere grafiğin üstünde kalır, başlığından sürüklenir, değerleri yakınlaştırdıkça güncellenir; Ctrl+Z ile geri alınır.',
    'Alt grafik çubuğu ve eksen aralığı penceresi yarı saydam; üzerine gelince %75 opak (alttaki grafik görünür).',
    'İmleç açıklama kutusu tutulup sürüklenerek taşınır (noktaya ince bir çizgiyle bağlı kalır), çift tık varsayılan yerine döndürür; kutu yarı saydam.',
    '“Zaman ekseni yap”: takılı bitin geri dönüşünden önce uzun bozuk kesim (atılmış örnekler) ve çözücü zamanında sahte boşluk varsa dönüş 2^b sayılmıyor, sıfırlanma sayılıp ~5 s ekleniyordu (raporda imleçler arası 425 s, saat ve sayaç 419,6 s). Geri gitmede aradaki gerçek ilerleme 0 ile ham zaman aralığı arasında kabul edilir. Uzun bozuk kesimde rastlantıyla oluşan 4–15 örneklik sahte hatlar, iki uzun hat doğrudan bağlanabiliyorsa atılır (önceden her biri boşluk / sıfırlanma olarak zaman ekleyebiliyordu).',
  ]},
  {v: '2.71', d: 'Zaman ekseni: saat parametresinde bit hatası sıçramaları zaman sayılmıyor', items: [
    '“Zaman ekseni yap” ile seçilen saat parametresinde (ör. saniye cinsinden sistem saati) bir bit uzun süre takılı kalınca (bit 9 → +512 s, bit 7 → +128 s) ileri sıçrama gerçek boşluk, geri dönüşü ise sıfırlanma (süreklilik) sayılıyordu: arada kalan aralığa kalıcı +2^b s ekleniyordu (raporda imleçler arası 927 s, sayaç ~407 s). Ham değerde tam 2^b olan sapma artık bit hatası sayılır; zaman sayacın kendi ilerlemesinden alınır, ham zamandaki sahte boşluk eklenmez.',
    'Eşlemenin hız uydurması ham zamandaki boşluklarda parçalara bölünür: çok sayıda sahte kayıp (çözücü ayıklaması kapalı) eğimi saptırmaz.',
    'Zaman tanılama raporu: imleçlerde çözücü zamanı ve zaman ekseni parametresinin ham / ayıklanmış değeri; imleçler arası fark kaynağa göre (MATView, çözücü, ham sayaç, satır sayısı); eşlemenin geri gitme / bit hatası / boşluk sayıları. Saat adaylarının imleç anındaki değeri ve “aynı aralıkta çözülen çerçeve” zaman ekseni eşlemesi varken yanlış (eşlenmiş zamanla) aranıyordu, düzeltildi.',
  ]},
  {v: '2.70', d: 'Sayaç ayıklama: sahte boşluk yanındaki sıçramalar', items: [
    '“Zaman ekseni yap” (ve telemetri çözücüsü): kısa bir bozuk hattın ikinci parçası “eski hatta dönüş” sayılıp aradaki uzun doğru kesim atılabiliyordu (ör. sahte boşluğun hemen ardından 1 s bozuk, 29 s doğru, 0,5 s yine bozuk); artık aradakiler ancak dönülen hattan uzun değilse bozuk sayılır. İki komşusundan kısa ve tutulması sayacın geri gitmesini gerektiren ara kesim de bozuk sayılır. Sistemin kendi zaman sayacıyla yapılan benzetimde (çözücü zamanı %1 hızlı ve ~330 s sahte boşluklu; saatte bit 11 / 17 hataları) sağlam örneklerde hata 0.'
  ]},
  {v: '2.69', d: 'Sayaç ayıklama: bit hatasının sahte kayıp sayılması düzeltildi', items: [
    'Telemetri çözücüsü (2.68) uzun, karışık bozuk kesimlerde (birden çok bit) bir bitin ters okunduğu bozuk hattı — ör. bit 11 için tam 2048 çerçeve ileride — “bozuk kesim içinde gerçek kayıp” sayabiliyor, ardından kalıcı +20,48 s kayma bırakıyordu (iki imleç arası 420 s yerine 440 s). Artık tam ±2^b ilerleme kayıp sayılmaz; bozuk kesimin sonunda geri dönmeden biten kısa bit hatası hatları da atılır; geri dönüş eski tüm hatlarda aranır (64 kesim sınırı kalktı). Aynı düzeltme “zaman ekseni yap” eşlemesinde de geçerli.'
  ]},
  {v: '2.68', d: 'Telemetri çözücüsü: uzun bozuk / donmuş sayaç kesimlerine dayanıklı', items: [
    'Telemetri çözücüsü ham zamanı (t) çerçeve sayacından hesaplarken artık “zaman ekseni yap” ile aynı dayanıklı ayıklamayı kullanır: bir bitin dakikalarca yarı yarıya yanlış okunduğu uzun bozuk kesimler (önceden 3000 çerçeveden uzunsa 2^b çerçevelik kalıcı sahte sıçrama, ör. bit 13 için 8192) ve sayacın donduğu kesimler ayıklanır. Bozuk kesimin içinde gerçek kayıp varsa kaybın tam yeri belirsizdir (çevresi de bozuk); toplam süre ve kesim sonrası zaman doğrudur.',
    'Geri alınabilir: Telemetri › Ayarlar › Çerçeve sayacı › “Uzun bozuk / donmuş kesimlere dayanıklı ayıklama” (varsayılan açık). Kapatınca 2.67 ve öncesindeki ayıklama kullanılır.'
  ]},
  {v: '2.67', d: '“Zaman ekseni yap”: donmuş sayaçta kayma düzeltildi', items: [
    'Sayaç bir süre donduğunda (zaman ilerlerken aynı değer, ya da ileride bir değerde takılı kalma) eşleme bu kesimi gerçek hat sanıp sonrasını kaydırıyordu: 2.53–2.55\'te yaklaşık −200 s, 2.58–2.65\'te 100 s, 2.66\'da 350 s mertebesinde (kayıttaki düzene göre değişir). Artık bir hattaki her örnek hattın başlangıcına göre denetlenir: donmuş ya da yanlış hızda ilerleyen kesim kararlı hat oluşturamaz, atılır ve aradaki zaman kanalın kendi zamanına göre doldurulur.',
    'Sayacın hızı iki geçişte bulunur (kaba tahmin → ana hattan doğrusal uydurma): örneklemeden yavaş artan (basamaklı) sayaçlarda da kayma yok.'
  ]},
  {v: '2.66', d: '“Zaman ekseni yap”: uzun bozuk sayaç kesimlerinde kayma düzeltildi', items: [
    '“Bu kanalı dosyanın zaman ekseni yap”: sayaçta bir bit dakikalarca yarı yarıya yüksek okunduğunda (uzun bozuk kesim) eşleme, kesim 3000 örnekten uzunsa bozuk değerleri gerçek sanıp kalıcı sahte sıçrama bırakıyordu (bit 15 için 327,68 s, iki kesimde 655,36 s). Sayaçlar farklı birimlerde farklı sıklıkta örneklendiği için hangi sayacın seçildiğine göre sonuç değişiyor, yeniden uygulamak kanalları kaydırıyordu. Yeni ayıklama hatları kanalın kendi (ham) zamanına göre bulur; eski hatta geri dönen kesim süresi ne olursa olsun bozuk sayılır. Gerçek kayıplar boşluk, sayaç sıfırlanması süreklilik olarak kalır; ham zamandaki sahte boşlukta sayaç izlenir.',
    'Büyük .mat tarama önbelleği artık yalnız bellekte: uygulama her açıldığında boş başlar (2.65\'in kalıcı önbelleği açılışta silinir). Önbellek zaman bilgisi tutmaz; aynı oturumda aynı dosya yeniden açılınca tarama atlanır.'
  ]},
  {v: '2.65', d: 'Tek .mat\'te kamera videosu; büyük .mat daha hızlı açılıyor', items: [
    'Telemetri tek .mat (Çöz ve dosyalara yaz › Tek .mat ve MATView\'den “Tüm kaydı tek .mat olarak kaydet”) artık kamera videolarını da içerir: MATView_video_<k> (MP4 baytları; 2 GB\'ı aşarsa parçalı), _sync (video ↔ kanal zamanı) ve _name. MATView .mat\'i açınca videolar sol panelde dosyanın Kamera grubunda, kanal zamanıyla eşli oynar; video belleğe kopyalanmadan dosyadan okunur. Önceden video .mat\'e yazılmıyordu.',
    'Büyük .mat (1,5 GB üstü) açılışı hızlandı: yapıların değişken başlıkları paralel taranıyor (yerel diskte ~2 kat; ağ klasörü ya da virüs tarayıcısı gibi yavaş okumada daha çok), zaman vektörleri paralel okunuyor ve zaman adımı sıralama yerine doğrusal seçimle bulunuyor. 8 GB / 4500 parametreli örnek dosya 3,5 s yerine 1,5 s\'de açıldı.',
    'Aynı büyük dosya (ad, boyut ve değişiklik zamanı aynı) yeniden açılınca başlık taraması önbellekten gelir (örnekte 1,3 s → 5 ms). Dosya değişirse yeniden taranır; son 30 dosya tutulur.'
  ]},
  {v: '2.64', d: '2 GB\'ı aşan .mat yapıları: kanallar eksik açılıyordu', items: [
    '.mat okuyucu 2 GB\'tan büyük bir yapıda (ör. büyük telemetri kaydının tek .mat\'inde bir birim) yapının boyutunu yanlış hesaplıyor (32 bit taşma), o yapıyı ve dosyada ondan sonra gelen tüm değişkenleri atlıyordu; kanalların bir kısmı açılmıyordu. Düzeltildi: mevcut dosyalar yeniden kaydetmeden eksiksiz açılır. Aynı düzeltme .mat içeriği düzenleyicisinde de.',
    'Tek .mat / birim .mat yazıcısı: MATLAB MAT v5\'te 2 GB\'tan büyük değişkeni yükleyemediği için 2 GB\'ı aşan birimler artık yapı yerine Birim_ad düz değişkenleri olarak yazılır (önceden sınır 4 GB idi).'
  ]},
  {v: '2.63', d: 'Silinen noktaları seçerek geri getirme', items: [
    'Temizle › Seçim ve silme: “Silinenleri göster” silinen noktaları grafikte soluk gri gösterir. Kutu / kement seçimi silinmiş noktaları da yakalar (yeşil çerçeveli); “Seçilenleri geri getir” (Shift+Delete) yalnız onları geri getirir. “Görünen aralıktakileri geri getir”: aktif iz ya da “tüm izlere uygula” açıksa grafikteki tüm izler.',
    'Silme geçmişi (Çıktı › Silme geçmişi…): her silme bölgesi için “Göster” (grafikte o aralığa gider, silinenleri gösterir) ve “Geri getir”.',
    'Her geri getirme tek adımdır: Ctrl+Z yeniden siler, Ctrl+Y yeniden getirir; işlem günlüğüne yazılır. Ham veri görünümünde düzenleme kapalıdır.'
  ]},
  {v: '2.62', d: 'Tek .mat ve birim .mat: 2 GB\'ı aşan parametreler artık yazılıyor', items: [
    'Uzun kayıtlarda (ör. 9 GB) çok elemanlı bir parametre MAT v5\'in değişken başına 2 GB sınırını aşınca .mat\'e hiç yazılmıyor, yalnız işlem kaydına uyarı düşüyordu; tek .mat\'te parametreler eksik kalıyordu. Artık bölünerek yazılır: sayısal matrisin her sütunu ayrı değişken (Birim_ad_1, Birim_ad_2 …; birim .mat\'inde ad_1 …), byte dizileri sütun blokları (ad_b1, ad_b2 …). MATView bunları kanal olarak açar, zaman Birim_t\'den alınır. Bölünen alanlar işlem kaydında listelenir.',
    'Tek sütunu bile 2 GB\'ı aşan alan (yaklaşık 268 milyon örnek) hâlâ yazılamaz; bu durumda işlem kaydına HATA düşer.'
  ]},
  {v: '2.61', d: 'Tek .mat: büyük birimlerde de tüm parametreler', items: [
    'MAT v5 yapı sınırını (4 GB) aşan birimler tek .mat\'e “Birim_ad” düz değişkenleri olarak yazılır; bu değişkenlerde 256\'dan çok elemanlı parametreler 2.60\'ta da açılmıyordu. Yön artık “Birim_t” / “Birim_frame_counter” uzunluğuna göre bulunur.',
    'Zaman tanılama raporu (dosyaya sağ tık): yeni “Kanala açılmayan sayısal değişkenler” bölümü; açılmayan her değişken boyutu, tipi ve nedeniyle (adlar gizli) listelenir.'
  ]},
  {v: '2.60', d: 'Tek .mat: çok elemanlı parametrelerin hepsi açılıyor', items: [
    'Telemetri “Tüm kaydı tek .mat olarak kaydet” dosyası MATView\'de açılınca 256\'dan çok elemanlı parametreler (ör. 300 elemanlı dizi; .mat içinde N satır × 300 sütun matris) kanal listesine gelmiyordu; kayıt eksik yazılmış gibi görünüyordu. Veri dosyada eksiksizdi, eksik olan açmaydı. Matrisin yönü artık aynı yapıdaki t / frame_counter vektörüne göre belirlenir: satır sayısı zaman uzunluğuna eşitse her sütun bir kanal olur, sınır yoktur. Zaman vektörü olmayan matrislerde eski kural (kısa kenar, en çok 256) sürer.',
    'Byte dizileri (uint8, 256 bayttan geniş; ör. payload) yine kanal yapılmaz; oturumda da kanal değildir.'
  ]},
  {v: '2.59', d: 'Seyrek örnekli kanallar uzak görünümde de çiziliyor', items: [
    'Grafik: yoğun bir kesimden sonra seyrek ya da düzensiz örneklenen kanallarda (ör. kısa bir patlamadan sonra birkaç saniyede bir gelen değerler) uzak görünümde seyrek kısım çizilmiyor, yalnız yakınlaştırınca görünüyordu. Büyük veride kullanılan min/max inceltme, örneği olmayan piksel sütunlarında çizgiyi koparıyordu; artık yakın görünümdeki gibi komşu örnekler birleştirilir. NaN ve uzun silinmiş aralıklar çizgiyi kesmeye devam eder.',
    'Uzak görünümde grafiğin sol ve sağ kenarında, görünüm dışındaki komşu örneğe giden çizgi de çizilir (kenarda çizgi kopmaz). Aynı düzeltme Figür / xy grafiklerinde de geçerli.',
    'Zaman ekseni mutlak çerçeve numarasıyla verilen kanallarda (telemetri, kendi zamanı olan parametreler) görünüm ilk örnekten önce başladığında iz hiç çizilmeyebiliyordu; düzeltildi.'
  ]},
  {v: '2.58', d: 'Sayaç zamanı: bozuk kesimlere dayanıklı', items: [
    'Telemetri ve “Bu kanalı dosyanın zaman ekseni yap”: çerçeve sayacındaki bozulmalar yeniden ele alındı. Gerçek kayıtlarda bit hataları tek tek değil art arda gelebiliyor, bir bit uzun süre yarı yarıya düşük okunabiliyor ya da sayaç kısa süre anlamsız artıp eski diziye dönebiliyor; önceki sürümler bunları kayıp ya da sıfırlanma sayıp zamanı yüzlerce saniye (bazen 10⁸ s) kaydırıyor, kanallar parçalı görünüyordu.',
    'Yeni yöntem: her çerçeve komşularının ortancasıyla karşılaştırılır (sayacın asıl hattı), tek bit hatasına benzeyen sapmalar ve sonradan eski diziye dönülen kesimler bozuk sayılıp komşu çerçeveler arasına yerleştirilir. Hattaki çerçevelerin zamanı sayacın kendisidir: kayıplar boşluk olarak kalır, iki olay arası süre frame_counter farkı × periyot ile aynıdır (MATLAB’de plot(frame_counter*0.01, x)). Aynı kod ana uygulamada da kullanılır.'
  ]},
  {v: '2.57', d: 'Kayıt çerçeve uzunluğu denetimi', items: [
    'Telemetri: “Dikkate alınmayacak sütunlar” dosya çözümlemede açıkken kayıt atılmış sütunlarla yazılmışsa (ya da tersi) çerçeveler kayıyor, tüm değerler, sayaç ve zaman anlamsız çıkıyordu. Çözümden önce kayıttaki header aralığı ölçülür; ayar kayda uymuyorsa uyan çerçeve uzunluğu kullanılır ve günlükte uyarı verilir (dosya çözümleme, çerçeve aralığı seçimi ve dosyadan oynatma dizini).',
    'Telemetri: sayaçta doğrulanamayan dev sıçramalar (bozuk çerçeve) yine 1 çerçeve sayılır; zaman ekseni bozuk çerçeveler yüzünden binlerce saniyeye uzamaz. Sonraki çerçevelerle doğrulanan uzun kesintiler kayıp sayılmaya devam eder.'
  ]},
  {v: '2.56', d: 'Çözüm telemetryParser ile aynı, sayaç zamanı sık kayıpta doğru', items: [
    'Çerçeve çözümü telemetryParser 4.8 ile karşılaştırıldı: header sonda, header öncesi atılan byte’lar, atılan sütunlar, transpoz, çerçeve tipi belirteci ve 32 bit sayaçlı sentetik kayıtta tüm .mat değişkenleri byte byte aynı (Node ve tarayıcı OPFS yolu).',
    'Telemetri: sık kayıplı kayıtta (çerçeveler 1–2 atlayarak gelirken) sayaç bit hatası testi tam +1 devam aradığı için karar veremiyor, uzun kesintiler sıkıştırılıyor ya da bit hataları kayıp sayılıyordu. Devam testi artık olağan adıma göre paylı; ileri sıçramalar (eski diziye dönmüyorsa) boyutu ne olursa olsun gerçek kayıp → iki olay arası süre frame_counter farkı × periyot ile aynı.',
    '“Bu kanalı dosyanın zaman ekseni yap”: sayaçtaki ileri sıçramalar (kayıp çerçeveler) artık köprülenmiyor, gerçek boşluk olarak kalıyor (MATLAB’de plot(frame_counter*0.01, x) ile aynı); yalnız geri dönen tekil bozuk değerler atlanır, geri gitmede (sıfırlanma) süreklilik korunur. Baştaki bozuk değerler de atılır.'
  ]},
  {v: '2.55', d: 'Sayaç: uzun kesintiler, mutlak zaman', items: [
    'Telemetri: sayaç 10 sn’den (en büyük boşluk) uzun atlayıp sonraki çerçevelerde yeni değerden sürüyorsa bu gerçek bir kesintidir ve artık kayıp sayılır; önceden “makul olmayan sıçrama” sayılıp 1 çerçeveye sıkıştırılıyor, uzun kesintili kayıtlarda iki olay arası süre kısa çıkıyordu. Bozuk okunan (geri dönen) değerler yine kayıp sayılmaz.',
    'Ayarlar › Çerçeve sayacı › “Zaman sayaç değerinden başlasın”: zaman MATLAB’de frame_counter × periyot ile çizmekle aynı mutlak değerleri alır (varsayılan kapalı: kayıt 0 sn’den başlar).'
  ]},
  {v: '2.54', d: 'Sayaç bit hataları, işlemci saati', items: [
    'Telemetri: çerçeve sayacı bozuk okunduğunda (tek bit hatası; ör. +4 ya da +32769 sıçrayıp geri dönme) sonraki çerçevelere bakılarak değer bozuk sayılır; zamana sahte boşluk eklenmez, kayıp sayılmaz. Önceden küçük bit hataları “kayıp çerçeve” sayılıp zaman eksenini uzatıyordu. MATView oturumu, birim / tek .mat t ve video eşlemesi düzeltilmiş zamanı kullanır (Ayarlar › Çerçeve sayacı › Sayaç bit hatası düzeltmesi, varsayılan açık).',
    'Zaman ekseni yapılan kanalda işaretsiz sayaç taşmaları (8 / 16 / 24 / 32 bit) açılır; ölçek önerisi yaygın saat frekanslarından (ör. 333,33 MHz işlemci zamanlayıcısı → 3e-9 s) seçilir.'
  ]},
  {v: '2.53', d: 'Zaman ekseni: sayaç taşması ve bozuk değerler', items: [
    'Bir kanalı zaman ekseni yaparken bozuk tekil değerler (ilk değer dahil) kayan medyanla ayıklanır; sayaç sıfırlanması / taşması ya da beklenmeyen sıçramalar bir önceki noktadan beklenen eğimle köprülenir. Önceden bozuk bir ilk değer neredeyse tüm noktaların atılmasına yol açabiliyordu.',
    'Zaman tanılama raporuna sayaç / saat vektörlerinin adım dağılımı (+1, +2, geri …), en sık adımlar, eş zamana göre sayaç hızı ve büyük sıçramalar eklendi (.mat ve telemetri kaydı).'
  ]},
  {v: '2.52', d: 'Parametreyi zaman ekseni yapmak', items: [
    'Kanala sağ tık › Bu kanalı dosyanın zaman ekseni yap: telemetrideki bir tick sayacı ya da saniye cinsinden saat alanı dosyanın zamanı olur; dosyadaki tüm kanallar bu parametrenin aynı andaki değerine göre zamanlanır (MATLAB’de o parametreyle çizmekle aynı). Ölçek önerilir (ör. 10 ms tick → 0,01), geri giden / sıçrayan saat değerleri atlanır, “ilk değer 0” seçilebilir. Geri almak için kanal ya da dosya menüsünden “Dosyanın kendi zamanına dön”.',
    'Çizim, imleçler, .mat / CSV dışa aktarma ve türetilmiş kanallar eşlenmiş zamanı kullanır; zaman tanılama raporu kullanılan zaman eksenini yazar.'
  ]},
  {v: '2.51', d: 'Zaman tanılama: saat parametresi arama', items: [
    'Telemetri zaman tanılaması kayıtta zaman taşıyan (düzenli artan) parametreleri arar: her aday için birim / s, ms, µs tahmini, sayaç zamanına ve çözülen satırlara göre eğim ve sapma; imleç noktalarında adayların o anki değeri. MATLAB’de x ekseni olarak kullanılan zamanla karşılaştırmak ve çerçeve periyodu ya da sayaç boşluklarının doğruluğunu görmek için.'
  ]},
  {v: '2.50', d: 'Zaman tanılama: sayaç ayrıntıları', items: [
    'Telemetri zaman tanılamasına sayaç tekrarları, makul olmayan sıçramalar, kayıp çerçeve boşluklarının boyut dağılımı ve en büyük boşluklar eklendi; iki imleç arasında çözülen ve kayıp sayılan çerçeve sayısı da yazılır. “Geri giden satır zamanı” yerine sayaç tekrarları ayrı gösterilir.'
  ]},
  {v: '2.49', d: 'Telemetri kaydı için zaman tanılaması', items: [
    'Zaman tanılama raporu, Çöz ve MATView’de aç ile gelen telemetri kayıtlarında da çalışır (Ayarlar › Zaman tanılama raporu ya da kayda sağ tık). Kaydın tamamı taranır: çerçeve periyodu (tanımlı mı, varsayılan mı), sayaç, kayıp çerçeveler, çerçeve tipleri; her birimin satır sayısı, ilk / son çerçevesi ve boşlukları; her parametrenin zaman kaynağı ve çerçeve tanımından beklenen hız ile karşılaştırma. Eşit aralıkla yayılan (zamanı yanlış olabilecek) parametreler ! ile işaretlenir ve nedeni yazılır.',
    'İmleç noktalarında birim satırı, çerçeve no, çerçeve sayacı ve kendi zaman değerleri. Adlar gizlidir, ölçüm değeri yoktur.'
  ]},
  {v: '2.48', d: 'Zaman tanılama: imleç noktaları', items: [
    'Zaman tanılama raporuna “İmleç noktaları” bölümü: her imlecin örnek numarası (MATLAB indeksi), MATView zamanı, bağlı zaman vektörünün dosyadaki değeri ve komşuları, MATView ile dosya zamanı arasındaki en büyük fark, aynı uzunluktaki diğer zaman / sayaç vektörlerinin o örnekteki değeri. Ölçüm değeri ve ad içermez; pencereden kapatılabilir.'
  ]},
  {v: '2.47', d: '.mat içeriği, tanılama, seçili parametre çözme', items: [
    '.mat içerik görüntüleyici: sol panelde dosyaya sağ tık › İçeriği görüntüle / düzenle. Değişkenler (yapı alanları dahil), boyut / tip, sayfalı değer tablosu; hücreye çift tıklayarak değer değiştirme, değişken silme ve yeniden adlandırma. Değişiklikler yeni bir …_duzenlenmis.mat dosyasına yazılır (asıl dosya değişmez; değişmeyen değişkenler bayt bayt kopyalanır).',
    'Zaman tanılama raporu (anonim): dosyaya sağ tık. Değişken adları gizlenir (A1, A2 …), veri değeri içermez; her kanalın zamanının nereden geldiğini ve bulunamadıysa nedenini yazar. Panoya kopyalanır ya da .txt kaydedilir.',
    'Telemetri › Çöz ve dosyalara yaz artık yalnız .mat yazar (CSV isteğe bağlı: Ayarlar › Çıktı); büyük kayıtlarda yazım çok daha hızlı.',
    'Telemetri › Parametreler: yalnız seçilen parametreler çözülür (arama, etiket / parametre seçimi). Seçilmeyenler okunmaz, MATView’e aktarılmaz ve dosyalara yazılmaz.'
  ]},
  {v: '2.46', d: '.mat açarken zaman', items: [
    '.mat açarken kanalların zamanı her durumda dosyadaki zaman vektöründen alınır: büyük birimlerin yapı yerine düz değişken (<birim>_t, <birim>_<alan>) yazıldığı dosyalar, uzunluğu zamanın tam katı olmayan alanlar (yarım son çerçeve), kayan / düzensiz örnekleme ve yinelenen zaman damgaları. Önceden bu dosyalarda kanallar varsayılan 200 Hz ile açılıp imleç farkları yanlış çıkabiliyordu.',
    'Dosyada eşleşen zaman vektörü bulunamayan kanallar varsa açılışta bildirilir (varsayılan hız, Zaman ayarlarından değiştirilebilir).'
  ]},
  {v: '2.45', d: '.mat zamanı, imleç düzenleme', items: [
    '.mat kaydet: “Seçili kanalları .mat olarak kaydet”, binary “Tüm alanlar” ve Çıktı › .mat dosyalarında farklı hızdaki kanalların zamanı açarken yanlış eşleniyordu; artık her kanal kendi zamanıyla açılır (önceden kaydedilmiş dosyalar da).',
    'İmleçler: ada çift tıklayarak (ya da ✎ / F2) yeniden adlandırma, ↑ / ↓ ile sıralama, seçili imleci 🗑 ya da Delete ile silme. Taşınan imleç adını korur.',
    'İmleçler paneli açıkken PNG kaydet, SVG, panoya kopyala ve rapora ekle görsellerine imleç tablosu (ölçümlerle birlikte) grafiğin altına eklenir; panel küçültülünce eklenmez.'
  ]},
  {v: '2.44', d: 'Otomatik gürültü temizleme', items: [
    'Temizle › Otomatik temizle: NaN/Inf, verinin gövdesinden binlerce kat kopuk dev değerler (ör. ±1e155, art arda kümeler hâlinde de) ve kalan sıçramalar tek tıkla bulunup silinir; Ctrl+Z ile geri alınır.',
    'Hassasiyet (Düşük: yalnız bozuk değerler / Orta / Yüksek), aktif iz / alt grafik / tüm izler, tüm kanal ya da görünen aralık; Önizle bulunanları önce kırmızı seçer. Temizlikten sonra y ekseni veriye oturur.',
    'Hampel: grafikte silinmiş dev değerler artık eşiği bozmaz; büyük kanallarda sıçrama araması belirgin hızlandı.'
  ]},
  {v: '2.43', d: 'Çerçeve Çözücü', items: [
    'Telemetri modülünün başlığı “Çerçeve Çözücü” oldu; dışa aktarılan ayar dosyasının adı cerceve_ayarlar_….json. Eski ayar dosyaları ve kayıtlı ayarlar aynen açılır.'
  ]},
  {v: '2.42', d: 'Örnek dosyalar ve varsayılan değerler', items: [
    'Örnek dosyalar, şablon ve varsayılan çerçeve değerleri (sütun/satır, header) yeni sentetik değerlerle yenilendi; kayıtlı ayarlarınız aynen kullanılır.',
    'README sadeleştirildi.'
  ]},
  {v: '2.41', d: 'Telemetri .mat çıktısında zaman', items: [
    'Telemetri “Çöz” ile yazılan birim başına .mat dosyalarında zaman vektörü yoktu (yalnız frame_counter); MATView ya da MATLAB’da açınca zaman varsayılan örneklemeden hesaplanıp çözümden farklı çıkıyordu. Artık her .mat’e “t” (s, kayıp çerçeveler dahil) ve kendi zamanı olan parametreler için “<ad>_t” yazılır; MATView’de açınca zaman çözümdekiyle birebir aynıdır.',
    'Çerçeve sayısına doldurulan koşullu sütunlar için uzunluğu uymayan “<ad>_t” yazılmaz (zamanları birimin t’sidir).'
  ]},
  {v: '2.40', d: 'Yüzen pencereler', items: [
    'İmleç paneli “ayrı pencere” (⧉) yapılınca kamera / canlı dinleme penceresinin arkasında açılıp kayboluyordu. Artık açık yüzen pencerenin soluna yerleşir ve önde açılır; üst üste binen yüzen pencerelerden tıklanan öne gelir.',
    'Kamera ve canlı dinleme pencereleri sağdaki simge çubuğunun üstüne binmez; açılır menüler ve iletişim kutuları yüzen pencerelerin önünde kalır.'
  ]},
  {v: '2.39', d: 'İmleç yakalama düzeltmesi', items: [
    'İmleç “Yakala” (tepe / çukur) açıkken düz ya da basamaklı çizgilerde imleç, gözle görülmeyen tek basamaklık kıpırtılara 14 piksele kadar kayıyordu. Artık yalnız en az 3 piksel belirgin tepe / çukura yakalar; değilse tıklanan yerde kalır. Eşit değerli düz tepelerde tıklanan yere en yakın örnek seçilir.',
    'Alt+tık: yakalama açıkken de imleci tam tıklanan yere koyar.'
  ]},
  {v: '2.38', d: 'Hampel düzeltmesi, giriş ekranı', items: [
    'Temizle › Hampel: basamaklı / kuantalı veride (uzun süre aynı değer) pencere MAD’ı sıfır çıktığında hiçbir nokta seçilmiyordu; artık ölçek en az veri adımından alınır. Gerçek seviye değişimlerinin kenarı seçilmez. Yeni “En az sapma” alanı: bundan küçük dalgalanmalar korunur. Varsayılanlar: yarı pencere 10, eşik 5σ.',
    'Giriş ekranındaki seçenekler 3 × 2 düzende, simetrik.'
  ]},
  {v: '2.37', d: 'Sabit izleme çizgisi', items: [
    'İzleme (X) açıkken grafiğe tıklamak o konuma izleme çizgisi sabitler (en yakın örneğe oturur); çizgi tüm alt grafiklerde değer kutularıyla kalır ve PNG / SVG / rapor çıktısında görünür. En çok 8 çizgi; çizginin üstüne yeniden tıklamak kaldırır, İzleme kapanınca hepsi kalkar. Sürükleyerek kaydırma çizgi eklemez.'
  ]},
  {v: '2.36', d: 'Sağ panel: dikey simge çubuğu', items: [
    'Sağ panelin sekmeleri sağ kenarda dikey bir simge çubuğunda durur; kullanılmadığında panel yalnız bu çubuk kadar yer kaplar ve grafik genişler.',
    'Simgeye tıklamak paneli o sekmeyle açar; açık sekmenin simgesine, panel başlığındaki » düğmesine tıklamak ya da Ctrl+Shift+B yeniden simge durumuna küçültür. Bir işlem sekme açtığında (ör. grafikten Spektrum) panel kendiliğinden açılır. Son durum hatırlanır.',
    'Ctrl+B / Ctrl+Shift+B artık grafikte kutu seçim kipine de geçmiyor.'
  ]},
  {v: '2.35', d: '.mat zaman ekseni düzeltmesi', items: [
    'Telemetri tek .mat açılırken zaman ekseni yanlış çıkıyordu (birim yapılarındaki “t” zaman alanı tanınmıyor, varsayılan örnekleme kullanılıyordu; dosyadaki çok uzun bir değişken — ör. akustik — bu varsayılanı da bozuyordu). Artık her kanal kendi zamanını alır: “<alan>_t”, yoksa yapının “t” alanı (çerçeve başına birden çok örnekli alanlar dahil), yoksa dosya düzeyindeki zaman değişkeni.',
    'Kayıp çerçeveler ve düzensiz örnekleme .mat’teki zamanla birebir korunur; zaman alanları kanal listesinde görünmez.'
  ]},
  {v: '2.34', d: 'İmleç paneli ve dışa aktarma adları', items: [
    'İmleç paneli artık grafiğin üstünü kapatmaz: grafiğin altında şerit olarak açılır (grafik alanı kısalır). ⧉ ile taşınabilir ayrı pencere yapılır (konumu hatırlanır), ⬓ ile yeniden alta alınır, ▾ ile yalnız başlığa küçülür.',
    'PNG / SVG olarak kaydederken dosya adı grafikteki parametrenin adı olur (2–3 parametrede adları birleşik, daha çoğunda ilk ikisi + kaç parametre olduğu; spektrum / spektrogramda görünüm adı eklenir). Gizlenen izler ada girmez.'
  ]},
  {v: '2.33', d: 'Kamera penceresinde sarma', items: [
    'Kamera: Zaman grafiğindeki konum çizgisi tutulup sürüklenerek video sarılır; bırakınca video bırakılan yerden oynamaya devam eder (ses oynatmadaki gibi).',
    'Kamera: grafiğe imleç konulunca video, oynarken de o ana gider ve oradan sürer (önceden yalnız duraklatılmışken).',
    'Kamera: Shift+← / Shift+→ 5 sn geri / ileri, Shift+Boşluk oynat / duraklat. Sarılırken durum satırında “konuma gidiliyor…” görünür; video özetinde anahtar kare sayısı ve sıklığı yazar.'
  ]},
  {v: '2.32', d: 'Sol panelde kamera', items: [
    'Telemetri çözümünün kamera videoları sol panelde dosyanın “Kamera” grubunda listelenir; tıklayınca taşınabilir, boyutlanabilir kamera penceresinde oynar.',
    'Video, kanal zamanıyla eşlenir (her karenin geldiği telemetri çerçevesinden): oynarken Zaman grafiğinde konum çizgisi ilerler, “Grafik izlesin” ile grafik kayar; video dururken grafiğe imleç konulursa video o ana gider; “İmlece git”.',
    'Açılan .mp4 dosyaları da sol panelde video dosyası olarak görünür ve aynı pencerede oynar (.h264 ham akışlar Telemetri › Video’da dönüştürülür).'
  ]},
  {v: '2.31', d: 'Uzun işlerde iptal; akustikte temizleme sonucunun yeniden kullanılması', items: [
    'Yarım saniyeden uzun süren her işte ilerleme penceresinde “İptal” düğmesi görünür (Esc de iptal eder): .mat kaydetme, akustik temizleme ve analizler, dosya çözme, spektrum vb. İptal edilen kaydetmenin yarım kalan dosyası silinir.',
    'Akustik: otomatik temizlemeden sonra “▶ Temizlenmiş” artık yeniden temizlemez, önceki sonucu çalar (ayar ya da aralık değişmediyse). …_temiz kanalı seçiliyken de yeniden temizlenmez.',
    'Akustik otomatik analiz ve tık temizleme arka planda (işçide) çalışır: arayüz donmaz, iptal edilebilir.'
  ]},
  {v: '2.30', d: 'Çok dosyalı sol panel ve büyük .mat açma', items: [
    'Sol panel: birden çok dosya açıkken yalnız bir dosyanın listesi açık durur ve panelin tamamını kullanır; başlığa tıklamak o dosyayı açıp diğerlerini kapatır (Ctrl+tık: birlikte açık). Aramada eşleşmesi olmayan dosyalar soluk görünür.',
    'Yeni liste düzeni “Parametreye göre”: aynı adlı parametre tüm dosyalarda tek satırda (kaç dosyada olduğu yazar), altında dosyalar. Çift tık tüm dosyalardakini aynı grafikte karşılaştırır; lejantta dosya adları görünür. Seçim hatırlanır.',
    'Büyük .mat dosyaları (1,5 GB ve üstü, ör. tek .mat çıktıları) artık açılabiliyor: dosya belleğe tek parça alınmaz, kanal verisi gerektiğinde kendi aralığından okunur.'
  ]},
  {v: '2.29', d: 'Büyük tek .mat hızlı kaydetme', items: [
    'Tek .mat (tüm kayıt) artık bellekte tek parça hazırlanmadan doğrudan hedef dosyaya yazılır; önce kaydetme penceresi açılır, sonra ilerleme yüzdesi gösterilir.',
    'MATView.exe’de kaydetmeler Windows “Farklı kaydet” penceresi ve uygulamanın kendi yazıcısıyla yapılır: büyük dosyalar geçici dosyaya yazılıp taşınmadan, doğrudan diske yazılır. Son kullanılan klasör hatırlanır.',
    'Çözülmüş sütunlar geçici depodan topluca okunur (çok sayıda parametreli kayıtlarda .mat üretimi birkaç kat hızlı); byte dizisi alanları tamamı belleğe alınmadan dönüştürülür.',
    'Geçici depo (tarayıcı alanı) dolarsa veriler artık sıfır olarak okunmaz; taşan kısım bellekte tutulur.'
  ]},
  {v: '2.28', d: 'Çerçeve görünümü ve çıktı klasörü', items: [
    'Telemetri › Çerçeve görünümü: fare tekerleğiyle yakınlaştırma, sürükleyerek kaydırma, çift tıkla sığdırma.',
    'Çerçeve görünümü ipucu her hücre için satır öncelikli ve sütun öncelikli byte ofsetini birlikte gösterir.',
    'Telemetri ayarları › Çıktı: “Klasörü aç” düğmesi. MATView.exe’de Windows Gezgini’nde açar (çözüm bittiğinde bildirimden de son çözümün klasörü açılabilir); tarayıcıda klasör içeriği penceresini gösterir.'
  ]},
  {v: '2.27', d: 'Canlı dinle (akustik sensör)', items: [
    'Aç menüsü › “Canlı dinle (akustik sensör)…”: ayrı, taşınabilir bir pencere. Telemetri canlı akışındaki (seri port, UDP ya da dosyadan oynatma) seçilen parametrenin her çerçevedeki tüm örnekleri sırayla, kesintisiz ses olarak çalınır; Akustik sekmesi değişmedi.',
    'Örnekleme hızı gelen akıştan otomatik alınır (ya da elle girilir); katsayı, seviye normalleştirme, ses düzeyi.',
    'Gürültü temizleme: bant / alçak / yüksek geçiren (yoğunluk 12–96 dB/oktav) ve Oto temizleme (DC, 20 Hz altı, yüksek frekans ve otomatik bulunan 50 / 60 Hz şebeke gürültüsüyle harmoniklerine çentik). Süzgeçler parça parça gelen veride kesintisiz çalışır.',
    'Canlı spektrum: ham ve temizlenmiş hâl üst üste, şebeke harmonikleri kesikli çizgi; durum satırında gelen örnek hızı, gecikme, atlanan örnekler.']},
  {v: '2.26', d: 'Telemetri: canlı bağlantı — seri port (COM) ve Ethernet (UDP)', items: [
    'Telemetri çekmecesinde kaynak seçimi: Dosyadan Oynat · Seri Port (COM) · Ethernet (UDP). Seçilen kaynağın adı üst çubuktaki düğmede görünür; canlı kaynakta Oynat yerine Bağlan, Durdur yerine Bağlantıyı kes.',
    'MATView.exe seri portu ve UDP portunu doğrudan açar: COM port listesi, baud, data bits, parity, stop bits, akış kontrolü; UDP portu, yerel arayüz, kaynak IP süzgeci, multicast. PowerShell köprüsü gerekmez.',
    'Tarayıcıda (matview.html): seri port Chrome / Edge’in seri port erişimiyle; UDP PowerShell köprüsüyle (Köprüyü indir).',
    'Gelen veri dosyadan oynatmayla aynı yoldan akar: Çözülen Veriler, Zaman sekmesindeki canlı grafikler, duraklatma, .bin kaydı, kayıp çerçeve sayacı; bağlantı koparsa uyarı.',
    'Aç menüsü: “Telemetri: canlı bağlantı (seri port / UDP)…”.']},
  {v: '2.25', d: 'Telemetri: çerçeve çözücü uyumu (1) — atılacak byte, her uzantıdan kayıt', items: [
    'Ayarlar > Çerçeve Formatı: “Dikkate alınmayacak byte’lar”. Her çerçevede header’ın hemen önünde ya da arkasında bulunan N byte (örn. .cnv kayıtları) çözümden önce atılır; kayıttaki çerçeve uzunluğu FL + N kabul edilir. Dosya çözme, Çöz ve MATView’de aç, dosyadan oynatma, çerçeve sayımı / aralık seçimi, kopya birleştirme ve özet bunu kullanır.',
    'Kayıt dosyasının uzantısı fark etmez: .bin dışındaki dosyalar (.cnv, .dat, .raw …) telemetri kaydı olarak eklenebilir; telemetri template’i yüklüyken MATView’in tanımadığı uzantılar doğrudan Telemetri’ye gider.',
    'Çerçeve çözücü ayar dosyalarındaki yeni alanlar içe aktarılır.']},
  {v: '2.24', d: 'Akustik oynatma: yedek ses oynatıcı', items: [
    'Oynatma başladıktan sonra Web Audio saati ilerlemiyorsa (bazı Windows / WebView2 ses aygıtı durumlarında süre 0,00\'da kalıyor ve ses gelmiyordu) ses otomatik olarak tarayıcının standart ses oynatıcısıyla (<audio>) çalınır; sarma, duraklatma, döngü ve ses düzeyi aynı çalışır. Geçiş ve nedeni Dinle günlüğüne yazılır.',
    'Ses hiç açılamazsa hata mesajı gösterilir (ses çıkış aygıtını denetleme önerisiyle).',
    'Dinle düğmelerindeki ve “Temizlenmiş …” yazılı düğmelerdeki yanlış çarpı simgeleri kaldırıldı.']},
  {v: '2.23', d: '.mat dosyalarında zaman vektöründen örnekleme', items: [
    '.mat dosyasında zaman vektörü (zaman_s, zaman, time, t …) varsa örnekleme frekansı ondan alınır. Önceden bu vektör yok sayıldığından MATView\'den kaydedilen akustik kanallar 200 Hz kabul ediliyor, oynatma ×40 yavaşlıyor ve ses duyulmuyordu.',
    'Zaman vektöründeki kayıp çerçeve boşlukları korunur: boşluktan sonraki örnekler grafikte doğru zamanda görünür.',
    'Zaman vektörü ayrı bir kanal olarak listelenmez (eksen olarak kullanılır).']},
  {v: '2.22', d: 'Akustik oynatma ve çözümleme ilerlemesi düzeltmeleri', items: [
    'Akustik oynatma: ses çıkışı düğmeye tıklandığı anda açılır. Uzun hazırlık / temizleme sonrasında açılan ses çıkışı tarayıcı ya da MATView.exe tarafından askıda bırakıldığı için ses çalmıyordu; askıda kalırsa uyarı gösterilir ve ▶ ile yeniden başlatılabilir.',
    'MATView.exe: yerel pencerede ses kullanıcı etkileşimi beklenmeden çalabilir.',
    'Telemetri: “Çöz ve MATView\'de aç” / “Çöz ve dosyalara yaz” sürerken ilerleme çubuğu, durum ve Durdur düğmesi ⋯ menüsüne gizlenmez, üst çubukta görünür kalır.']},
  {v: '2.21', d: 'Dışa aktar menüsü, tablo sıralama, değer listesi süzgeci, klasördeki .m dosyaları', items: [
    'Görünüm çubuğundaki aynı görünen Rapora ekle / PNG / SVG düğmeleri tek “Dışa aktar” düğmesinde toplandı; seçeneklerin her birinin kendi simgesi var.',
    'Tablolarda sütun başlığına tıklayınca sıralanır (artan → azalan → ilk sıra); sıralanan sütunda ▲ / ▼ işareti görünür.',
    'Telemetri “Çözülen Veriler” tablosu: başlığa tıklayarak sıralama; ▾ süzgecinde o sütundaki değerlerden seçim yapılan açılır liste (metin araması ve artan / azalan düğmeleri de var).',
    'Kod sekmesinde sekme kapatma seçenekleri ve kapatma onayındaki düğmeler simgesiz, yalnız metin olarak gösterilir.',
    'Bir .m dosyasından başka bir .m dosyası çağrılırken Klasör panelinde açık klasör ve alt klasörleri (4 düzeye kadar) taranır; ad farklı büyük/küçük harfle yazılsa da bulunur. Bulunan işlevler için “tanımsız” uyarısı verilmez.']},
  {v: '2.20', d: 'Kod: doğrusal cebir, optimizasyon, eğri uydurma, tablo, tarih/süre, CSV ve string', items: [
    'Doğrusal cebir: eig (karmaşık özdeğer ve özvektörler dahil), svd, rank, pinv, cond, lu, qr, chol, expm, null, orth, toeplitz, hankel, vander; norm artık matrislerde 1, 2 ve Inf normlarını, magic çift boyutları da destekliyor.',
    'roots artık MATLAB gibi eşlik matrisinin özdeğerleriyle hesaplanıyor (çoklu köklerde daha doğru).',
    'Polinom ve ara değer: polyder, polyint, residue, mkpp, ppval, unmkpp; spline(x,y) / pchip(x,y) parçalı polinom döndürür; interp2 (linear, nearest, spline), griddata (linear, nearest, v4), delaunay.',
    'Optimizasyon: fminbnd, fminsearch, lsqnonneg, lsqcurvefit, lsqnonlin, optimset / optimoptions.',
    'Eğri uydurma: fit (poly1–poly9, exp1, exp2, power1, power2, gauss1, sin1 ve \'a*exp(-b*x)+c\' gibi katsayılı ifadeler), [f, gof] istatistikleri, f(x) ile değerlendirme, coeffvalues.',
    'Tarih ve süre: datetime (metin, InputFormat, Format, ConvertFrom), duration, seconds/minutes/hours/days/years, year/month/day/hour/minute/second, datetime − datetime = süre, sıralama, diff, karşılaştırma, grafikte zaman ekseni.',
    'Tablo: table (değişken adları argüman adlarından), T.ad, T(satır, değişken), T{…}, yeni sütun ekleme, height/width, array2table, table2array, table2struct, struct2table, sortrows, head/tail.',
    'Dosyalar: readmatrix, readtable, csvread, dlmread, writematrix, writetable, csvwrite, dlmwrite (ayırıcı ve ondalık virgül otomatik tanınır; yazılan dosya indirilir ve aynı oturumda yeniden okunabilir).',
    'String: "çift tırnaklı" metinler string olarak tanınır (+ ile birleştirme, == ile karşılaştırma); string, strings, isstring, strlength, extractBetween, extractBefore, extractAfter.']},
  {v: '2.19', d: 'Kod: yeni MATLAB işlevleri (sinyal işleme, veri temizleme, grafik)', items: [
    'Süzgeç: lowpass, highpass, bandpass, bandstop (gecikmesiz, MATLAB gibi), sgolayfilt, smoothdata (movmean / movmedian / gaussian / lowess / loess / sgolay), sosfilt, iirnotch, fir2, kaiserord, filtic, upfirdn; butter artık \'stop\' tipini de destekliyor.',
    'Spektral: periodogram, pspectrum, bandpower, cpsd, mscohere, tfestimate, snr, thd, sinad, goertzel, dct, idct, xcov.',
    'Dönüşüm: tf2sos, sos2tf, zp2sos, tf2zp, zp2tf, impz, grpdelay, freqs.',
    'Pencere ve sinyal üretimi: kaiser, tukeywin, gausswin, flattopwin, rectwin, bartlett, triang, chirp, sawtooth, square, rectpuls, tripuls, pulstran, buffer.',
    'Veri temizleme ve istatistik: isoutlier, rmoutliers, filloutliers, fillmissing, normalize, rescale, zscore, bounds, islocalmax, islocalmin, findchangepts, discretize, peak2peak, peak2rms, gradient, findgroups, splitapply, groupsummary.',
    'Grafik: stairs, area (altı dolu) ve errorbar (hata çubukları).',
    'Tüm yeni işlevler "İşlevler" listesinde; sonuçlar MATLAB ile aynı formüller kullanılarak sentetik verilerle doğrulandı.']},
  {v: '2.18', d: 'Kod düzenleyicide yazarken hata denetimi', items: [
    'Kod yazarken (durunca ~300 ms) denetlenir: sözdizimi hataları (kapanmayan parantez / tırnak, beklenmeyen simge, eksik end — kapanmayan bloğun satırı gösterilir) kırmızı dalgalı çizgi ve satır işaretiyle.',
    'Uyarılar (sarı): tanımsız değişken / işlev (çalışma alanı, açık sekmelerdeki işlevler ve yerleşik işlevler dikkate alınır), yerleşik işlevi gölgeleyen değişken, işlevde kullanılmayan değişken; bilgi: işlevde ";" olmadığı için ekrana yazdırma.',
    'Editör altında Sorunlar listesi (tıklayınca satıra gider), satır numarasında işaret ve ipucu, konum satırında imlecin bulunduğu satırın iletisi; bulunulan satır vurgusu. Çalışma sırasındaki hata da aynı biçimde işaretlenir.']},
  {v: '2.17', d: 'Listelerde başlığa göre süzme', items: [
    'Tüm tablolarda (çalışma alanı değişkenleri, kalite / test / öznitelik / rainflow sonuçları, tablo verisi sütunları, telemetri ayar tabloları …) sütun başlığındaki ▾: metin araması, sayı aralığı, değer listesi (onay kutuları), artan / azalan sıralama, temizle. Etkin süzgeç başlıkta işaretli; tablo yeniden çizilince korunur.',
    'Telemetri › Çözülen Veriler: template sütunlarının başlığında ▾ ile o sütunda içeren metne göre süzme (birim, etiket, değişken, tip, formül …).',
    'Akustik › konuşma / olay listesi türe göre süzülür.']},
  {v: '2.16', d: 'Akustik ve kanallar', items: [
    'Akustik › Parazit temizleme: "Temizle ve grafiğe ekle" — karttaki ayarlarla temizleyip temiz kanalı ekler ve çizer.',
    'Lejant / iz renkleri: birbirinden kolay ayırt edilen 12 renk; aynı alt grafikte renk tekrarlanmaz, renkler bitince kesikli / noktalı çizgi kullanılır (lejantta da görünür). Elle seçilen renk korunur.',
    'Türetilmiş kanallar: sağ tık › "Türetilmiş kanalı sil" (birden çok seçim, grafikteki izleriyle; Geri al) ve "Formülü düzenle / güncelle" (kanal ve grafikteki izleri yeniden hesaplanır). Türetilmiş grup menüsünde tümünü silme.',
    'Formül: "Kanal ekle" artık kanalı [birim/parametre] biçiminde ekler (/ boşluk . - içeren telemetri adları hata vermez), seçilen kanal aynı adlı başka kanallarla karışmaz; listede grafikteki ve açık dosyalardaki kanallar dosya adıyla görünür.']},
  {v: '2.15', d: 'Arayüz kararlılığı', items: [
    'Sayfa yakınlaştırması (Ctrl+tekerlek, Ctrl + / − / 0, sıkıştırma) kapatıldı; grafiklerin kendi yakınlaştırması aynen çalışır.',
    'Araç satırları (Zaman/Spektrum sekmeleri, grafik araçları, Kod, Telemetri üst çubuğu, Çözülen Veriler başlığı) tek satırda kalır, seçenekler iki yana yaslıdır; yer daralınca önce yazılar gizlenir, sonra sığmayanlar "⋯" menüsüne geçer — alt satıra kayma ve yer oynaması yok.',
    'Uzunluğu değişen yazılar (çerçeve, durum, dosya adı, istatistik satırı, kod konum satırı, kamera bilgisi) sabit genişlikte; sığmazsa kayan yazı olarak gösterilir, çevresindeki seçenekler kımıldamaz.',
    'Akustik: oynatma çubuğu tıklanınca / imleç gezerken grafik boyutunun değişmesi ve titreme giderildi (yuvarlama artığı kaydırma çubuğu açtırmıyor, yazı değişimleri yerleşimi yeniden hesaplatmıyor).',
    'Akustik: grafikteki oynatma çizgisi tutulup sürüklenerek konuma gidilir (sürüklerken ses duraklar, bırakınca sürer).']},
  {v: '2.14', d: 'Telemetri: zaman ekseni düzeltmeleri, yerel çıktı klasörü', items: [
    'Çöz ve MATView\'de aç: tek bir çerçevede bozulan çerçeve sayacı artık zaman eksenini binlerce çerçeve kaydırmıyor (önce 65 bin çerçevelik sahte boşluk oluşabiliyordu). Makul olmayan sıçramada (varsayılan > 10 s) zaman 1 çerçeve ilerler, kayıp sayılmaz; sonraki çerçeve beklenenle sürerse boşluk oluşmaz, yeni değerden sürerse sayaç sıfırlaması kabul edilir.',
    'Çöz ve MATView\'de aç: bir birimin yalnız bazı çerçeve tiplerinde bulunan parametreleri artık diğer çerçevelerde 0 ile doldurulmuyor (veri kesintili görünüyordu); kendi zaman ekseniyle yalnız gerçek örnekler gelir. Çerçeve tipleri arasında farklı bağlamda tanımlı parametreler de doğru zamanı alır. Dosyaya yazılan CSV / .mat değişmez.',
    'Çöz ve dosyalara yaz (yerel uygulama): çıktı klasörü Windows klasör seçicisiyle seçilir ve dosyalar yerel yazıcıyla yazılır — tarayıcının "bu klasör sistem dosyası içeriyor" engeli (sürücü kökü, kullanıcı klasörü vb.) artık çıkmaz; seçim hatırlanır.']},
  {v: '2.13', d: 'Konuşma ve olay odaklı akustik iyileştirme, kamera sarma ve video kurtarma', items: [
    'Akustik gürültü azaltma: OM-LSA + MCRA — gürültü kayıt boyunca izlenir (değişen gürültüde de aynı bastırma), her zaman-frekans hücresi için konuşma olasılığı; sessiz bölüm varsa alt sınır olarak kullanılır. Wiener (sabit profil) seçenek olarak kalır.',
    'Olay koruma (varsayılan açık): darbe, kopma (ör. cıvata), çarpma gibi geniş bantlı ani olaylarda kazanç anlık açılır ve gürültü tahmini dondurulur; tık temizleme sönümü olan olaylara dokunmaz.',
    'Çıtırtı bastırma: sık, kısa geniş bant patlamalar (iletim / elektronik çıtırtısı) yalnız arka planda ve 300 Hz üstünde arka plan seviyesine indirilir; perdeli konuşma, uzun ya da güçlü olaylar korunur. Otomatik temizleme saniyede ≥ 5 patlamada açar.',
    'Konuşma ve olaylar kartı: konuşma bulucu (bant SNR, spektral düzlük, hece dalgalanması) ve darbe olay bulucu; bölümler grafikte yeşil / kırmızı işaretlenir, listeden gidilir, oynatma çubuğunda ⇤ ⇥ ile atlanır.',
    'Ön ayarlar (Temiz dinleme / Konuşma odaklı), konuşma bandı (100–5000 Hz), ünsüz vurgusu (3 kHz), dinlemeye özel seviye dengeleme, perdeyi koruyarak yavaşlatma (WSOLA) ve bölüm dışını kısma.',
    'Kamera penceresi: kayıttan oynatmada geri / ileri sarma (1–30 s), oynat / duraklat ve konum çubuğu.',
    'Video: kayıp paketli (bozuk) kareler çözücüye verilmez; kayıptan sonra bir sonraki IDR ya da I kareden devam edilir (yoksa ~3 s sonra kareler yine verilir), çözücü hata verirse ya da takılırsa kendiliğinden yeniden kurulur. MP4 kaydı bozuk karede kesilmez: bozuk kare ve sonraki bozuk görüntü atlanır, kayıt sonuna kadar sürer, süre korunur.']},
  {v: '2.12', d: 'Kaba kuantalı akustik kanallar', items: [
    'Akustik otomatik temizleme: az sayıda ayrık seviyeden oluşan (ADC çözünürlüğü sınırındaki) kanallar tanınır ve uyarılır; kuantalama adımı "Kuantalama adımı" alanına yazılır, gürültü tabanı en az adım²/12 alınır (dijital sessiz bölümden sıfır gürültü profili çıkmaz), 1 adımlık geçişler tık ya da kırpılma sayılmaz, yavaş kayma yüksek geçirenle alınır.',
    'Silinen / NaN örnekler ortalama yerine komşular arasında doğrusal doldurulur (eğilimli kayıtlarda basamak ve tık oluşmaz).',
    'Akustik oynatma çubuğu: süre etiketi ve düğmeler sabit genişlikte; süre akarken çubuk titremez.']},
  {v: '2.11', d: 'Akustik temizlemede tonal parazit ve dip gürültü, grafikte oynatma çubuğu', items: [
    'Akustik otomatik temizleme: yalnız 50/60 Hz değil, arka planda sürekli duran herhangi bir tonal parazit (ör. 22 Hz ve harmonikleri) ince çözünürlüklü spektrumla bulunur ve harmonikleriyle birlikte notch ile çıkarılır; şebeke harmoniklerinin yanlış eşleşmesi giderildi.',
    'Akustik: sessiz bölüm kısa olaylı kayıtlarda da doğru ölçülür (dinamik fark en yüksek pencerelere göre), gürültü profili tek pencere yerine en uzun sessiz bölümden alınır, azaltma 25 dB\'e kadar; spektral azaltma karar yönlendirmeli Wiener kazancıyla çalışır — arka planda kalan dip gürültü ve müzikal kalıntı belirgin biçimde azalır.',
    'Akustik: oynatma sırasında çalan kanalın alt grafiğinin hemen altında geri/ileri sarma, duraklatma, konum çubuğu ve durdur düğmeli şerit.',
    'Telemetri: Çözülen Veriler başlığındaki seçenekler panelin sağ kenarına sabitlendi (sığmazsa alt satıra geçer, taşmaz); tablo panelden darsa işlem düğmeleri yine sağ kenarda kalır.']},
  {v: '2.10', d: 'Akustik oynatmada sarma ve kalibre WAV', items: [
    'Akustik: oynatma sırasında ⏪/⏩ ile seçilebilir adımla (1/5/10/30 s) geri/ileri sarma, ❚❚/▶ duraklat-devam, konum çubuğu ve "geçen / toplam s" göstergesi; Shift+← / Shift+→ / Shift+Boşluk kısayolları. Duraklatılmışken sarınca konum değişir, ses kapalı kalır.',
    'Akustik: "WAV kaydet (kalibre, 32-bit float)" — örnekler ölçeklenmeden (ör. Pa) yazılır; dosya yeniden açıldığında mutlak seviye ve dB SPL korunur.']},
  {v: '2.9', d: 'Telemetri tek panel, canlı grafik Zaman sekmesinde, ızgara düzeni', items: [
    'Telemetri: dosya çözümleme ve canlı oynatma tek panelde; üst çubukta oynatma + Çöz ve MATView\'de aç / Çöz ve dosyalara yaz. Oynatma paneli Oynat ile katlanır, canlı durum aç/kapa kutusu, işlem kaydı ayrı pencerede.',
    'Telemetri: "Çözülen Veriler" tablosu — kompakt başlık, sağda sabit işlem düğmeleri, kalıcı sütun görünümü; grafik düğmesi MATView Zaman sekmesinde canlı kanal açar; kamera açılır penceresi (ekran alıntısı, MP4).',
    'Grafik: Düzen ▾ (1–4 sütun ızgara, tüm alt grafiklere genişlik/yükseklik, eşzamanlı köşe boyutlandırma), Lejant ▾ (göster, katla, boyut, konum), 5+ alt grafikte kaydırma.']},
  {v: '2.8', d: 'Yerel Windows penceresi, çift Y, çoklu imleç, sanal ağaç, yeni süzgeçler, kod düzenleyici, oturum v2', items: [
    'Windows: MATView.exe kendi uygulama penceresinde (WebView2, kurulumsuz) ve ilk açılışta ekranı kaplayarak açılır; F11 tam ekran.',
    'Performans: SRS, spektrogram, FRF, filtfilt, Hampel ve spektral gürültü azaltma arka plan işçisinde; DSP / MATLAB kaynakları tek kez gömülü; olay güdümlü arayüz yenileme.',
    'Grafik: çift Y ekseni (farklı birimler), çoklu imleç + tepe/çukur yakalama + ölçüm paneli (Δ, eğim, alan, RMS, harmonik oranı), senkron dikey izleme (X), görünüm geçmişi (Alt+← / Alt+→); spektrogram imleci, kesit grafikleri, log frekans, inferno/magma/jet.',
    'Arayüz: sanal kaydırmalı kanal ağacı (10 000+ kanal), düzenli ifade / birim / fs / ★ arama, yeniden boyutlanan ve gizlenebilen paneller (Ctrl+B, Ctrl+Shift+B).',
    'DSP: Chebyshev I, Bessel, FIR (pencereli sinc) + canlı Bode; rainflow çevrim sayımı ve hasar özeti; kayan basıklık / tepe faktörü; tam Δf (keyfi pencere uzunluğu).',
    'Kod: Bul/Değiştir (Ctrl+F/H), Satıra git (Ctrl+G), ayraç eşleme, otomatik tamamlama (işlev, değişken, kanal adı); varsayılan parametreler, spline/pchip, trapz matris, polyfit [p,S,mu].',
    'Oturum v2: türetilmiş kanallar (formülüyle), test fazları, profiller, roller, rapor öğeleri. Rapor: sürükle-bırak, açıklamalar, yan yana şekiller. MAT v7.3 hücre/yapı/char/seyrek, MAT v5 seyrek, MDF 3.x; XLSX/DOCX deflate sıkıştırmalı.']},
  {v: '2.7', d: 'Telemetri: çerçeve tipleri, canlı oynatma, kamera, tek .mat', items: [
    'Yeni: Telemetri görünümü — Çerçeve Çözücü MATView içinde. Çerçeve tipleri ve template\'ler (belirteç index\'i ile seçim), sütun öncelikli düzen, header, sayaç, dikkate alınmayacak sütunlar, undersample paketler, multiplex formüller, tekrar index\'leri; ayar JSON\'u içe/dışa aktarma. Seri port / UDP canlı telemetri yoktur.',
    'Yeni: “Çöz ve MATView\'de aç” — tüm parametreler kanal olur; zaman ekseni sayaçtan (kayıp çerçeveler boşluk), oversample ve koşullu / undersample örnekler doğru zamanda. Veri kanal seçildikçe okunur.',
    'Yeni: tüm binary tek .mat dosyası (etiket başına MATLAB yapısı, t / frame_counter / ad_t alanları).',
    'Yeni: dosyadan canlı oynatma (tablo, template çalışma kopyası, grafikler, çerçeveye git, kayıt) ve kamera videosu (RTP / H.264 → MP4 oynatıcı; canlı oynatmada anlık kamera penceresi).',
    'Yeni: Windows simgesi (exe ve uygulama penceresi).']},
  {v: '2.6', d: 'MATLAB arayüzleri (GUIDE) çalışır, komut penceresi', items: [
    'Yeni: GUIDE arayüzleri açılır ve kullanılır — .m ile aynı adlı .fig birlikte açılıp .m sekmesinde F5 (ya da .fig önizlemesindeki “Arayüzü çalıştır”) ile arayüz “Arayüz” görünümünde açılır. Düğme, açılır menü, liste, metin kutusu, onay kutusu, kaydırıcı, panel, tablo ve eksenler çalışır; Tag_Callback işlevleri, guidata, get/set, handles.x.String gibi nokta erişimi, findobj, gcbo desteklenir. “Geniş görünüm” yan panelleri gizler.',
    'Yeni: uigetfile, uiputfile, questdlg, inputdlg, listdlg, msgbox/errordlg/warndlg, waitbar; fopen/fread/fwrite/fseek/ftell/feof/fgetl/fclose, fullfile, fileparts, dir, exist; eval, evalin, assignin; containers.Map; typecast. MATView.exe ile açıldığında dosya seçme ve soru pencereleri kod içinden açılır; matview.html doğrudan tarayıcıda açılırsa dosyalar arayüz çubuğundaki “Dosya ekle” ile önceden eklenir.',
    'Yeni: işlev dosyaları F5 ile argümansız çağrılır (MATLAB gibi); [varargout{1:nargout}] = ... çoklu atama.',
    'Düzeltme: komut penceresinin herhangi bir yerine tıklayınca imleç komut satırına gelir; komut satırı çıktının hemen altında durur.']},
  {v: '2.5', d: 'Kod sekmesi: gerçek MATLAB ortamı gibi editör', items: [
    'Düzeltme: veri dosyası açık değilken Kod sekmesine geçildiğinde karşılama ekranı editörü örtüyordu.',
    'Yeni: çok sekmeli editör — sözdizimi renklendirme, satır numarası, %% bölümleri, otomatik girinti, Ctrl+R/Ctrl+T yorum, Ctrl+S kaydet; sekmeler tarayıcıda saklanır. F5 betik, Ctrl+Enter bölüm, F9 seçim çalıştırır. Alt kısımda komut penceresi (>>, ↑/↓ geçmiş) ve çalışma alanı.',
    'Yeni: birden çok .m dosyası birlikte açılır (Aç ▸ MATLAB kodu, sürükle-bırak). Açık işlev dosyaları (funcint16.m gibi) ve betikler otomatik kullanılır; hata başka dosyadaysa o sekme açılıp satır işaretlenir. Türkçe Windows (1254) kodlamalı .m dosyaları doğru okunur.',
    'Yeni: .mat yükle — değişkenler (uint8 dahil tüm sayısal sınıflar, 3 ve daha fazla boyut, karakter, hücre, yapı) çalışma alanına alınır; load(\'dosya.mat\') de çalışır. save(\'ad.mat\', ...) MATLAB\'ın açabileceği .mat dosyası indirir; whos çıktısı yapı dizisi olarak kullanılabilir.',
    'Yeni: N boyutlu diziler — reshape(x,[a 1 b]), squeeze, permute, x(i,:,:) okuma/yazma, size/length/ndims/numel.',
    'Yeni: .fig (GUIDE arayüzü) önizlemesi — düğme/menü/eksen yerleşimi ve her düğmenin geri çağırma işlevi adı gösterilir; arayüzün kendisi çalıştırılamaz.']},
  {v: '2.4', d: 'Kod sekmesi (MATLAB alt kümesi), figür/subplot, hızlı yakınlaştırma', items: [
    'Yeni: Kod görünümü — MATLAB alt kümesini çalıştırır (matris/karmaşık sayı, hücre, yapı, işlev tutamacı, if/for/while/switch/try, yerel işlevler). MATLAB kurulumu gerekmez; kod arka plan işçisinde çalışır, Durdur düğmesi vardır. Betikler .m olarak açılıp kaydedilir (sürükle-bırak da olur), tarayıcıda kitaplığa kaydedilir, örnek betikler hazırdır.',
    'Yeni: kanal köprüsü — ch(ad) kanalı sütun vektörü olarak alır, chfs(ad) örnekleme frekansı, cht(ad) zaman, chlist kanal listesi; addch(ad, y, fs) sonucu Türetilmiş kanallar altına ekler. load(\'dosya.mat\') açık .mat dosyalarından değişken okur.',
    'Yeni: DSP — fft/ifft, filter, filtfilt, butter (alçak/yüksek/bant), pwelch, interp1, polyfit/polyval, detrend, xcorr, conv, hampel, medfilt1, mov* işlevleri, findpeaks, hilbert, trapz, cumtrapz ve ~300 temel işlev. butter/filter/fft/pwelch/polyfit sonuçları scipy/numpy ile 1e-9 düzeyinde karşılaştırılarak doğrulandı (filtfilt MATLAB gibi 3*(n-1) kenar uzatması kullanır).',
    'Yeni: Figür görünümü — figure, subplot, plot, hold, xlabel/ylabel/title, legend, grid, xlim/ylim, semilogx/semilogy/loglog, bar, hist, stem, scatter. Her alt grafik yakınlaştırılıp gezilebilir; PNG kaydedilir.',
    'Hız: büyük veride yakınlaştırma/kaydırma sırasındaki takılmalar giderildi — iki düzeyli min/max piramidi, istatistik ve Grms hesaplarının parça parça (eşzamansız) yapılması, daha hızlı Hampel.',
    'Desteklenmeyenler (açık hata verir): toolbox işlevleri (spectrogram, designfilt, wavelet…), sınıflar/containers.Map, Simulink, arayüz işlevleri.']},
  {v: '2.3', d: 'Hampel, grafik değiştir, txt', items: [
    'Düzeltme: Hampel ile bulunan noktalar silinince çizgi kesik görünüyordu; silinen kısa boşluklar (20 örneğe kadar) artık çizgiyle köprülenir, NaN ve uzun silinmiş aralıklar çizgiyi keser. Hampel penceresi silinmiş/NaN örnekleri medyana katmaz.',
    'Yeni: kanal satırında ve sağ tık menüsünde Mevcut grafiği kaldırıp bunu çiz düğmesi (grup satırında tüm kanallar tek grafikte).',
    'Telemetre kanalları artık türüne göre tanınır: önek olsa da as (akustik), ts (titreşim), ss/hs (sıcaklık), bs/pbs (basınç), gs (gerinim) kısaltmaları.',
    'Metin (.txt) içe aktarma: boşluk, sekme, noktalı virgül ayraçları, # % // açıklama satırları, veri bloğundan önceki giriş satırları, ondalık virgül, UTF-16.',
  ]},
  {v: '2.2', d: 'Telemetre çerçeve düzeni', items: [
    'Düzeltme: akış alt sistemlerinin başlıkları bulunamıyordu — kayıt sütun öncelikli dizilmiş ve çerçeve başı satır sayacına denk geliyordu. Çerçeve düzeni bölümü eklendi: sütun x satır, sütun öncelikli (transpoze), kayma veya header (sync) ile çerçeve yakalama, sıkı sync, kayıttan sütun atma.',
    'Düzeni otomatik bul: Excel deki akış başlıklarından transpoze ve kaymayı oylama ile bulur, hangi akışta kaç paket çıktığını gösterir.',
    'Index artık varsayılan olarak 0 tabanlı (referans çözücü gibi); 1 tabanlı seçenek duruyor.',
  ]},
  {v: '2.1', d: 'Telemetre çerçevesi', items: [
    'Yeni: alt sistem başına bir sayfalı Excel çerçeve tanımı (Birim, Index, Değişken, Tip, Eleman/Örnek Sayısı, Formül, Endian, Undersample Header). Çerçeve kalıcı işaretlenebilir; 12.800 baytlık karelerden oluşan binary çözülür ve ana ağaçta alt sistem → değişken olarak listelenir.',
    'Referans çözücüyle uyumlu anlamlar: B2 blok örnekleme, bit akışı tipleri (uint12…), byte.bit index, tekrar indeksi ayrı değişken, kareler boyunca birleşen stream paketleri; Index tabanı ve B düzeni ayarlanabilir.',
    'Tanımlı olmayan baytlar, çakışmalar, okunamayan satırlar ve bulunamayan akış başlıkları rapor olarak gösterilir.',
  ]},
  {v: '2.0', d: 'Kapsamlı güncelleme', items: [
    'Güvenilirlik: Welch (periyodik pencere, scipy/MATLAB ile 1e-15 uyumlu), etkin ortalama sayısı, serbestlik derecesi ve güven aralığı; Kalite sekmesi (kırpılma, sıçrama, kopma, sabit kanal, DC kayması).',
    'Test mühendisliği: şartname uygunluk (MIL-STD-810 / ISO / özel tolerans şablonları), faz/seviye tespiti, kontrol kanalı rolleri, transmisibilite/FRF, akustik bant tablosu (OASPL), şok analizi (SRS, süre, ΔV, şekil), termal analiz.',
    'Araçlar: yeniden örnekleme / ortak ızgara, kanallar arası korelasyon ve gecikme, olay/anomali listesi, tonal bileşen, notlar.',
    'İzlenebilirlik: işlem günlüğü (rapor "Yöntem" metni, MAT çıktısına eklenir), silme geçmişi, ham veri görünümü.',
    'İş akışı: analiz şablonları, toplu (çoklu dosya) özet, arka plan işçisi, hata günlüğü ve kılavuz.',
    'Yeni biçimler: TDMS (DAQmx ham veri + NI ölçekleme dahil), MAT struct/cell (v5 ve v7.3 iç içe), ikili UNV 58b, MDF4 (.mf4/.mdf). Gerçek dosyayla sınanmadı — sorun olursa Sorun bildir sekmesinden tanı paketi kaydedin.']},
  {v: '1.x', d: 'Önceki sürümler', items: ['MAT / HDF5 / UNV (58) / ikili telemetri (Excel çerçeve tanımı) / CSV-Excel / WAV okuma; zaman, spektrum, spektrogram, oktav, SRS, filtre, Hampel, temizleme; profil karşılaştırma; rapor ve PNG/SVG çıktısı.']}];

/* ---------- D4: kılavuz / sürüm / sorun bildir ---------- */
function diagBundle(withNames) {
  const files = allFiles().map(f => ({ext: (f.name.match(/\.[^.]+$/) || [''])[0].toLowerCase(), name: withNames ? f.name : undefined, channels: f.channels.length, maxN: Math.max(0, ...f.channels.map(c => c.n || 0))}));
  return {app: 'MATView', ver: APP_VER, time: new Date().toISOString(), ua: navigator.userAgent, worker: DSPW.active ? 'etkin' : (DSPW.dead ? 'yok (ana iş parçacığı)' : 'başlamadı'), files, errors: S.errLog, methodLog: (S.methodLog || []).slice(-100), note: 'Bu pakette ölçüm verisi yoktur.'};
}
function helpDialog(start) {
  const pages = {};
  const sec = (t, ...c) => [h('h4', {style: 'margin:12px 0 4px'}, t), ...c];
  pages['Genel'] = helpBody();
  pages['İş akışı'] = h('div', {style: 'line-height:1.65'}, ...sec('1 · Aç ve doğrula', h('div', null, 'Dosyaları açın (sürükle-bırak). Kalite sekmesi kırpılma, sıçrama, kopma ve sabit kanalları otomatik tarar; bulguları inceleyin, gerekirse Temizle sekmesiyle düzeltin (silme geçmişi tutulur).')),
    ...sec('2 · Seviye ve fazlar', h('div', null, 'UNV/Profil sekmesinde şartname profilini girin; Test sekmesinde “Seviye algıla” ile fazlar çıkar. Uygunluk kartı her faz için ASD, Grms, tolerans dışı bant payı ve serbestlik derecesini hesaplar.')),
    ...sec('3 · Kontrol ve cevap', h('div', null, 'Kanal adları testten teste değişir: soldan seçip “Seçili → Kontrol / Cevap” ile rol atayın. Kontrol ortalaması/zarfı, transmisibilite ve koherans rollere göre hesaplanır.')),
    ...sec('4 · Şablon ve toplu çalışma', h('div', null, 'Ayarlarınızı Araçlar ▸ Analiz şablonları ile kaydedin (profil, tolerans, parametreler, rol kalıpları). Toplu özet kartı aynı analizi tüm açık dosyalara uygular ve tek tabloda toplar.')),
    ...sec('5 · Raporla', h('div', null, 'Sonuçlar “Rapora ekle” ile rapora girer; Çıktı sekmesindeki Yöntem metni uygulanan işlemleri (parametreleriyle) otomatik yazar.')));
  pages['Kısayollar'] = h('table', {class: 'kv'}, ...[['Delete', 'Seçili noktaları sil'], ['Ctrl+Z / Ctrl+Y', 'Geri al / yinele'], ['P · Z · C · B · L', 'Gez · Yakınlaştır · İmleç · Kutu · Kement'], ['+ / −', 'Yakınlaş / uzaklaş'], ['Home', 'Tümünü sığdır'], ['Esc', 'Seçimi kaldır / menüyü kapat'], ['Ctrl+S', 'Oturumu kaydet'], ['Ctrl+O', 'Dosya aç'], ['Ctrl+E', 'Görünümü PNG kaydet'], ['Ctrl+Shift+R', 'Görünümü rapora ekle'], ['N', 'İmleç konumuna not ekle'], ['F1  ·  ?', 'Bu pencere']].map(r => h('tr', null, h('td', null, h('kbd', null, r[0])), h('td', null, r[1]))));
  pages['Sürüm'] = h('div', {style: 'line-height:1.6'}, h('div', null, h('b', null, 'MATView ' + APP_VER), ' — çevrimdışı, kurulum gerektirmeyen test verisi görüntüleyici/işleyici.'), h('div', {class: 'note'}, 'Arka plan işçisi: ' + (DSPW.active ? 'etkin' : (DSPW.dead ? 'kullanılamıyor (ana iş parçacığı)' : 'ilk hesaplamada başlar'))),
    ...CHANGELOG.flatMap(c => [h('h4', {style: 'margin:10px 0 3px'}, `${c.v} — ${c.d}`), h('ul', {style: 'margin:0 0 0 18px'}, ...c.items.map(t => h('li', null, t)))]));
  const nm = h('input', {type: 'checkbox', id: 'dgNames'}), er = () => S.errLog.length ? S.errLog.slice().reverse().map(e => `[${new Date(e.t).toLocaleTimeString('tr-TR')}] ${e.kind}: ${e.msg}`).join('\n') : 'Kayıtlı hata yok.';
  pages['Sorun bildir'] = h('div', {style: 'line-height:1.6'}, h('div', {class: 'note'}, 'Tanı paketi sürüm, tarayıcı, işlem günlüğü ve hata kayıtlarını içerir; ölçüm verisi içermez. Dosya adlarını eklemek isteğe bağlıdır.'),
    h('label', {class: 'chk'}, nm, ' Dosya adlarını da ekle'), h('div', {class: 'btns'}, btn('Tanı paketini kaydet', async () => { await saveBlob(new Blob([JSON.stringify(diagBundle(nm.checked), null, 1)], {type: 'application/json'}), 'matview_tani.json'); }, 'primary'), btn('Hata kaydını temizle', () => { S.errLog.length = 0; logErr('bilgi', 'günlük temizlendi'); S.errLog.length = 0; try { sessionStorage.removeItem('mv.errlog'); } catch (_) {} pre.textContent = er(); })),
    h('h4', {style: 'margin:10px 0 3px'}, 'Hata kaydı'));
  const pre = h('pre', {style: 'max-height:28vh;overflow:auto;font-size:11px;white-space:pre-wrap;background:#f6f7f9;padding:6px;border:1px solid #d5d9de'}, er()); pages['Sorun bildir'].append(pre);
  const wrap = h('div'), tabs = h('div', {class: 'btns', style: 'margin:0 0 8px'}), body = h('div', {style: 'max-height:62vh;overflow:auto'});
  const show = k => { body.replaceChildren(pages[k]); for (const b of tabs.children) b.classList.toggle('primary', b.textContent === k); };
  for (const k of Object.keys(pages)) tabs.append(btn(k, () => show(k))); wrap.append(tabs, body); show(start && pages[start] ? start : 'Genel'); modal('Yardım ve hakkında', wrap, [{t: 'Kapat', primary: true}]);
}

/* ---------- C3: analiz şablonları ---------- */
const TPLKEY = 'mv.tpl', TPL_SKIP = /^(tpl|batTpl|fileIn|binIn)/;
const tplLoad = () => { try { return JSON.parse(localStorage.getItem(TPLKEY) || '[]'); } catch (_) { return []; } };
const tplStore = l => { try { localStorage.setItem(TPLKEY, JSON.stringify(l)); } catch (_) { toast('Şablonlar kaydedilemedi (depolama kapalı)'); } };
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function tplSnapshot(name) {
  const ui = {}, profNames = new Set();
  document.querySelectorAll('#rbody input[id], #rbody select[id], #rbody textarea[id]').forEach(e => {
    if (e.type === 'file' || e.type === 'button' || TPL_SKIP.test(e.id)) return;
    if (e.type === 'checkbox') ui[e.id] = {c: e.checked};
    else if (e.tagName === 'SELECT') { const p = S.profiles.find(x => x.id === e.value); if (p) { ui[e.id] = {prof: p.name}; profNames.add(p.name); } else ui[e.id] = {v: e.value}; }
    else ui[e.id] = {v: e.value};
  });
  const pat = k => { const el = $('#tplRole' + k); return el ? el.value.trim() : ''; };
  return {name, created: Date.now(), ver: APP_VER, ui, roles: {ctl: pat('Ctl'), resp: pat('Resp')}, profiles: S.profiles.filter(p => profNames.has(p.name)).map(p => ({name: p.name, pts: p.pts, tol: p.tol, color: p.color}))};
}
function tplApply(t) {
  let added = 0; const byName = n => S.profiles.find(p => p.name === n);
  for (const p of t.profiles || []) if (!byName(p.name)) { S.profiles.push({id: 'p' + Date.now() + (added++), name: p.name, pts: p.pts, tol: p.tol, color: p.color}); }
  if (added) { saveProfiles(); refreshUnvPanel(); if (typeof cpFillProf === 'function') cpFillProf(); }
  let miss = 0; const entries = Object.entries(t.ui || {}), sels = entries.filter(([id]) => { const e = document.getElementById(id); return e && e.tagName === 'SELECT'; }), rest = entries.filter(([id]) => !sels.some(s => s[0] === id));
  const setOne = ([id, o]) => { const e = document.getElementById(id); if (!e) { miss++; return; } if (o.prof) { const p = byName(o.prof); if (!p) { miss++; return; } if (![...e.options].some(x => x.value === p.id)) { fillProfSelects(); } e.value = p.id; }
    else if ('c' in o) e.checked = o.c; else { if (e.tagName === 'SELECT' && ![...e.options].some(x => x.value === o.v)) { miss++; return; } e.value = o.v; }
    e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); };
  fillProfSelects(); sels.forEach(setOne); rest.forEach(setOne);   // önce seçimler (tolerans şablonu alanları ezer), sonra sayılar
  const all = []; for (const f of allFiles()) for (const c of f.channels) all.push(c);
  for (const [k, pat] of Object.entries(t.roles || {})) { if (!pat) continue; let re; try { re = new RegExp(pat, 'i'); } catch (_) { toast('Rol kalıbı geçersiz: ' + pat); continue; } S.roles[k] = all.filter(c => re.test(c.name)).map(c => c.uid); }
  if (typeof roleRender === 'function') roleRender(); logOp('template', {name: t.name}); return {miss, roles: {ctl: S.roles.ctl.length, resp: S.roles.resp.length}};
}
function fillProfSelects() { if (typeof cpFillProf === 'function') cpFillProf(); for (const id of ['ctProf', 'batProf', 'lvRef']) { const s = document.getElementById(id); if (!s) continue; const v = s.value; if (id === 'lvRef') { fillLvRef(s); continue; } s.replaceChildren(h('option', {value: ''}, '(yok)'), ...S.profiles.map(p => h('option', {value: p.id}, p.name))); if ([...s.options].some(o => o.value === v)) s.value = v; } }
function tplRender() {
  const box = $('#tplBox'); if (!box) return; const list = tplLoad(); box.replaceChildren();
  if (!list.length) box.append(h('div', {class: 'note'}, 'Kayıtlı şablon yok.'));
  list.forEach((t, i) => box.append(h('div', {class: 'btns', style: 'align-items:center'}, h('b', {style: 'flex:1'}, t.name), h('span', {class: 'note'}, new Date(t.created).toLocaleDateString('tr-TR')),
    btn('Uygula', () => { const r = tplApply(t); toast(`Şablon uygulandı: ${t.name}` + (r.miss ? ` (${r.miss} alan bulunamadı)` : '') + ((t.roles && (t.roles.ctl || t.roles.resp)) ? ` · rol: kontrol ${r.roles.ctl}, cevap ${r.roles.resp}` : ''), 6000); }),
    btn('Dışa aktar', () => saveBlob(new Blob([JSON.stringify(t, null, 1)], {type: 'application/json'}), 'sablon_' + t.name.replace(/[^\w\-]+/g, '_') + '.json')),
    btn('Sil', () => { const l = tplLoad(); l.splice(i, 1); tplStore(l); tplRender(); }))));
}
function tplSave() {
  const name = ($('#tplName').value || '').trim(); if (!name) return toast('Şablon adı girin');
  const l = tplLoad(), t = tplSnapshot(name), k = l.findIndex(x => x.name === name); if (k >= 0) l[k] = t; else l.push(t); tplStore(l); tplRender(); toast('Şablon kaydedildi: ' + name);
}
function tplFillRoles() { const nm = k => [...new Set(roleChs(k).map(c => c.name))].map(reEsc).join('|'); $('#tplRoleCtl').value = nm('ctl'); $('#tplRoleResp').value = nm('resp'); }
async function tplImport(file) { try { const t = JSON.parse(await file.text()); if (!t || !t.ui || !t.name) throw new Error('şablon dosyası değil'); const l = tplLoad(), k = l.findIndex(x => x.name === t.name); if (k >= 0) l[k] = t; else l.push(t); tplStore(l); tplRender(); toast('Şablon içe aktarıldı: ' + t.name); } catch (e) { toast('Şablon okunamadı: ' + e.message); } }
function tplCard() {
  const imp = h('input', {type: 'file', accept: '.json', style: 'display:none', id: 'tplFile', onchange: e => { if (e.target.files[0]) tplImport(e.target.files[0]); e.target.value = ''; }});
  return card('Analiz şablonları', h('div', {class: 'note'}, 'Şablon; tüm sekmelerdeki mevcut ayarları (profil, tolerans, parametreler) ve kanal rol kalıplarını saklar. Başka dosyada tek tıkla uygulanır; .json olarak başka bilgisayara taşınır.'),
    fr('Şablon adı', h('input', {type: 'text', id: 'tplName', placeholder: 'örn. Rastgele titreşim — Faz 2'})),
    fr('Kontrol kanalı kalıbı (regex)', h('input', {type: 'text', id: 'tplRoleCtl', placeholder: 'örn. ctrl|kontrol|^CH1$'})), fr('Cevap kanalı kalıbı (regex)', h('input', {type: 'text', id: 'tplRoleResp', placeholder: 'örn. resp|cevap'})),
    h('div', {class: 'btns'}, btn('Kalıpları mevcut rollerden doldur', tplFillRoles), btn('Şablon olarak kaydet', tplSave, 'primary'), btn('İçe aktar…', () => imp.click()), imp), h('div', {id: 'tplBox'}));
}

/* ---------- C4: toplu (çoklu dosya) özet ---------- */
let _bat = null;
async function batchRun() {
  let re; try { re = new RegExp(sv('batPat') || '.', 'i'); } catch (e) { return toast('Kanal kalıbı geçersiz: ' + e.message); }
  const prof = S.profiles.find(p => p.id === sv('batProf')), t = prof ? tolFromUI() : null, onlyVib = ck('batVib'), lvl = num('batLvl') || 0, dfReq = num('batDf') || 2.5, files = allFiles();
  const todo = []; for (const f of files) for (const c of f.channels) if (re.test(c.name) && (!onlyVib || c.kind === 'vib') && c.n >= 512) todo.push([f, c]);
  if (!todo.length) return toast('Kalıba uyan kanal bulunamadı');
  await busy('Toplu özet hesaplanıyor…', async prog => {
    const W_ = [], rows = [], P = specAxesReset(), sa = P.addAxes({xlog: true, ylog: true, title: 'Toplu özet — PSD karşılaştırması'}); sa.xlabel = 'Frekans (Hz)'; sa.ylabel = 'PSD'; sa.xlim = [1, 1000]; sa.ylim = [1e-6, 1];
    let k = 0, tgDone = false; const fcol = new Map(); prog.n(2 * todo.length);
    for (const [f, c] of todo) {
      prog.at(2 * k++); await ensureLoaded(c); const sg = anaSeg(c, 0, c.n), seg = sg.x; if (seg.length < 512) continue;
      const nfft = Math.min(DSP.nextPow2(Math.ceil(sg.fs / dfReq)), DSP.nextPow2(seg.length)), r = await DSPW.run('welch', [seg, sg.fs, {nfft, win: 'hann', overlap: 0.5, scale: 'psd', bad: sg.bad}]), st = DSP.stats(c.data, c.del, 0, c.n); W_.push([c.name, sg, r]);
      const f1 = prof ? prof.pts[0][0] : (num('batF1') || 1), f2 = prof ? prof.pts[prof.pts.length - 1][0] : (num('batF2') || c.fs / 2.56); let sm = 0, sT = 0, nb = 0, outN = 0, maxDev = 0, fMax = 0; const fa = [], ya = [], ta = [];
      for (let i = 0; i < r.f.length; i++) { const fq = r.f[i]; if (fq < f1 || fq > f2 || !(r.y[i] > 0)) continue; sm += r.y[i] * r.df; nb++; fa.push(fq); ya.push(r.y[i]);
        if (prof) { const tg = profAt(prof.pts, fq) * Math.pow(10, lvl / 10); sT += tg * r.df; ta.push(tg); const dv = 10 * Math.log10(r.y[i] / tg), [lo, hi] = cpTolAt(t, fq); if (dv > hi || dv < -lo) outN++; if (Math.abs(dv) > Math.abs(maxDev)) { maxDev = dv; fMax = fq; } } }
      const row = {file: f.name, ch: c.name, unit: c.unit || '', dur: seg.length / sg.fs, fs: sg.fs, rms: st.std, peak: Math.max(Math.abs(st.min), Math.abs(st.max)), gm: Math.sqrt(sm), dof: r.dof, df: r.df};
      if (prof) { row.gt = Math.sqrt(sT); row.gpct = 100 * (row.gm / row.gt - 1); row.outPct = nb ? 100 * outN / nb : 0; row.maxDev = maxDev; row.fMax = fMax; row.gOk = row.gpct <= t.gHi && row.gpct >= -t.gLo; row.sOk = row.outPct <= t.pctOut; { const v = specVerdict({f1, f2, fa0: fa[0], fa1: fa[nb - 1], df: r.df, dfReq, dof: r.dof, dofReq: t.dof, pass: row.gOk && row.sOk, poor: anaPoor(sg, r)}); row.verdict = nb ? v.verdict : 'YETERSİZ VERİ'; row.why = nb ? v.why : 'bant ölçülmedi'; row.ok = row.verdict === 'GEÇTİ'; } }
      rows.push(row); if (!fcol.has(f.name)) fcol.set(f.name, SUBPAL[fcol.size % SUBPAL.length]);
      sa.traces.push({kind: 'xy', x: Float64Array.from(fa), y: Float64Array.from(ya), label: `${f.name} · ${c.name}`, color: fcol.get(f.name), width: 1.1, visible: true, raw: Float64Array.from(ya), scale: 'psd', df: r.df, srcKind: c.kind});
      if (prof && !tgDone) { tgDone = true; sa.traces.push({kind: 'xy', x: Float64Array.from(fa), y: Float64Array.from(ta), label: 'Hedef ' + prof.name, color: '#222', width: 2, visible: true, profileId: prof.id}); }
      await sleep(0);
    }
    if (!rows.length) { P.removeAxes(sa); return toast('Hesaplanacak veri yok'); }
    anaWarn(W_); _bat = {rows, prof, t, lvl, when: Date.now()}; logOp('batch', {files: new Set(rows.map(r => r.file)).size, n: rows.length, prof: prof ? prof.name : '-', tol: t ? t.name : '-', df: dfReq}); P.fitAll(); switchView('spec'); batShow();
  });
}
function batHead() { return _bat.prof ? ['Dosya', 'Kanal', 'Süre (s)', 'RMS', 'Tepe', 'Grms (bant)', 'Grms (hedef)', 'Fark', 'Tol. dışı', 'En büyük sapma', 'SD', 'Karar'] : ['Dosya', 'Kanal', 'Süre (s)', 'RMS', 'Tepe', 'Grms (bant)', 'SD']; }
function batCells(r) { const f = (v, d = 4) => Number.isFinite(v) ? fmtNum(v, d) : '-'; const b = [r.file, r.ch + (r.unit ? ' [' + r.unit + ']' : ''), f(r.dur, 5), f(r.rms), f(r.peak), f(r.gm)]; return _bat.prof ? [...b, f(r.gt), (r.gpct > 0 ? '+' : '') + r.gpct.toFixed(1) + ' %', r.outPct.toFixed(1) + ' %', (r.maxDev > 0 ? '+' : '') + r.maxDev.toFixed(1) + ' dB @ ' + fmtNum(r.fMax, 5) + ' Hz', r.dof.toFixed(0), r.verdict + (r.why ? ' — ' + r.why : '')] : [...b, r.dof.toFixed(0)]; }
function batShow() {
  const box = $('#batBox'); if (!box || !_bat) return; const B = _bat, ok = B.rows.filter(r => r.ok).length;
  box.replaceChildren(h('div', {class: 'note'}, `${new Set(B.rows.map(r => r.file)).size} dosya, ${B.rows.length} kanal` + (B.prof ? ` · ${B.t.name} · ${B.prof.name}: ${ok}/${B.rows.length} geçti` : '')), h('div', {style: 'max-height:36vh;overflow:auto'}, tblEl(batHead(), B.rows.map(r => ({cls: B.prof && !r.ok ? 'q2' : '', cells: batCells(r)})))));
}
function batToReport() { if (!_bat) return toast('Önce toplu özeti hesaplayın'); const B = _bat; REP.items.push({type: 'table', title: 'Toplu özet' + (B.prof ? ' — ' + B.prof.name : ''), head: batHead(), rows: B.rows.map(batCells), note: B.prof ? `Tolerans kümesi: ${B.t.name}. Hedef seviye ${B.lvl >= 0 ? '+' : ''}${B.lvl} dB. Her kanalın tüm süresi tek parça Welch (Hann, %50 örtüşme) ile değerlendirildi; fazlı değerlendirme için Test sekmesini kullanın.` : 'Grms yalnız belirtilen bantta PSD integralidir; RMS ham sinyalin standart sapmasıdır.'}); repRefreshList(); toast('Rapora eklendi'); }
async function batCsv() { if (!_bat) return toast('Önce toplu özeti hesaplayın'); const q = v => '"' + String(v).replace(/"/g, '""') + '"'; const csv = '﻿' + [batHead(), ..._bat.rows.map(batCells)].map(r => r.map(q).join(';')).join('\r\n'); await saveBlob(new Blob([csv], {type: 'text/csv'}), 'toplu_ozet.csv'); }
function batCard() {
  const tplSel = h('select', {id: 'batTpl'}), refill = () => { const v = tplSel.value; tplSel.replaceChildren(h('option', {value: ''}, '(şablon uygulama)'), ...tplLoad().map((t, i) => h('option', {value: String(i)}, t.name))); tplSel.value = v; };
  refill(); tplSel.onfocus = refill;
  return card('Toplu özet (çoklu dosya)', h('div', {class: 'note'}, 'Açık tüm dosyalarda kalıba uyan kanalları aynı yöntemle işler; Grms, tepe ve (profil seçilirse) şartname uygunluğunu tek tabloda toplar, PSD’leri üst üste çizer. Kanal adları dosyadan dosyaya değiştiği için kalıp düzenli ifadedir.'),
    fr('Şablon', tplSel), fr('Kanal kalıbı (regex)', h('input', {type: 'text', id: 'batPat', placeholder: 'örn. ctrl|kontrol|ch1'})), h('div', {class: 'btns'}, btn('Kalıbı kontrol rollerinden al', () => { const n = [...new Set(roleChs('ctl').map(c => c.name))].map(reEsc).join('|'); if (!n) return toast('Önce kontrol rolü atayın (Test sekmesi)'); $('#batPat').value = n; })),
    chkIn('batVib', 'Yalnız titreşim kanalları', true), fr('Profil', h('select', {id: 'batProf'}, h('option', {value: ''}, '(yok)'), ...S.profiles.map(p => h('option', {value: p.id}, p.name)))), fr('Seviye (dB)', numIn('batLvl', 0, {step: 'any'})),
    fr('Bant (Hz) — profil yoksa', h('span', null, numIn('batF1', 20, {min: 0}), ' – ', numIn('batF2', 2000, {min: 0}))), fr('Çözünürlük (Hz)', numIn('batDf', 2.5, {min: 0.01, step: 'any'})),
    h('div', {class: 'btns'}, btn('Hesapla', async () => { const i = sv('batTpl'); if (i !== '') { const t = tplLoad()[+i]; if (t) tplApply(t); } await batchRun(); }, 'primary'), btn('Rapora ekle', batToReport), btn('CSV kaydet', batCsv)),
    h('div', {class: 'note'}, 'Tolerans kümesi, Test sekmesindeki “Tolerans şablonu” alanlarından alınır.'), h('div', {id: 'batBox'}));
}
function extraToolCards() { return [tplCard(), batCard()]; }

window.addEventListener('keydown', e => {
  const t = e.target, inp = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName), k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (e.key === 'F1') { e.preventDefault(); helpDialog('Kısayollar'); }
  else if (mod && k === 's' && !e.shiftKey) { e.preventDefault(); saveSession(); }
  else if (mod && k === 'o') { e.preventDefault(); $('#btnOpen').click(); }
  else if (mod && k === 'e') { e.preventDefault(); savePng(); }
  else if (mod && e.shiftKey && k === 'r') { e.preventDefault(); repAddView(); }
  else if (!mod && !inp && k === 'n') { e.preventDefault(); noteAtView(); }
});
