# MATView

MATLAB `.mat` dosyalarını okuyan, MATLAB benzeri grafik çizen; yakınlaştırma/uzaklaştırma, bozucu veriyi silme, FFT/PSD/spektrogram, süzgeç ve akustik temizleme sunan kurulumsuz masaüstü uygulaması. İnternet ve kurulum gerektirmez.

## Kullanım
- `dist/MATView.exe` (Windows 10/11, **kurulum gerektirmez**): çift tıklayın ya da `.mat` dosyasını exe'nin üzerine sürükleyin. Uygulama kendi penceresinde açılır (Windows ile gelen Microsoft Edge **WebView2** çalışma zamanı; sekme / adres çubuğu yoktur) ve ilk açılışta **ekranı kaplar** (büyütülmüş). **F11** gerçek tam ekran ile pencere arasında geçer. WebView2 bulunmazsa Edge/Chrome uygulama penceresi (`--app`, büyütülmüş) kullanılır. Tarayıcı penceresini zorlamak için `MATVIEW_BROWSER=1`.
- `dist/matview.html`: aynı arayüz, tek dosya; tarayıcıda açılır.

## Android sürümü (APK)

Aynı sayfa, `android/` altındaki ince bir kabukla telefonda ve tablette çalışır (Android 8+, Android System WebView 111+). İnternet bağlantısı kurmaz; `INTERNET` izni yalnız uygulamanın kendi içindeki 127.0.0.1 sunucusu ve canlı UDP telemetri içindir.

- **Arayüz:** sol üstteki ☰ kanalları, sağ üstteki simge araç panelini çekmece olarak açar. Grafikte iki parmak yakınlaştırır (yön parmakların duruşuna göre), tek parmak kaydırır, çift dokunuş sığdırır, basılı tutma imleç koyar; listelerde basılı tutma sağ tık menüsüdür. Kutu / kement seçimi, imleç, yakınlaştırma ve izleme araçlarının işlemleri (sil, geri al, ekle …) grafiğin altındaki işlem çubuğunda düğme olarak çıkar.
- **Dosyalar:** açma, kaydetme ve klasör seçimi sistemin pencereleriyle yapılır; dosya yöneticisinden *MATView ile aç* / *Paylaş* da çalışır. Android, `Download` klasörünün kendisine izin vermez; içinde bir alt klasör seçin.
- **Olmayanlar:** seri port, kodda kesme noktası ve `input` (WebView paylaşımlı bellek sunmaz), ayrı pencereye alma.
- **Derleme:** GitHub Actions (`.github/workflows/apk.yml`) derler, Android 14 ve 15 emülatöründe `android/smoke.py` ile dener ve APK'yı koşunun *Artifacts* bölümüne koyar. Yerelde: `python3 build.py && ANDROID_HOME=… bash android/build.sh` (Gradle gerekmez). Kalıcı imza için depo sırları `MATVIEW_KS` (anahtar deposu, base64) ve `MATVIEW_KS_PASS`; tanımlı değilse her derleme kendi deneme anahtarıyla imzalanır ve güncellerken eski sürümün kaldırılması gerekir.

## Özellikler
- MATLAB v5 (sıkıştırılmış) ve v7.3 (HDF5) okuma; yalnızca seçilen değişken yüklenir, 1,5 GB üstü dosyalar parça parça okunur. MDF 3.x / 4.x, TDMS, UNV, CSV/XLSX, WAV, MP4.
- Zaman ekseni dosyadaki zaman vektöründen (`t`, `zaman_s`, `ad_t` …) ya da `cnt` paket sayacından türetilir (varsayılan 10 ms/paket, "Zaman ayarları"ndan değiştirilebilir); kayıp paketler boşluk olarak görünür.
- Büyük veri (14 M+ örnek) için min/max inceltme; kutu/tekerlek zoom, pan, veri imleci.
- Kutu/kement ile nokta silme, tek tıkla otomatik gürültü temizleme, eşik ve Hampel sıçrama tespiti, geri al/yinele (orijinal dosya değişmez). Silinen noktalar grafikte gösterilip seçerek (kutu/kement, görünen aralık, silme geçmişinde bölge bölge) geri getirilir.
- **Telemetri:** çerçeve tipleri ve template'lerle binary çözme, seri port / UDP canlı bağlantı, dosyadan canlı oynatma, H.264 kamera (kanal zamanıyla eşli kamera penceresi), canlı akustik dinleme.
- Spektrum, spektrogram, Butterworth süzgeçler, MATLAB tarzı ifade satırı.
- Akustik: OM-LSA gürültü azaltma (değişen gürültüyü izler), olay koruma (darbe / kopma / çarpma bastırılmaz), çıtırtı bastırma, konuşma ve olay bulucu (grafikte işaretler, ⇤ ⇥ gezinme), konuşma odaklı ön ayar, seviye dengeleme ve perdeyi koruyarak yavaşlatma; dinleme (ileri/geri sarma, duraklatma, konum çubuğu — çalan grafiğin altında da; Shift+←/→/Boşluk), tık/notch/HP/LP/spektral gürültü azaltma, WAV kaydı (dinleme için 16-bit normalize ya da kalibre 32-bit float — Pa değerleri korunur).
- Dışa aktarma: PNG, SVG, CSV, MAT (v5), rapor (HTML / Word), oturum.
- **Kod** görünümü: MATLAB alt kümesini (matris, hücre, yapı, işlev, döngüler, fft/butter/filtfilt/pwelch…) kurulum olmadan çalıştırır; soldaki parametreleri adıyla tanır (`max(abs(ivme_X))`, `ivme_X_t` zaman, `ivme_X_fs` örnekleme frekansı; sürükleyip bırakınca ad yazılır), `ch('kanal')` ile de okur, `addch` ile sonuç ekler; `figure/subplot/plot` ile **Figür** görünümüne çizer. `.m` dosyaları açılır/kaydedilir. GUIDE arayüzleri (`.m` + `.fig`) **Arayüz** görünümünde çalışır.

## Telemetri: çerçeve tipleriyle binary çözme, canlı bağlantı, kamera

Üstteki **Telemetri** sekmesi çerçeve tipleri ve template'lerle tanımlanan telemetri kayıtlarını çözer. Modül kendi stil ve betikleriyle bir iç çerçevede çalışır, tema MATView ile eşitlenir.

**Çerçeve Ayarları** (sağ üstteki düğme): çerçeve formatı (sütun × satır, header ve konumu, sütun öncelikli düzenleme, ardışık header doğrulaması, undersample paket içi arama, dikkate alınmayacak sütunlar, header'dan sonra atılacak baytlar, *çerçeve periyodu*), **çerçeve tipleri ve template'ler** (çerçeve belirteci index'i + her tipin belirteç değeri; tip ekle / template yükle / doğrulama raporu / errorLog.txt / *Çerçeveyi Görüntüle*), çerçeve sayacı (kayıp çerçeve tespiti), çıktı (MAT, **tek .mat**, yalnız seçilen etiketler, ham veri bölgeleri, çıktı klasörü ve *Klasörü aç*), canlı görünüm, ayar JSON'u içe/dışa aktarma, örnek dosyalar ve 1000 parametreli performans testi, template formatı yardımı. Ayarlar tarayıcıda saklanır.

Dosyaların gelişi:
- **Aç ▸ Telemetri binary (çerçeve tipleri)…** / **Telemetri: dosyadan canlı oynat…** / **Telemetri: canlı bağlantı (seri port / UDP)…**, karşılama ekranındaki *Telemetri binary* kartı.
- Kayıt dosyaları uzantıdan bağımsız kabul edilir (`.bin`, `.dat`, `.raw` ya da uzantısız); pencereye bırakılınca ya da *Aç* ile seçilince çözme listesine eklenir (bu oturumda eski *Excel çerçeve* tanımı yüklüyse o akış kullanılır).
- Ayar JSON'u bırakılınca ayarlar ve template'ler yüklenir; template `.xlsx` (Birim / Index / Değişken / Tip …) bırakılınca çerçeve tipi olarak eklenir (aynı adlı template'in yerine geçer).
- **Klasör** panelinde kayıt dosyasına çift tık → çözme listesi; sağ tık → *Telemetri: çerçeve tipleriyle çöz*, *Telemetri: dosyadan canlı oynat*, *Binary olarak çöz (Excel çerçeve)*.
- `.mp4` → sol panelde video dosyası (kamera penceresi); `.h264`, `.264` → Telemetri › Video (MP4'e dönüştürülür).

**Dosya Çözümleme**: birden çok dosya (aynı kaydın parçaları / farklı kayıtlar / aynı kaydın kopyaları — sayaçla birleştirme), dosya başına çerçeve aralığı, ilerleme ve istatistik (çerçeve, atlanan bayt, kayıp çerçeve, tanımsız belirteç, undersample paket), işlem kaydı. Uzun işler İptal düğmesiyle (ya da Esc) durdurulur.
- **Çöz ve MATView'de aç**: tüm parametreler MATView kanalı olur (sol panelde etiket/birim grupları). Veri dosyaya yazılmaz; kanal seçildikçe çözümü yapan arka plan işçisinin geçici deposundan okunur, böylece binlerce parametreli kayıtta bellekte yalnız çizilen kanallar tutulur. Dosya kapatılınca geçici depo da bırakılır.
- **Parametreler** düğmesi: yalnız seçilen parametreler çözülür (arama, etiket / parametre seçimi); seçilmeyenler okunmaz, MATView'e aktarılmaz, dosyalara yazılmaz.
- **Çöz ve dosyalara yaz**: etiket başına MAT (CSV isteğe bağlı: *Ayarlar › Çıktı › CSV dosyası*), ham veri `.bin`, video alanları için `.bin` + `.mp4`; Chrome/Edge'de seçilen klasöre, değilse ZIP. Her .mat dosyasında `t` (s, kayıp çerçeveler dahil), varsa `frame_counter` ve kendi zamanı olan parametreler için `ad_t` bulunur.
- **Zaman ekseni**: `t = çerçeve sırası × çerçeve periyodu`. Çerçeve sırası sayaçtan bulunur, kayıp çerçeveler boşluk olarak kalır; oversample (`B2`, `32`) örnekler çerçeve içine eşit aralıkla yerleşir. Koşullu (multiplex, `if(...)`) ve undersample (stream) değişkenlerin her örneği geldiği çerçevenin zamanını taşır. MATView .mat açarken her kanalın zamanını `ad_t`, yapının `t` alanı ya da dosya düzeyindeki zaman değişkeninden alır; çözüm ile kaydedilen .mat aynı zamanı verir.

**Tek .mat (tüm kayıt)**: *Çıktı ▸ Tek .mat dosyası* açıkken *Çöz ve dosyalara yaz* `kayit_tum.mat` da yazar; *Çöz ve MATView'de aç* sonrasında sonuç kartındaki **Tek .mat kaydet** ya da sol panelde dosyaya sağ tık **Tüm kaydı tek .mat olarak kaydet** ile alınır. Önce kaydedilecek yer seçilir, dosya bellekte tek parça hazırlanmadan doğrudan hedefe yazılır (ilerleme yüzdesi, İptal; iptalde yarım dosya silinir). `MATView.exe`'de Windows *Farklı kaydet* penceresi ve uygulamanın kendi yazıcısı kullanılır. Her etiket bir MATLAB yapısıdır: `OBC.temp`, `PSU.voltage` …; her yapıda `t` (s) ve varsa `frame_counter`, koşullu / undersample alanlar için `ad_t` bulunur. Çok elemanlı değişkenler N×eleman, byte array'ler uint8 matristir. Video alanları .mat'e girmez. Bir yapı 2 GB'ı (MATLAB'ın MAT v5 değişken sınırı) aşarsa alanları `Etiket_ad` adıyla ayrı değişken yazılır; 2 GB'ı aşan tek alan sütunlara bölünür (`Etiket_ad_1` …). 1,5 GB ve üstü .mat dosyaları MATView'de parça parça okunur (yalnız değişken başlıkları; veri kanal çizilince).

Kamera videoları tek .mat'e de yazılır: `MATView_video_<k>` (MP4 baytları, uint8 N×1; 2 GB'ı aşarsa `_p1`, `_p2` … parçaları), `MATView_video_<k>_sync` (K×2: video saniyesi, kanal zamanı) ve `MATView_video_<k>_name` (ad, UTF-8 uint8). MATView .mat'i açınca bunları sol panelde dosyanın **Kamera** grubunda kanal zamanıyla eşli oynatır (video belleğe kopyalanmadan dosyadan okunur). MATLAB'de MP4'ü dışa almak: `fid = fopen('v.mp4','w'); fwrite(fid, MATView_video_1, 'uint8'); fclose(fid);`

**Büyük .mat açılışı**: 1,5 GB üstü dosyalarda yalnız değişken başlıkları taranır; yapıların içi paralel taranır ve aynı oturumda aynı dosya (ad + boyut + değişiklik zamanı) yeniden açılınca tarama sonucu bellekteki önbellekten gelir (son 30 dosya; uygulama her açıldığında boş). Zaman vektörleri paralel okunur.

**Canlı bağlantı (seri port / UDP)**: *Aç ▸ Telemetri: canlı bağlantı* ile seri port (COM; baud, veri biti, eşlik, dur biti, akış denetimi) ya da Ethernet UDP (port, yerel IP, kaynak IP süzgeci, multicast) üzerinden gelen akış canlı çözülür. `MATView.exe` bunu kendi içinde yapar (127.0.0.1 üzerinde anahtarlı yerel köprü); tarayıcıda seri port Web Serial ile, UDP indirilebilen küçük bir köprü betiğiyle çalışır.

**Canlı Oynatma (dosyadan)**: kayıt, çerçeve periyoduna göre gerçek zamanlı akış gibi oynatılır (döngü, duraklat, kaydırıcı / ◀ ▶ / numara ile çerçeveye git). Canlı durum (veri hızı, çerçeve oranı, kayıp, atlanan), çerçeve tipi alt sekmeleri, template **çalışma kopyası** (hücre düzenleme, satır ekle/sil/taşı, sütun gizle/taşı/genişlik, sütun başlığına tıkla sırala, açılır listeli süzgeç, orijinale dön / üzerine yaz / Excel'e aktar), canlı grafikler, **çerçeve görünümü** (tekerlekle yakınlaştırma, sürükleyerek kaydırma, çift tıkla sığdırma; satır ve sütun öncelikli bayt ofseti), **canlı kamera penceresi**, ham veri görünümü ve *Kayıt Başlat* ile oynatılan akışı yeni kayıt dosyasına kaydetme.

**Canlı dinle (akustik sensör)**: *Aç ▸ Canlı dinle* ayrı bir pencere açar; canlı ya da dosyadan oynatılan akıştaki bir akustik sensör (ya da herhangi bir parametre) gerçek zamanlı ses olarak dinlenir: süzgeçler, şebeke gürültüsü temizleme, spektrum.

**Video / Kamera**: template'te `video` tipindeki alanlar (her çerçevede bir parça: uzunluk önekli RTP paketleri, H.264 RFC 6184 tek NAL / STAP-A / FU-A; parça sonundaki dolgu ve ek baytlar kendiliğinden bulunur; RTP yoksa düz H.264) MP4'e çözülür; kayıp paketli kareler atlanıp sonraki anahtar / I kareden devam edilir. *Çöz ve MATView'de aç* sonrasında kamera videoları sol panelde dosyanın **Kamera** grubunda listelenir; tıklanınca taşınabilir, boyutlanabilir **kamera penceresinde** oynar. Video kanal zamanıyla eşlenir (her karenin geldiği telemetri çerçevesinden): oynarken Zaman grafiğinde konum çizgisi ilerler (*Grafik izlesin* ile grafik kayar), çizgi sürüklenerek ya da grafiğe imleç konularak video sarılır, *İmlece git*, Shift+← / → (5 sn), Shift+Boşluk. Video özetinde kare sayısı, süre ve anahtar kare sıklığı yazar.

Kod: `src/tlm/telemetri.html` (modül: çekirdek `tp-core`, arayüz, canlı oynatma, video; `TPHost` köprüsü), `src/tlm.js` (MATView tarafı: görünüm, yönlendirmeler, kanal/zaman eşlemesi), `src/camv.js` (kamera penceresi), `src/aclive.js` (canlı dinleme), `launcher/live/` (seri port / UDP köprüsü). Testler: `test/make_tlm.js` (sentetik kayıt + ffmpeg varsa H.264 kamera), `test/t_tlm.js`, `test/val_tlm.py` (scipy), `test/pw_tlm.py`, `test/pw_faz*.py`.

## Çalışma klasörü (sol panel → Klasör)

MATLAB'daki *Current Folder* gibi çalışır. Sol paneldeki **Veri / Klasör** sekmelerinden **Klasör**'e geçin (Ctrl+Shift+O).

- **Klasör açma:** “Klasör seç…” düğmesi (okuma + yazma izni), klasörü pencereye sürükleyip bırakma ya da son klasörler listesi (▾). Son açılan klasör bir sonraki açılışta geri gelir.
- **Yol yazarak açma:** `MATView.exe` ile açıldığında üstteki kutuya `C:\Veriler\Test` ya da `\\sunucu\paylasim\veri` yazıp Enter. Bu kipte klasör salt okunurdur (tarayıcı yerel dosyaya yazamaz); kaydetmek için aynı klasörü “Klasör seç…” ile açın. Düz `matview.html` tarayıcıda yalnızca “Klasör seç…” / sürükle-bırak ile çalışır.
- **Dosyalar:** çift tık ya da Enter — `.mat` kanalları açar (Kod görünümündeyken çalışma alanına yükler), `.bin` Excel çerçeveyle çözme penceresini açar, `.m` düzenleyicide açılır, `.fig` arayüz önizlemesi. Sağ tık menüsünde diğer seçenekler; dosyayı grafiğe ya da editöre sürükleyebilirsiniz.
- **Kodla birlikte:** klasördeki `.m` işlevleri ve betikleri adlarıyla çağrılır (MATLAB yolu gibi), `load('veri.mat')`, `fopen('ham.bin')` klasörden okur; `pwd`, `cd alt`, `cd ..`, `dir`, `ls`, `exist`, `isfile`, `isfolder` klasörü görür. Yazılabilir klasörde `save`, `fwrite` çıktıları ve **Kaydet (Ctrl+S)** doğrudan klasöre yazılır.
- **Kod sekmeleri:** sekme çubuğundaki “Tümünü kapat” ya da sekmeye sağ tık → Kapat / Diğerlerini kapat / Sağdakileri kapat / Tümünü kapat. Kaydedilmemiş sekmeler tek pencerede listelenir. Orta tık sekmeyi kapatır.
- **Kod oturumunda kaydedilen .mat:** `save('ad.mat', ...)` aynı oturumda `load`, `who('-file')`, `whos('-file')` ve `exist` ile hemen okunur. Yazılabilir klasör açıksa dosya oraya yazılır; açık değilse indirme yağdırmamak için bellekte tutulur ve konsolda "indir" bağlantısı verilir. `uiputfile` ile seçilen (dizinli) adlar doğrudan indirilir. `save -struct`, `-append` ve `load ad.mat x` gibi komut sözdizimi desteklenir.
- **Arayüz tabloları:** `uitable` hücreleri tıklanarak (Ctrl ile ekle/çıkar, Shift ile aralık) seçilir; `CellSelectionCallback` MATLAB'daki gibi `eventdata.Indices` ile çağrılır.
- **Exe'ye bırakma:** dosyaları `MATView.exe` simgesinin üzerine bırakınca açılır, bulundukları klasör çalışma klasörü olur.

### Çerçeve ayar sayfası (`Cerceve_Ayarlari`)

Akış başlığı (Undersample Header) olmayan çerçevelerde "Düzeni otomatik bul" konum bulamaz. Excel'e `Cerceve_Ayarlari` adlı bir sayfa eklenirse MATView düzeni bu sayfadan uygular (A sütunu ayar, B sütunu değer):

| Ayar | Örnek | Anlamı |
|---|---|---|
| Sütun sayısı | 160 | Bir alt çerçevenin (satırın) bayt sayısı |
| Satır sayısı | 80 | Ana çerçevedeki alt çerçeve sayısı |
| Sütun öncelikli | 1 | Index = sütun × satır sayısı + satır (MATLAB `X(:)` sırası) |
| Senkron (hex) | C3 5A 69 96 | Ana çerçeve senkron kelimesi |
| Senkron konumu | son / baş | Senkron çerçevenin sonunda mı başında mı |
| Kayma | 0 | Senkron yoksa dosya başında atlanacak bayt |
| Index tabanı | 0 | 0 ya da 1 |
| Kare periyodu (ms) | 20 | Zaman ekseni |

Not: **Byte Endian** sütunu boş bırakılan çok baytlı alanlar *little-endian* okunur. MATLAB'da `a*256+b` biçiminde birleştirilen alanlar için bu sütuna `big` yazın.

## Derleme
```
python3 build.py                      # src/* (+ src/tlm/telemetri.html) -> dist/matview.html (+ launcher/matview.html)
cd launcher
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 GOFLAGS=-mod=vendor go build -trimpath -ldflags="-H=windowsgui -s -w" -o ../dist/MATView.exe .
```
Yerel pencere için saf Go (cgo'suz) `github.com/jchv/go-webview2` kullanılır; bağımlılıklar `launcher/vendor/` altında depodadır (çevrimdışı derlenir). DPI farkındalığı `launcher/matview.manifest` ile exe'ye gömülür. **Simge**: `launcher/matview.svg` → `launcher/matview.ico` → `launcher/rsrc_windows_amd64.syso` (`python3 launcher/make_icon.py`; Go derleyicisi `.syso` dosyasını exe'ye kendiliğinden ekler, böylece exe Explorer'da ve masaüstünde simgeli görünür). Uygulama penceresi ve görev çubuğu için aynı simge sayfaya favicon olarak gömülüdür. `test/` altında Node ve Playwright testleri bulunur (gerçek veri dosyaları depoda yoktur).

## Yapı
`src/mat.js` (v5 okuyucu), `src/h5.js` (HDF5), `src/dsp.js`, `src/expr.js`, `src/plot.js` (grafik motoru), `src/store.js` (veri modeli), `src/app1.js`/`app2.js` (arayüz), `src/mlab1-3.js` (MATLAB alt kümesi: ayrıştırıcı, yorumlayıcı, işlev kütüphanesi), `src/app13.js` (Kod/Figür arayüzü), `src/wsp.js` (çalışma klasörü paneli), `src/tlm.js` + `src/tlm/telemetri.html` (Telemetri görünümü), `src/camv.js` (kamera penceresi), `src/aclive.js` (canlı dinleme), `src/mlab4-6.js` (MATLAB işlev kütüphanesi ekleri), `launcher/main.go` (başlatıcı) + `launcher/native_windows.go` (WebView2 penceresi, tam ekran) + `launcher/fsbridge.go` (yerel dosya yazıcı: çıktı klasörü, Farklı kaydet) + `launcher/live/` (seri port / UDP köprüsü). Sürüm 2.8 ile eklenen modüller: `src/app14.js` (imleç paneli, izleme, panel boyutları, rainflow / kayan istatistik arayüzü), `src/codeed.js` (kod düzenleyici).

## Sürüm 2.8 — performans, grafik, arayüz, DSP, kod düzenleyici, oturum

**Windows:** `MATView.exe` artık tarayıcı sekmesi değil, kendi uygulama penceresi (WebView2, kurulumsuz); ilk açılışta büyütülmüş, F11 tam ekran.

**Performans:** SRS, spektrogram, FRF, filtfilt, Hampel, spektral gürültü azaltma Web Worker'da (Transferable tamponlarla kopyasız). DSP ve MATLAB yorumlayıcısı HTML'e yalnız bir kez gömülür (işçiler kaynağı `Function.prototype.toString` ile alır; ~290 KB küçülme). Arayüz yenilemesi 1,5 sn'lik zamanlayıcı yerine olay güdümlü.

**Grafik:** farklı birimli izler aynı alt grafikte **çift Y ekseni** (ikinci birim sağ eksene otomatik; lejantta sağ tık → *Sağ/Sol Y eksenine taşı*). **Çoklu imleç** (Shift+tık ekler, imlece yakın tık taşır, Esc temizler), **tepe/çukur yakalama**, ölçüm paneli (ΔX, ΔY, 1/ΔX, eğim, alan ∫y dx, ortalama, RMS, tepe-tepe, x/x₁ harmonik oranı); imleçler yeniden adlandırılır (çift tık / F2), sıralanır (↑/↓) ve seçili imleç silinir (🗑 / Delete). Panel açıkken PNG / SVG / panoya / rapor görsellerine imleç tablosu da eklenir. **Senkron dikey izleme** (X): tüm alt grafiklerde imleç altındaki değerler. **Görünüm geçmişi**: Alt+← / Alt+→ (araç çubuğunda Geri / İleri). Spektrogram: tıkla → imleç (t, f, dB), anlık spektrum ve zaman kesiti grafikleri, logaritmik frekans ekseni, *inferno / magma / jet* renk haritaları.

**Alt grafikler ve lejant:** 5'ten fazla alt grafik eklenince görünüm dikey kaydırılır (Alt+tekerlek ya da sağdaki çubuk kaydırır; tekerlek yine yakınlaştırır. *Düzen ▾ › Taşınca tekerlek: Kaydır* seçilirse grafiğin içinde sayfa kayar, Y ekseni kenarında yakınlaştırma sürer). Her alt grafik sağ alt köşesinden tutularak yüksekliği ve genişliği ayarlanır (çift tık: varsayılan). Lejant başlığındaki ▾ ile katlanır (katlı lejant dışa aktarmaya da girmez), araç çubuğundaki *Lejant* düğmesi tümünü katlar/açar; çok izli lejant alt grafik yüksekliğini aşmaz, kendi içinde kayar.

**Düzen ve lejant menüleri:** araç çubuğundaki **Düzen ▾**: sütun sayısı (Otomatik / 1 / 2 / 3 / 4) ile alt grafikler ızgaraya dizilir; tüm alt grafiklerin çizim alanı genişliği ve yüksekliği piksel olarak girilir — Otomatik sütunda verilen genişlikte panele kaç grafik sığıyorsa (en çok 4) yan yana dizilir, ızgara ortalanır. *Köşeden boyutlandırma tüm grafiklere uygulansın* açıkken herhangi bir alt grafiğin köşesinden yapılan boyutlandırma hepsine uygulanır. *Varsayılan yap* bu düzeni yeni açılışlar için saklar. **Lejant ▾**: lejantları göster/gizle, tümünü katla/aç, boyut (küçük/orta/büyük) ve konum (sol üst, sağ üst, sol alt, sağ alt). Araç çubuğu adları sığmadığında yalnız simgeler gösterilir.

**Arayüz:** kanal ağacı sanal kaydırmalı (150 kanal sınırı kalktı; 10 000+ kanal akıcı). Arama: `metin`, `/düzenli ifade/`, `[g]` `[°C]` birim, `fs>1000` `fs=2k`, `★` sık kullanılanlar (satırdaki ☆ ya da `*`). Sol / sağ panel kenarından sürüklenerek genişletilir (çift tık: varsayılan); **Ctrl+B** sol paneli gizler, **Ctrl+Shift+B** sağ paneli simge çubuğuna küçültür.

**DSP:** süzgeç kartı: Butterworth, **Chebyshev Tip I**, **Bessel**, **FIR (pencereli sinc**; Hamming/Hann/Blackman/Kaiser) — canlı **Bode** (genlik / faz) önizlemesi, sıfır faz ya da tek geçiş. **Rainflow** çevrim sayımı (ASTM E1049; aralık histogramı, hasar katkısı, S_eq, Miner hasarı). **Kayan basıklık / tepe faktörü / RMS**. Spektrumda **tam Δf** (ör. fs = 1000 Hz, Δf = 1 Hz → 1000 noktalı pencere; Bluestein DFT). Tümü scipy / rainflow paketiyle doğrulanır (`test/val_faz4.py`).

**Kod sekmesi:** artımlı renklendirme, **Bul / Değiştir** (Ctrl+F / Ctrl+H; büyük-küçük harf, tam sözcük, düzenli ifade), **Satıra git** (Ctrl+G), ayraç eşleme, **otomatik tamamlama** (işlevler, değişkenler, sekmelerdeki işlevler; `ch('` içinde kanal adları; Ctrl+Space). Yorumlayıcı: varsayılan parametre değerleri `function y = f(x, a=1)`, `spline`, `pchip`, `interp1(...,'spline'|'pchip')`, sütun bazlı `trapz/cumtrapz`, `[p,S,mu] = polyfit`, `full/sparse/nnz`.

**IDE:** `src/ide.js`. Hata ayıklayıcı (kesme noktası, koşul, F10/F11, hatada dur, çağrı yığını), değişken düzenleyici, profil, anahat, tanıma git, dosyalarda ara, yeniden adlandırma, imza ipucu. Duraklatma paylaşımlı bellek (SharedArrayBuffer) ister: MATView.exe'de vardır, tarayıcıda `file://` ile açılan sayfada yoktur. Kanca `Interp.hook` her deyimden önce çağrılır; hata ayıklama / profil kapalıyken takılı değildir.

**Yorumlayıcı modülleri:** `mlab1` ayrıştırıcı · `mlab2` yorumlayıcı · `mlab3-6` temel işlevler, grafik nesneleri, tablo/tarih · `mlab7` dize dizileri, classdef · `mlab8` küme/metin/JSON/categorical, seçimlik parametreler · `mlab9` grafik tutamaçları ve çizimler (`figr.js` ekrana çizer) · `mlab10` MATLAB diliyle yazılmış kitaplık (ilk kullanımda ayrıştırılır) · `mlab11` karmaşık sayılar. Bilinen sınırlar: int64/uint64 2^53'ün üstünde tam değildir (sayılar double saklanır); `tf`/`ss` tek giriş-tek çıkış; Simulink, Symbolic, App Designer, görüntü işleme ve derin öğrenme araç kutuları yoktur.

**Oturum ve rapor:** `oturum.json` (v2) türetilmiş kanalları (veri + formül / işlem açıklaması), test fazlarını, şartname profillerini, kontrol/cevap rollerini, rapor öğelerini ve çift Y düzenini de saklar. Rapor düzenleyici: sürükle-bırak sıralama, başlık / açıklama düzenleme, **yan yana (2 sütun)** şekiller (HTML ve Word). Okuyucular: MAT **v7.3** hücre / yapı / karakter / mantıksal / seyrek (Kod sekmesi `load`), MAT **v5 seyrek**, **MDF 3.x** (temel). XLSX / DOCX çıktıları **deflate** sıkıştırmalı.

## Sürüm 2.9 — Telemetri tek panel

Telemetri görünümü tek panel: **üst çubukta** dosyadan canlı oynatma (▶ / ❚❚ / ■ / ● Kayıt, çerçeve kaydırıcısı) ile **Çöz ve MATView'de aç** / **Çöz ve dosyalara yaz** yan yana; ikisi de aynı kayıt dosyalarını kullanır. *▾ Dosyadan Oynatma* paneli (dosyalar, periyot, döngü) tıklayınca açılır, ▶ Oynat'ta kendiliğinden katlanır. **Durum** düğmesi canlı durum kutusunu lejant gibi açıp kapatır; **İşlem Kaydı** arka planda tutulur ve düğmeyle açılır. Ortada **Çözülen Veriler** tablosu (eski *Canlı Çalışma Kopyası*); etiketler ve seçenekler tek satırlık başlıkta, template işlemleri *Template ▾* menüsünde, satır sonundaki işlem düğmeleri tablo yatay kaydırılsa da **sağda sabit**. **Sütunlar ▾** ile seçilen sütun görünümü saklanır, uygulama her açılışta bununla başlar. Satırdaki grafik düğmesi parametreyi **MATView Zaman sekmesinde canlı** çizer (yakınlaştırınca izleme durur, Sığdır ile sürer); Telemetri sekmesine dönünce oynatma kaldığı yerden devam eder. Video satırının kamera düğmesi görüntüyü taşınabilir **açılır pencerede** oynatır (ekran alıntısı PNG, pencere açıldığından beri MP4 indir). Video dosyaları (*.h264 / .mp4 / video .bin*) **Video** düğmesiyle açılır. Tablo başlığındaki **Filtre ▾** etiket/birim seçimini aramalı açılır listeden yapar; **Grafiktekiler üstte** grafikte açık parametreleri tablonun en üstüne sabitler (grafik temizlenince işaretler ve sabitleme kalkar). Üst çubuktaki çerçeve göstergesi oynatılan / duraklatılan çerçeveyi gösterir; **⤓ Excel** (ya da *Template ▾ › Çerçeve verilerini Excel'e aktar*) yalnız seçilen çerçevenin çözülen değerlerini (birim, etiket, değişken, tip, eleman, sonuç, ham, hex) çerçeve tipi başına bir sayfaya yazar; template'in kendisi *Template'i Excel'e aktar* ile indirilir.

## Sürüm 2.20 – 2.41 — kısa özet

- **Sol panel:** birden çok dosya açıkken yalnız bir dosyanın listesi açık durur ve panelin tamamını kullanır (tık: o dosya, Ctrl+tık: birlikte); aramada eşleşmesi olmayan dosyalar soluk görünür. **Parametreye göre** düzen: aynı adlı parametre tüm dosyalarda tek satırda, çift tık tüm dosyalardakini tek grafikte karşılaştırır.
- **Sağ panel:** sekmeler sağ kenarda dikey simge çubuğunda durur; simgeye tık paneli açar, açık sekmenin simgesi, » ya da Ctrl+Shift+B simge durumuna küçültür. Bir işlem sekme açtığında panel kendiliğinden açılır.
- **İmleç paneli** grafiği kapatmaz: grafiğin altında şerit, ⧉ ile taşınabilir ayrı pencere (yüzen pencerelerin önünde açılır), ▾ ile küçültülür. İmleç yakalama yalnız belirgin tepe / çukura (≥ 3 px); Alt+tık yakalamasız.
- **İzleme (X):** açıkken grafiğe tık o konuma izleme çizgisi sabitler (değer kutularıyla); sabit çizgiler PNG / SVG / rapor çıktısına girer. Değer kutuları sürüklenerek taşınır ; çift tık ya da T ile kendi etiketiniz yazılır (yalnız metin ya da altında X / parametre değerleri); kutunun ✕ düğmesi ya da Delete yalnız o alt grafikteki kutuyu siler.
- **İzleme ▾:** yön (dikey / yatay / ikisi) ve etiketleri gizleme (Shift+X: gezinirken görünen etiket). Yatay çizgi tıklanan alt grafikte sabitlenir; çift tıkla etiketi ve kesin Y değeri yazılır.
- **Bildirim geçmişi:** sağ alttaki *Bildirimler* ya da *Ayarlar ▾*; son 300 bildirim saatiyle, yalnız bu cihazda tutulur.
- **Eksik veri ve gerçek zaman:** analizler `src/ctime.js` ile kayıp örnekleri gerçek yerine koyar, zaman ekseni eşlemesinin hızını kullanır; dolgu oranı sonucun yanında yazar. Uygunluk kararı *GEÇTİ / KALDI / YETERSİZ VERİ*.
- **Yeni analizler (`src/ana2.js`, çekirdek `src/dsp.js`):** FDS ve eşdeğer PSD, zarf spektrumu, sinüs tarama izleme, genlik dağılımı; `test/t_ana2.py` SciPy / kuramla karşılaştırır. Algılayıcı listesi, SHA-256, *Araç ara* (Ctrl+K), görev rehberi, yapay örnek kayıt.
- **Model:** Simulink benzeri blok diyagramı. Blokları soldaki listeden sürükleyin, kapıları fareyle bağlayın, **F5** ile çalıştırın. `.slx` / `.mdl` modelleri açılır (yanında `.m` dosyaları da seçilebilir); tanımsız değişken ve desteklenmeyen bloklar raporlanır. **Durum şeması** bloğu (Stateflow benzeri) şema düzenleyicide çizilir; `.slx` / `.mdl` içindeki Stateflow şemaları da açılır. **Adım adım** düğmesi modeli tek tek ilerletir, geri alır, kesme noktasında durur. Çizgiye çift tıklayınca sinyal grafikte görünür. **C kodu** düğmesi C99 `model.h / model.c / main.c` üretir (`model_init`, `model_step`); `double` ya da `float`, istenirse karşılaştırma testi. **Kaydet** düğmesi modeli `.mvsim`, Simulink `.slx` ya da modeli kuran MATLAB betiği olarak yazar. MATView kanalı giriş olabilir, sonuçlar kanala çevrilir. `.m` S-Function (Level-1 / Level-2), matris sinyaller, If / Switch Case, Data Store, bağlı modeller ve uçuş blokları (6 serbestlik, atmosfer, DCM, kuaterniyon) çalışır; cebirsel döngüler yinelemeyle çözülür. **Analiz** düğmesi: parametre taraması ve Monte Carlo (koşut, yüzdeli), ölçülen kanala uydurma, doğrusallaştırma + Bode / Nyquist / paylar, PID ayarı. Kod sekmesinden `sim('model')`, `set_param`, `parsim` ile çalıştırılır. Desteklenmez: derlenmiş `.mex` S-Function, Simscape, Stateflow’da Moore şeması / doğruluk tablosu / atomik alt şema.
- **İlerleme:** uzun süren her işte tamamlanma yüzdesi ve kalan süre yazar; Kod sekmesinde en dıştaki döngünün yüzdesi görünür.
- **Lejant:** satırı yukarı / aşağı sürüklemek katman sırasını değiştirir (üstteki önde), ada çift tık ya da F2 adı her yerde değiştirir.
- **Rapor:** *Dışa aktar ▾* ile grafikler, değer / tepe / imleç tabloları art arda eklenir; *Raporu düzenle…* ile sıralanır, düzenlenir, çıkarılır. Şekil ve tablo listesi ilk sayfada kendiliğinden oluşur. Öğeler bu bilgisayarda saklanır.
- **Parametre etiketleri:** *Ayarlar ▸ Parametre etiketleri…* ile hangi adın hangi türe (açı, titreşim, sıcaklık…) girdiği belirlenir, kendi etiketleriniz eklenir.
- **Ref Min / Max denetimi** Ayarlar menüsünden kapatılıp açılır (Telemetri ayarlarıyla ortak).
- **Yazı ▾:** eksen adı, eksen sayıları, başlık ve imleç / izleme kutusu yazı boyutları (Normal / Rapor / Çok büyük ya da tek tek); ekranda ve PNG / SVG / pano / rapor çıktısında geçerlidir. Lejant boyutu *Lejant ▾* menüsündedir.
- **Dışa aktarma:** tek *Dışa aktar ▾* menüsü (rapora ekle, PNG, SVG); dosya adı grafikteki parametre adından gelir (`OBC.sicaklik.png`, `…_spektrum.png`).
- **İptal:** yarım saniyeden uzun süren her işte İptal düğmesi (Esc); iptal edilen kaydetmenin yarım dosyası silinir.
- **Temizle › Otomatik temizle:** NaN/Inf, verinin gövdesinden binlerce kat kopuk dev değerler (ör. ±1e155; art arda kümeler hâlinde gelseler de) ve kalan sıçramalar tek tıkla bulunup silinir. Hassasiyet: Düşük (yalnız bozuk değerler) / Orta / Yüksek; aktif iz, alt grafik ya da tüm izler; Önizle ile önce kırmızı seçilir. Seviye değişimleri korunur, Ctrl+Z ile geri alınır.
- **Temizle › Hampel:** basamaklı / kuantalı veride de çalışır (MAD yerine en az veri adımı), gerçek seviye değişimlerinin kenarını seçmez; *En az sapma* ile küçük dalgalanmalar korunur.
- **Akustik:** WebAudio saati durursa `<audio>` ile oynatma; otomatik temizlemeden sonra *Temizlenmiş* oynatma sonucu yeniden hesaplamaz; analiz ve tık temizleme arka planda.
- **.mat:** zaman vektörü (`t`, `zaman_s`, `ad_t`, `ad_zaman_s`, yapı içi `t`, düz değişkenlerde `<birim>_t`) kendiliğinden bulunur; her örneğin zamanı dosyadakiyle aynıdır (kayıp çerçeve, düzensiz / kayan örnekleme, yinelenen zamanlar, çerçeve başına k örnek, yarım son çerçeve). Zamanı bulunamayan kanallar açılışta bildirilir.
- **.mat içeriği:** dosyaya sağ tık › *İçeriği görüntüle / düzenle*: değişkenler (yapı alanları dahil), boyut / tip, sayfalı tablo; hücreye çift tıklayıp değer değiştirme, değişken silme / yeniden adlandırma → *Düzenlenmiş kopyayı kaydet* (asıl dosya değişmez).
- **Sayaç bit hatası düzeltmesi:** çerçeve sayacı bozuk okunduğunda (tek bit hatası, sıçrayıp geri dönme) sonraki çerçevelere bakılarak değer bozuk sayılır; zamana sahte boşluk eklenmez. Sonraki çerçevelerle doğrulanan uzun kesintiler boyutundan bağımsız kayıp sayılır. *Zaman sayaç değerinden başlasın* ile zaman `frame_counter × periyot` olur (Ayarlar › Çerçeve sayacı).
- **Uzun bozuk / donmuş kesimlere dayanıklı ayıklama** (Ayarlar › Çerçeve sayacı, varsayılan açık): bir bitin dakikalarca yarı yarıya yanlış okunduğu kesimler ve sayacın donduğu kesimler de ayıklanır; kararlı hatlar bulunur, eski hatta dönen kesim süresi ne olursa olsun bozuk sayılır, sayaç çerçeve başına en az 1 artar kuralıyla kısa kesimler korunur. Kapatınca 2.67 ve öncesindeki ayıklama kullanılır. Aynı yöntem MATView'deki “Bu kanalı dosyanın zaman ekseni yap” eşlemesinde de kullanılır (orada hatlar kanalın kendi zamanına göre bulunur).
- **Parametreyi zaman ekseni yapmak:** kanala sağ tık › *Bu kanalı dosyanın zaman ekseni yap* — ör. tick sayacı (× 0,01 s), işlemci zamanlayıcısı (taşmalar açılır, ölçek önerilir) ya da saniye cinsinden saat alanı; dosyanın tüm kanalları bu parametrenin aynı andaki değerine göre zamanlanır, bozuk / geri giden değerler atlanır. *Dosyanın kendi zamanına dön* ile geri alınır.
- **Zamana ofset eklemek:** dosyaya ya da kanala sağ tık › *Zamana ofset ekle* — dosyanın tüm kanallarının zamanına sabit saniye eklenir; varsa zaman ekseni eşlemesi korunur, ofset üstüne eklenir. Başka bir kayıtla çakıştırmak için birinci imleci bu dosyadaki olaya, ikincisini diğer kayıttaki aynı olaya koyun; pencere farkı tek düğmeyle ekler. Zaman ekseni parametresi ve ofset kamera kayıtlarına, ses oynatmaya ve akustik işaretlerine de uygulanır; ayrı açılan video dosyasına da ofset verilebilir.
- **Zaman tanılama raporu (anonim):** dosyaya sağ tık; adları gizli, veri değeri içermeyen, her kanalın zaman kaynağını ve sorun nedenini anlatan metin (panoya / .txt). Telemetri kayıtlarında (Çöz ve MATView'de aç) çerçeve periyodu, sayaç, kayıp çerçeveler, birimlerin satır / boşlukları ve her parametrenin zaman kaynağı çerçeve tanımından beklenen hızla karşılaştırılır. İmleç konulduysa her imleç noktası için örnek numarası, MATView zamanı ve dosyadaki zaman / sayaç değerleri de eklenir (MATLAB'de aynı indeksle karşılaştırmak için).
- **Kod:** çalışma klasöründeki `.m` dosyaları alt klasörler dahil, büyük/küçük harf duyarsız bulunur; `eig`, `svd`, `lu/qr/chol`, `fminsearch`, `lsqcurvefit`, `interp2/griddata`, `datetime/duration`, `table` ve CSV okuma/yazma eklendi.

## Testler hakkında
Testler yalnızca betiklerin ürettiği yapay verilerle çalışır; depoda gerçek ölçüm verisi yoktur.
- `bash test/run_tests.sh` — tümü, çekirdek sayısı kadar paralel (~7 dk). Tarayıcı testleri başarısız olursa bir kez yeniden denenir; ikinci denemede geçen "KARARSIZ" diye listelenir.
- `bash test/run_tests.sh hizli` — tarayıcı testleri olmadan (~1 dk): sözdizimi, global ad çakışması, başlatıcı (Go), çözüm güvencesi ve birim testleri.
- **Çözüm güvencesi (binary → .mat):**
  - `test/t_golden.js` birçok ayar varyantının (tam, tek .mat, parametre seçimi, parçalı kayıt, küçük okuma parçaları, ek/tanınmayan şablon sütunları, referans aralığı, MATView oturumu) tüm çıktılarının özetlerini `test/golden_tlm.json` tabanıyla karşılaştırır ve aynı veriyi git geçmişindeki 2.86 çekirdeğiyle de çözüp birebir karşılaştırır. Çözüm çıktısını bilerek değiştiren bir değişiklikten sonra taban `node test/t_golden.js --update` ile yenilenir (yenileme gerekçesi commit mesajında yazılmalı).
  - `test/t_scanfuzz.js` çerçeve tarayıcısını rastgele kayıtlarla 2.86 tarayıcısına karşı sınar.
  - `test/t_tlmloss.js` sağlam verinin kaybolabileceği durumları sınar: bozuk başlık, sahte başlık, bozuk sayaç, hatalı şablon satırı, parametre seçimi; gelmeyen her parametre nedeniyle bildirilmelidir.
  - `test/t_perf.js` ~250 MB kayıtta çözüm + .mat yazmayı 2.86 çekirdeğiyle aynı süreçte ölçer; yeni çekirdek %10'dan fazla yavaşsa başarısız olur.
  - `test/t_matsplit.js` 2 GB MAT v5 sınırını aşan sütunların satır parçalarına bölündüğünü sınar.
- **Kod sekmesi:** `t_mllang` / `t_mlcls` / `t_mlnum` / `t_mlopt` / `t_mlpkg` dil, sınıf ve işlev biçimleri; `t_mlsci.py` ve `t_mlcx.py` sonuçları scipy / numpy ile karşılaştırır; `pw_ide.py` hata ayıklayıcı ve düzenleyici.
- `test/t_matjoin.js` bölünmüş .mat parçalarının açılışta birleşmesi.
- `test/lint_globals.py` — `build.py` tüm kaynakları tek betikte birleştirdiği için aynı adlı iki üst düzey işlev birbirini sessizce ezer; bu denetim yakalar.
- GitHub'da her push'ta `.github/workflows/test.yml` tam seti çalıştırır.


## Binary dosya çözme

`Binary aç…` düğmesi (veya .bin dosyasını pencereye sürükleme) ile ham binary dosya, Excel'de tanımlanan çerçeve matrisiyle çözülür.

- **Çerçeve** sayfası: her hücre 1 bayttır, hücreye alt sistem adı yazılır. Çerçeve uzunluğu = hücre sayısıdır (ör. 160 × 80 = 12800 bayt). Aynı ad birden çok hücrede geçerse kanallar `AD_1`, `AD_2`… olur.
- **Senaryo** sayfası: okuma sırası (satır/sütun), senkron kelimesi (hex), kare hızı, atlanacak bayt, sayaç alanı (kayıp kareleri zaman boşluğu olarak gösterir).
- **Alanlar** sayfası: birleşik değer tanımı (başlangıç hücresi, tür, bayt sırası, bit aralığı, `x` ile dönüşüm formülü, birim). Formüller uygulamada da düzenlenir.
- Çözülmüş alanlar `.mat` olarak dışa aktarılabilir (isteğe bağlı olarak alt sistem başına ham bayt matrisleri).
- Örnek: `ornek/ornek_cerceve.xlsx` + `ornek/ornek_veri.bin` (sentetik; `python3 test/make_sample.py ornek` ile yeniden üretilir).

## UNV (dataset 58) ve profil karşılaştırma

- `.unv` dosyası `Dosya aç…` ile (veya sürükleyerek) açılır; kanal sayısı dosyadan okunur. Kompleks kanallar Genlik / Faz / Re / Im olarak gelir. Spektrum görünümünde çizilir, lejantta PSD kanalları için Grms gösterilir.
- `Kanal tablosu…` meta veriyi listeler; `Excel'e aktar` eski dönüştürücü betiklerdeki gibi `Kanal Bilgileri` + `Veri` sayfalarını yazar.
- `UNV / Profil` sekmesinde profil (frekans–seviye noktaları, log-log doğrusal, ± dB tolerans) girilir, spektrum grafiğine eklenir ve ölçümlerle karşılaştırılır (Grms farkı, en büyük sapma, tolerans dışı yüzde). Profiller tarayıcı deposunda saklanır.
- Örnek (sentetik): `ornek/ornek.unv`.

## Test seviyesi ve akustik otomatik temizleme

- **Test seviyesi (Analiz sekmesi):** titreşim izinde −9/−6/−3/0 dB gibi seviye platolarını otomatik bulur (pencere RMS'i, adıma yuvarlama), zaman grafiğini boyar, "Seviye başına spektrum" her plato için PSD çizer. Referans (0 dB) en yüksek seviye ya da seçilen profilin Grms'idir. Profille karşılaştırmada seviye otomatik tespit edilip profil o seviyeye kaydırılır.
- **Akustik → Otomatik temizle:** DC/eğilim, şebeke (50/60 Hz) ya da arka planda sürekli duran başka bir tonal parazit (harmonikleriyle), düşük frekans gürültüsü, tık/pop ve gürültü profilini kendisi bulur; sessiz bölüm yoksa gürültü tabanını minimum istatistikle tahmin eder; temiz kanalı ekler, önce/sonra spektrumunu çizer ve ölçülen etkiyi (RMS, gürültü tabanı, uğultu tepesi) yazar.


## Arayüz (UX) güncellemesi
- **Grafik üstü kontroller:** her alt grafikte üzerine gelince çıkan düğmeler (kaldır, boşalt, yukarı/aşağı, yüksekliği büyüt, üsttekiyle birleştir); alt grafik ayırıcısını sürükleyerek yükseklik ayarı (çift tık: eşitle).
- **Etkileşimli lejant:** tık = göster/gizle, ✕ = kaldır, sağ tık = renk/kalınlık/taşı, sürükle = başka alt grafiğe taşı. Her kaldırma/taşıma sonrası “Geri al” düğmeli bildirim.
- **Aynı grafiğe ekleme:** ağaçta her satırda iki düğme (yeni alt grafik / aktif grafiğe), sürüklerken “Bu grafiğe ekle” ve “Yeni alt grafik” bölgeleri, Shift+çift tık, Ayarlar’dan çift tık tercihi.
- Ikon seti, Aç/Ayarlar menüleri, karşılama ekranı, tek satır sekmeler, katlanabilir kartlar, klavye gezinme, `?` kısayol listesi.

## Yeni: grafikten spektrum, SVG/PNG, formüller, tablo içe aktarma
- Alt grafik düğme şeridi ve lejant sağ tık menüsünden doğrudan **Spektrum** ve **Spektrogram** hesaplanır.
- **PNG ve SVG (vektör)** kaydı zaman, spektrum, spektrogram ve dağılım görünümleri için (görünüm çubuğundaki *Dışa aktar ▾* ve Çıktı sekmesi).
- Sol panel sayfa boyunda kalır; her dosya açılır/kapanır menüdür. Tür süzgeçleri yalnız ikondur.
- **Formül** sekmesi (eski İfade): hızlı hesaplar (integral, ikinci integral, türev, kayan RMS/ort/std/maks/min/medyan, z-skoru, normalize, kırp, DC/doğrusal/polinom eğilim çıkar, süzgeçler, zarf, seyreltme…), iki kanal işlemleri (A±B, A·B, A/B, bileşke, açı, korelasyon, kovaryans) ve skaler ölçüler (RMS, ort, std, tepe faktörü, basıklık, çarpıklık, yüzdelik…).
- **CSV / Excel (.xlsx)** içe aktarma: sütun türü, birim ve zaman sütunu seçimi. Veri **zaman serisi** (Zaman grafiği) ya da **özellik / regresyon** (Dağılım görünümü: nokta/çizgi/histogram, doğrusal-polinom-üstel-güç-logaritmik uyum, R², artık grafiği, renk sütunu, korelasyon matrisi, sütun istatistikleri) olarak otomatik ayrılır; istenirse elle değiştirilir.

## Binary çerçeve şablonu
`sablon/MATView_Cerceve_Sablonu.xlsx` (üreten: `test/make_template.py`): Nasıl Kullanılır / Çerçeve (160×80 = 12.800 bayt) / Senaryo / Alanlar / Türler sayfaları. `sablon/sablon_deneme.bin` şablonla uyumlu sentetik deneme verisidir (gerçek veri değildir). Test: `test/pw_sablon.py`.
Yüzlerce MB'lık sentetik kayıtlar saniyeler içinde çözülür; çözülmüş alanların .mat çıktısı birkaç MB'tır.

Şablon sütun akışlıdır (80 satır × 160 sütun; 1. sütun = bayt 1-80). Alanlardaki `Periyot (kare)` / `Faz` sütunları karışık hızlı (4 ms / 8 ms) akışı destekler: çerçeve en hızlı alt sisteme göre tanımlanır, yavaş alanlar kendi zaman eksenleriyle okunur.

## Büyük binary dosyalar ve ek analizler
- 200 MB üstü binary dosyalar blok blok (File.slice) okunur; yalnız Alanlar sayfasında tanımlı alanlar çıkarılır (ham bayt kanalları yok). Birkaç GB'lık dosyalar düşük bellekle çözülür. Test: `test/pw_stream.py` (parçalı ve bütün okuma aynı sonucu verir).
- Analiz sekmesi: oktav/1/3 oktav bant seviyeleri (Z/A/C ağırlık, genel seviye), SRS (Smallwood, mutlak ivme, Q ve nokta/oktav ayarlı), iki kanallı FRF (H1/H2, faz, koherans). Çekirdek: `src/dsp.js`, arayüz: `src/app8.js`, testler: `test/t_an.js` (analitik doğrulamalar), `test/pw_an.py`.

## Rapor, harmonik imleç, WAV, bit akışı
- **Rapor** (Çıktı sekmesi / "Rapora ekle"): görünümleri, istatistik/veri özeti tablolarını ve notları toplar; kapak, özet+revizyon geçmişi+içindekiler, her sayfada üstte logo–rapor adı–dok no/tarih/proje no/revizyon, altta gizlilik derecesi ve "Sayfa x / N" olan A4 rapor üretir. Bilgiler üretmeden önce sorulur (kaydedilir; logo isteğe bağlı). Önizlemeden "Yazdır / PDF" veya HTML. Kod: `src/app9.js`, test: `test/pw_rep.py`, örnek çıktı: `sablon/ornek_rapor.pdf` (sentetik).
- **Harmonik/yan-band imleçleri**: Analiz sekmesi; spektrum görünümünde k×f0 ve ±m×aralık çizgileri (PNG/SVG'ye de girer).
- **WAV** (PCM 8/16/24/32, float 32/64, çok kanallı) açılır.
- **TDMS** (NI LabVIEW/DAQ) açılır: grup/kanal ağacı, `wf_increment` ve `wf_start_offset` ile zaman ekseni, birim, çok segmentli / interleaved / big-endian dosyalar, string ve zaman damgası özellikleri. DAQmx ham veri biçimi desteklenmez. Test: `test/make_tdms.py`, `test/t_tdms.js`.
- **Bit akışı alanı** (`ub`/`sb`, Bit="a-b"): bayt sınırına oturmayan paketli bit alanları için; şablonda örnek var.

## MAT dışa aktarma ve Word raporu
- **MAT**: soldaki ağaçta binary dosya adına / alt sisteme / kanala sağ tıklayın ya da Çıktı sekmesindeki "MAT dışa aktarma" kartını kullanın. Seçenekler: tek alt sistem (ham bayt matrisi uint8 kare×bayt + o alt sisteme ait çözülmüş alanlar, isteğe bağlı bayt aralığı "1-100, 250"), tüm binary tek .mat, her alt sistem ayrı .mat (tek .zip), seçilen kanallar (Ctrl/Shift ile) tek .mat. Büyük dosyada ham bayt parça parça okunur. Açık grafiğin CSV/MAT çıktısı Çıktı sekmesinde durur. Kod: `src/app10.js`, test: `test/pw_mat.py`.
- **Word**: rapor önizlemesindeki "Word (.docx) kaydet" (kapak, üst/alt bilgi ve sayfa no alanları, içindekiler, şekil/tablo/not). İçindekiler sayfa numaraları Word'de F9 ile güncellenir. Kod: `src/app11.js`, test: `test/pw_docx.py`.

## Rezonans analizi (Re/Im)
UNV sekmesi → "Rezonans analizi": kompleks FRF kanalının Re/Im değerlerinden |H| tepelerini (parabolik ara değer), yarı-güç bant genişliğinden sönümü (ζ, Q), tepedeki fazı ve Im tepe frekansını bulur; |H|/Faz/Re-Im grafiklerini Spektrum görünümüne, Nyquist'i Dağılım görünümüne çizer; tablo rapora eklenebilir veya kopyalanır. Sentetik örnek: `ornek/ornek_frf.unv` (`test/make_frf_unv.py`), testler: `test/t_an.js`, `test/pw_rez.py`.

## Sürüm 2.0 — test mühendisliği güncellemesi
Sağ paneldeki **Kalite · Test · Araçlar** sekmeleri ve **Çıktı ▸ Yöntem / Silme geçmişi** kartları eklendi.

- **Kalite**: kırpılma, sıçrama, kopma, sabit kanal, DC kayması taraması; kanal başına karar tablosu.
- **Güvenilir spektrum**: Welch (periyodik Hann; scipy/MATLAB `pwelch` ile 1e-15 uyumlu), ENBW, etkin ortalama sayısı, serbestlik derecesi, ki-kare güven aralığı.
- **Şartname uygunluğu** (Test): profil + tolerans şablonu (MIL-STD-810H Yöntem 514 ortalama/tek kanal, ISO, özel), faz/seviye tespiti, Grms ve ASD toleransı, ihlal bölgeleri, serbestlik derecesi uyarısı. Şablon değerleri yayımlanmış karşılaştırma tablolarından alınmıştır; **resmî şartnameyle doğrulayın** (SMC-S-016 şablonu yoktur, "özel" ile girin).
- **Kontrol / cevap**: kanal adları değiştiği için rolleri (kontrol, cevap) siz atarsınız; kontrol ortalaması/zarfı, transmisibilite (H1/H2), koherans.
- **Akustik bant tablosu** (OASPL + şartname), **şok analizi** (tepe, süre, ΔV, SRS, şekil uyumu), **termal analiz** (rampa hızı, kararlılık, profil sapması, zarf).
- **Araçlar**: ortak ızgaraya yeniden örnekleme, kanallar arası korelasyon/gecikme, olay/anomali listesi, tonal bileşenler, notlar.
- **Şablonlar ve toplu özet**: ayarlar + rol kalıpları şablon olarak kaydedilir/.json olarak taşınır; toplu özet açık tüm dosyalarda aynı analizi yapıp tek tabloda toplar (CSV/rapor).
- **İzlenebilirlik**: her işlem günlüğe yazılır; rapordaki "Yöntem" metni ve MAT çıktısındaki `MATView_islem_gunlugu` buradan üretilir. Silme geçmişi ve ham veri görünümü.
- **Altyapı**: DSP hesapları Web Worker'da (olmazsa ana iş parçacığı); hata günlüğü ve "tanı paketi" (veri içermez); `F1` yardım/kılavuz/sürüm/değişiklik; kısayollar (Ctrl+S/O/E, Ctrl+Shift+R, N).

### Yeni dosya biçimleri ve doğrulama durumu
| Biçim | Durum | Nasıl doğrulandı |
|---|---|---|
| TDMS (normal, çok segmentli, big-endian, string/olay) | sentetik | nptdms |
| TDMS **DAQmx** ham veri (format değiştiren / sayısal hat ölçekleyici) + NI ölçekleme (Linear, Polynomial, Table, Add/Subtract) | **yalnız sentetik** | nptdms'in test üreticisi + nptdms okuması ile birebir. RTD/Strain/Thermistor/Thermocouple ölçekleri desteklenmez (ham değer + uyarı) |
| MAT v5 **struct / cell / struct dizisi** (`S.alan`, `C{1}`, `T(2).v`) | **yalnız sentetik** | scipy.io.savemat |
| MAT v7.3 iç içe grup / cell / struct dizisi (başvurular) | **yalnız sentetik** | hdf5storage + elle h5py |
| **İkili UNV 58b** | **yalnız sentetik** | pyuff'un ikili yazıcısı (başlıktaki bayt sayısı hatalıysa kayıt 7'den hesaplanır) |
| **MDF4** (.mf4/.mdf; DT/DZ/DL/HL, sıkıştırılmış/transpoze, sıralı ve sırasız, doğrusal/rasyonel/tablo dönüşümü) | **yalnız sentetik** | asammdf (4.00/4.10/4.20 × 3 sıkıştırma)
| **MDF 3.x** (.mdf; sayısal kanallar, doğrusal / tablo / polinom / rasyonel dönüşüm) | **yalnız sentetik** | asammdf (3.00 / 3.30)
| MAT v7.3 hücre / yapı / karakter / mantıksal / **seyrek**, MAT v5 seyrek | **yalnız sentetik** | hdf5storage + h5py, scipy.io; sırasız kayıt-kimlikli dosya elle yazıldı. MDF3, VLSD/metin ve dizi/yapı kanalları desteklenmez |

Gerçek dosyada sorun görürseniz `F1 ▸ Sorun bildir` ile veri içermeyen tanı paketini kaydedebilirsiniz.

### Test
`bash test/run_tests.sh` — Node birim testleri (DSP, scipy doğrulaması, MAT/HDF5/UNV/TDMS/MDF ayrıştırıcıları) ve Playwright arayüz testleri. Sentetik dosyaları üretmek için `numpy scipy h5py hdf5storage nptdms pyuff asammdf pytest` gerekir (yalnız test için).

## Sürüm 2.1 — Telemetre çerçevesi (alt sistem sayfalı Excel)

Sol menüde **Binary dosya (Excel çerçeve)…** (ya da çerçeve `.xlsx` ile binary'yi birlikte sürükleyip bırakma). Her alt sistem ayrı bir sayfadır; ilk satır başlık: `Birim · Index · Değişken · Tip · Eleman Sayısı · Formül · Byte Endian · Bit Endian · Örnek Sayısı · Undersample Header · isUndersample` (başlık yazımı, tip büyük/küçük harfi, boşluklar önemsenmez).

| Alan | Anlamı |
|---|---|
| Index | Çerçevede bayt sırası (**Index tabanı** ayarı: 0 tabanlı varsayılan, 1 tabanlı seçilebilir). `auto` = önceki değişkenin bittiği yer. `11.3` = bayt 11, bit 3. `i=1:35, (i-1)*24+26` = tekrar: her tekrar ayrı değişken (`ad_1…ad_35`, adda `{i}` kullanılabilir; aralık `a:b`, `a:adım:b`, `[1 4 9]`). |
| Tip | UInt/Int 8–64 (uint12, int24 gibi herhangi bir bit genişliği, bit akışı olarak), BitN, bool, Single/Double, stream, bayt dizisi (kanal olmaz) |
| Eleman Sayısı | 2–8: ayrı kanallar (`ad_1…ad_N`); 8'den büyük: tek dalga kanalı |
| Örnek Sayısı | Sayı N: değişken N örnek tutar, yan yana. `B2`: **blok** — birimin satırları bir kez dizilir, blok B kez tekrarlanır (önce tüm değişkenlerin 1. örneği, sonra 2. örneği). "B örnekleme düzeni" ayarıyla "değişken ardışık" da seçilebilir. Zaman ekseni kare periyodu / örnek sayısı. |
| Formül | `X`/`x`; `^`, `sqrt`, `&`, `>>`, `if(L3%8 == 2) …` (koşulu sağlamayan örnekler atlanır, zaman ekseni boşluklu kalır). |
| Byte/Bit Endian | `big` = büyük uçlu (varsayılan küçük); bit akışı için MSB (varsayılan) / LSB |
| stream | Her karedeki Index'ten başlayan *Eleman Sayısı* baytlık yuvalar kareler boyunca art arda eklenir, *Undersample Header* (hex) aranır; paket (header + isUndersample=1 satırları) birkaç kareye yayılabilir. Paket içi indexler paketin başına göredir. Paketin zamanı, başladığı karedir. |

**Kalıcı işaretleme:** *Bu çerçeveyi kalıcı işaretle* kutusu çerçeveyi tarayıcıda saklar, sonraki açılışlarda otomatik yüklenir. **Çözme:** binary seçilir (kare periyodu varsayılan 10 ms, çerçeve 12.800 bayt), sonuç ana ekranda *alt sistem → değişken* ağacıdır. Tanımsız baytlar, okunamayan satırlar (geçersiz tip, bozuk formül, çerçeve dışı Index, bulunamayan akış başlığı) uyarı/hata olarak raporlanır; aynı baytları iki sayfa tanımlıyorsa (üst/alt sistem, reserved) bilgi olarak. `reserved/rezerve` adlı satırlar kanal olmaz. 700 MB üstü dosyalarda kanallar seçildikçe dosyadan okunur.

**Çerçeve düzeni (2.2):** *3. Çerçeve düzeni* bölümü: sütun × satır (varsayılan 160×80), *sütun öncelikli (transpoze)*, header (hex; başta/sonda; sıkı sync) ya da sabit boyut + *kayma*, kayıttaki toplam sütun ve atılacak sütunlar (1'den başlar). **Düzeni otomatik bul**, Excel'deki akış başlıklarının beklenen yuvalara oturduğu transpoze + kaymayı bulur (ilk 8 MB, oylama + doğrulama).
