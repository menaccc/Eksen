# Eksen 0.48.1 Beta | CNC çıktı kapsamı

Bu sürümün çıktıları **taslaktır**. Eksen, seçtiğin klasöre program dosyası
yazar. Kontrolcüye başlatma komutu göndermez. Dosya eşleşmesi yalnızca
aktarılan baytların CAM çıktısıyla aynı olduğunu gösterir.

## 0.44 ile gelen ham kütük

CAM → Kütük ekle ekranında blok veya Z eksenli silindir tanımlanır. X ve Y,
kütük merkezinin G54’e göre konumudur. G54, bitmiş parçanın üst yüzey merkezinde
kalır. Kütüğün üst yüzü Z = üst pay, alt yüzü Z = üst pay − kalınlık düzlemidir.
Malzeme ve isteğe bağlı yoğunluk projede saklanır. Kütle yaklaşık bir değerdir.
Takım, devir ve ilerleme seçimini operatör yapar.

- Plaka ve diskte pozitif üst pay için planın ilk adımı alın frezelemedir.
  Tek başına dış kontur veya delme programı, üst payın önceden alındığını varsayar.
  Dış kontur çevredeki bütün malzemeyi boşaltmaz. Alt pay için ayrı bağlama gerekir.
- Katı parçalarda uygunluk kontrolü işleme yönündeki sınır kutusunu kullanır.
  Silindire gerçekte sığan bazı düzensiz katılarda bu kontrol daha büyük çap isteyebilir.
  Katmanlı kaba işlemede kütüğün üst ve yan payları kullanılır.
- Stok kontrolü üst yüzeyi örnekler. Kapalı boşluklar ve alttan işlemler bu haritada
  temsil edilmez. Tutucu ve bağlama kontrolleri fiziksel denemenin yerini tutmaz.
- Kütük değişince kayıtlı plan yeniden doğrulanır. FreeCAD + CAM çıktısında ham
  katı, ağaçta “Ham kütük · G54” adıyla başlangıçta gizlidir. Tasarım geometrisi korunur.

## 0.43.2 ile gelen EdingCNC profilleri

**CAM → Tezgâh seç** ekranında kontrolcü listesinden **EdingCNC**’yi seç.
Arama alanı `EdingCNC`, `edinc cnc`, `USBCNC` ve kart modelini kabul eder.
**Eksen_EdingCNC.cmd** yeni bir plaka ile filtrelenmiş listeyi açar.

On kontrolcü profili aynı metrik XYZ freze çıktısını kullanır. Her profil
kart modelini kaydeder. G54 iş sıfırına göre kullanılabilir alt ve üst
eksen sınırlarını, devir ve ilerlemeyi, tutucuyu ve takım çıkıntısını
tezgâhın gerçek yapılandırmasından gir. Bu profillerde katalogdan otomatik
hareket mesafesi hesaplanmaz. Kartı bilinmeyen bir kurulum için
**Tezgâh ve bağlama → NC taslak biçimi → EdingCNC** kullanılabilir.

| Kontrolcü | Kapsam |
|---|---|
| [CNC530, CNC720, CNC760, iCNC600](https://edingcnc.com/products-comparison/) | XYZ frezeleme |
| [CNC310](https://edingcnc.com/product/cnc310/) ve [CNC310 mk2](https://edingcnc.com/product/cnc310-mk2/) | Full lisans için. Starter sürümünde 3B işleme yoktur. |
| [CPU5A3](https://edingcnc.com/product/cpu5a3/), [CPU5A4, CPU5A4E](https://docs.edingcnc.com/cpu5a4/) ve [CPU5B](https://edingcnc.com/product/cpu5b/) | Önceki nesil kontrolcüler. Kurulu yazılım sürümünü doğrula. |

Beş tezgâh profili ayrıca katalog sınırlarını denetler. Ölçüler X × Y × Z
hareketleridir. İş sıfırı ve bağlamaya göre kullanılabilen aralık daralabilir.

| EdingCNC donanımlı tezgâh | Hareket (mm) | Sınırların kaynağı |
|---|---|---|
| [isel iCP 4030P](https://www.isel.com/en/products/icp-4030p) | 400 × 300 × 140 | Aksesuarlar takılmadan önceki hareket. Devir ve kesme ilerlemesini gir. |
| [Sorotec Compact-Line 0605 C5](https://www.sorotec.de/shop/Compact-Line-0605-Used-machine.html) | 620 × 510 × 140 | CNC720 ve Teknomotor ER20 takılı varyant. Üst devir 24.000 d/dk. |
| [XYZ Machinery V-Plus 1325](https://xyzcam.de/cnc-router-v-plus/?lang=en) | 1270 × 2540 × 203 | En çok 24.000 d/dk ve 20.000 mm/dk |
| [XYZ Machinery V-Plus 1530](https://xyzcam.de/cnc-router-v-plus/?lang=en) | 1524 × 3048 × 203 | En çok 24.000 d/dk ve 20.000 mm/dk |
| [XYZ Machinery V-Plus 2030](https://xyzcam.de/cnc-router-v-plus/?lang=en) | 2032 × 3048 × 203 | En çok 24.000 d/dk ve 20.000 mm/dk |

Eksen, [EdingCNC iş dosyasını](https://docs.edingcnc.com/faq/use-a-dxfdwgsvgstepstl-file)
ASCII ve CRLF satır sonlarıyla `.cnc` olarak kaydeder. Çıktı
[G21, G17, G90, G94, G40, G80, G54 ve G0/G1](https://docs.edingcnc.com/supported-g-code)
ile [M3, M5 ve M30](https://docs.edingcnc.com/supported-m-codes) kullanır.
Her dosyada tek takım vardır. Program numarası, otomatik takım değiştirme,
döner eksen hareketi ve takım boyu ayarlama komutları eklenmez.

Eksen her dosyadaki konum, ilerleme ve devir değerlerini hesaplanan yolla
karşılaştırır. Çıktı EdingCNC simülatöründe veya fiziksel tezgâhta denenmedi.
[EdingCNC’de dosyayı aç](https://docs.edingcnc.com/edingcnc-post-processor)
ve simülasyonda doğrula. G54 ile etkin ofsetleri, takım boyunu, ilk
yaklaşmayı ve bağlamayı kontrol et.

## 0.43.1 ile gelen .cnc tezgâhları

**CAM → Tezgâh seç → .cnc tezgâhları** yolunu izle veya arama alanına
`.cnc` yaz. **Eksen_CNC.cmd** aynı listeyi yeni bir plaka projesinde açar.
Bir satıra tıkla ve **Bu tezgâhı seç** ile bağlama ayarlarına geç.
İş parçası sıfırına göre hareket sınırlarını, tutucuyu ve kesme değerlerini
gir. **Kaydet ve denetle** ile yolu yeniden hesapla.

| Üreticinin model bilgisi | MASSO kontrolcülü seçenekler |
|---|---|
| [Sherline](https://www.sherline.com/product/accu-pro-vmc-ball-screw-mill-with-masso-touch-controller/) | Accu-Pro VMC, bağlama plakalı |
| [Onefinity](https://www.onefinitycnc.com/post/introducing-the-new-onefinity-elite-series-powered-by-masso) | ELITE Woodworker, Journeyman, Foreman, Z-20 |
| [Phantom](https://www.phantomcncsystems.com/cosmic) | Cosmic 4 × 4, 4 × 8 ve 5 × 10 ft |
| [CNC4newbie PRO](https://cnc4newbie.com/store/en/pro-60120rp-p119/) | PRO 60120RP |
| [CNC4newbie C4N48xx](https://cnc4newbie.com/store/en/c4n48xx-build-it-like-your-needs-p108/) | 50 × 26, 50 × 38 ve 50 × 50 inç |

[MASSO belgeleri](https://docs.masso.com.au/getting-started-guides/machining-with-masso/loading-and-running-g-code?ln=en)
F6 ekranında .cnc dosyalarının listelendiğini belirtir. Tezgâhta takılı
kontrolcüyü ayrıca doğrula. Bu 11 profil, Eksen'in ISO taslağını .cnc
uzantısıyla kaydeder. Satır sonu CRLF, program sonu M30'dur. Üretilen kod
fiziksel tezgâhta denenmedi. Programı tezgâhın gerçek yapılandırmasıyla
ve simülasyonda doğrula.

**Özel .cnc profili** ile kendi ISO ayarlarını tanımlayabilirsin.
Diğer profillerde uzantıyı elle değiştirmek kontrolcü dilini korur.
Bu seçenek tek başına tezgâhın .cnc kabul ettiğini göstermez.

## 0.43 ile .cnc aktarımı

**CAM → .cnc aktar** hesaplanan tek programı açar. Bu düğmeye G-code
önizlemesinden ve Dışa aktar menüsünden de erişebilirsin. **CAM → İşlem
planı → .cnc aktar** desteklenen plaka ve disklerin planındaki her işlemi
yeniden hesaplar. İşlemlerden biri denetimi geçemezse aktarım başlamaz.
3B katı işleme ekranında etkin operasyonu tek dosya olarak aktarabilirsin.

| Seçili profil | Aktarım |
|---|---|
| EdingCNC | Tek işlem, toplu aktarım ve ZIP içinde önizlemeyle aynı .cnc dosyası |
| Kütüphanedeki MASSO profilleri | Varsayılan .cnc uzantılı ISO taslağı |
| Özel ISO, GRBL, LinuxCNC, Mach3 Mill | Önizlemedeki G kodu, özgün satır sonları ve .cnc uzantısı |
| FANUC ISO Mill, Haas NGC Mill, kütüphanedeki FANUC ve Haas | Program numarasını ve kontrolcü biçimini koruyan .cnc dosyası |
| SINUMERIK, Heidenhain | G-code ekranında özgün .mpf, .H veya .h çıktısı |
| Genel | .cnc aktarımı için önce kontrolcü seç ve yolu denetle |

**Dosya adı.** Program O numarasıyla başlıyorsa Eksen bunu dosya adı olarak
önerir. Her satırın adı düzenlenebilir. 1–48 İngilizce harf, rakam, alt çizgi
ve tire kullanılabilir. Uzantı otomatik eklenir. Dosya adını değiştirmek NC
kodu içindeki program numarasını değiştirmez. Program numarasını değiştirmek
için tezgâh ayarını düzenleyip yolu yeniden hesapla.

**Hedef.** Klasör seç ile Windows’ta kullanılabilen bir USB sürücüsünü,
bağlı ağ sürücüsünü veya paylaşılan klasörü seç. Ağ paylaşımı için Windows
oturumunun klasöre erişimi olmalı. Eksen parola saklamaz. Sürücü kimliğinin
okunabilmesi, geçici dosya yazma, yeniden adlandırma, okuma ve silme izni
gerekir. Bağlantı veya yönlendirme içeren klasörler reddedilir. Hedef
projeye kaydedilmez. Tek programdaki İndir düğmesi tarayıcıya indirme
isteği gönderir. Doğrulamalı aktarım için Klasör seç düğmesini kullan.

**Doğrulama.** Önce tüm adlar çakışma açısından kontrol edilir. Her program
hedefte geçici dosyaya yazılır, okunup karşılaştırılır ve son adıyla tekrar
doğrulanır. Var olan dosyaların üzerine yazılmaz. Bağlantı kesilirse bazı
programlar aktarılmış olabilir. Bildirilen dosyaları ve hedefi kontrol et.
Yalnızca eksik programları yeniden aktar. USB’yi işlem bitince Windows’tan
güvenle çıkar. Kontrolcünün .cnc uzantısını ve seçili lehçeyi kabul ettiğini
ayrıca doğrula. Otomatik çalışan bir içe aktarma klasöründe deneme yapma.

**Deneme kapsamı.** Windows ve FreeCAD 26.3 ile gerçek yerel dosyalara
yazma ve geri okuma denendi. Arayüz testinde klasör seçimi otomatik
sağlandı. USB donanımı, ağ sunucusu ve fiziksel tezgâh denenmedi.

## 0.42 denetimleri

Tezgâh kütüphanesinde 35 model ve 49 model-kontrolcü eşleşmesi bulunur.
FANUC, Haas, Siemens ve Heidenhain kütüphane profilleriyle eski ISO
profillerinin biçimleri ayrıdır. Mevcut profili açınca seçili lehçeyi
ve tezgâh sınırlarını kontrol edin. Aşağıdaki tablo önceki ISO profillerini de kapsar.

FreeCAD üzerinden ikinci aktarımda doğrusal ilerlemeler için birim dönüşümü
düzeltildi. Önceden kaydedilen işler geriye dönük değişmez. Hızlı hareket
denetiminde tanımlı bağlama kutularına karşı olası ara güzergâhlar da hesaba
katılır. Bu yaklaşım belirsiz geçişleri reddedebilir.

3B kaba ve finiş işlemleri arasında üst yüzey yükseklik haritası aktarılır.
Sonuçlar yaklaşık malzeme miktarını gösterir. Harita tezgâh kinematiğini,
alttan kesimleri veya otomatik takım değiştirmeyi modellemez.

## Çıktı biçimleri

| Profil | Çıktı | Sınır |
|---|---|---|
| Haas NGC Mill | .nc, % ve O numarası, LF | Metrik doğrusal 3 eksen |
| FANUC ISO Mill | .nc, % ve O numarası, N blokları, CRLF | Metrik doğrusal 3 eksen; 0i / 30i ve OEM sürümleri ayrı doğrulanır |
| SINUMERIK ISO Mill | .mpf taslağı, program adı ve N blokları, LF | Yalnız önceden etkin ISO freze lehçesi; Siemens native modu değil |
| GRBL, LinuxCNC, Mach3 Mill, Özel ISO | 0.38 çıktıları | Sınırlar ve kullanım değişmedi |
| Heidenhain TNC 640 Klartext | .h taslağı | 3 eksen, tek takım; FreeCAD post bileşeni gerekir |
| 4–5 eksen, torna, mill-turn | Henüz yok | Yanlış lehçeyle dosya üretmeyin; G54 hareket CSV’si yalnız harici post işlemcisi için ara veridir |

**CAM → Tezgâh ve bağlama → NC taslak biçimi.** Yeni profillerde
kullanılmayan 1–7999 program numarası, konuma göre G54 eksen sınırları,
takım/tutucu ve bağlama değerleri girilir. Her iş dosyasında program
numarası artar; sınırı aşan arşiv iptal edilir. N numaralı taslaklar
99999 sınırını aştığında işlem bölünmeden çıktı verilmez.

Eksen her yeni taslağın hareketlerini, modlarını, koordinatlarını ve
ilerlemelerini yeniden çözümleyip kaynakla eşler. İşleme yolu ile
dosya zarfı ayrı tutulur. İlk gerçek yaklaşma, takım boyu telafisi,
bağlama ve makine gövdesi bu kontrolle doğrulanmaz. TNC taslağındaki açık takım çağrısı dışında otomatik takım değişimi,
tezgâh koordinatı hareketi, lehçe değiştirme veya OEM makrosu eklenmez.
Döner eksenlere veya tornaya G0/G1 format şablonuyla uyumluluk iddia edilmez.

## Heidenhain taslağı

FreeCAD içindeki heidenhain_post.py biçimleyicisini kullanır; tam FreeCAD
post işlemci akışını çağırmaz. Profil bir tek fiziksel takım tablosu numarası
ister. Farklı takım tipleri veya çapları ayrı planlanır. Hareketler mm cinsinden
mutlak, doğrusaldır. Parça sıfırı TNC preset tablosundan kurulmalıdır; yazılım
G54 satırı veya preset etkinleştirme komutu eklemez. FCStd dışa aktarımı
özgün CAM yolunu korur. Simülatör, makine kinematiği ve donanım onayı yoktur.
0.38/0.39 kayıtları değişmez. Dışa verilmiş .tezgah.json profilleri içe alınabilir.

## Evrensel uyumluluk yol haritası

- Freze: hedef kontrol modeli ve NC yazılım revizyonuyla simülatör doğrulaması.
- 3+2 ve eşzamanlı 5 eksen: kontrol lehçesine ek olarak eksen yerleşimi,
  döner hareket sınırları, işleme düzlemi ve TCP davranışı gerekir.
- Torna ve mill-turn: X/Z tornalama yolu, çap/radyüs modu, taret, canlı takım
  ve kanal eşzamanlaması ayrı CAM ve post işlemci gerektirir.
- Router, lazer, plazma ve su jeti: kendi takım/işlem modeli, kesim başlatma
  ve durdurma, enerji/akış ve tezgâh durumları gerekir. Freze çıktısı kullanılmaz.

## Bir tezgâhı destekli olarak listelemeden önce

Kontrolcü modeli/sürümü, makine modeli, takım boyu ve iş sıfırı yöntemi,
kurulum seçenekleri, iş mili/ilerleme limitleri ve tezgâhın kabul ettiği
örnek dosya alın. Yolu gerçek kontrolcünün simülatöründe doğrulamadan,
operatörün kabulü ve güvenli deneme prosedürü olmadan dosya çalıştırmayın.
Her kontrolcü + makine + sürüm kombinasyonunu ayrı işaretleyin.

Resmî kaynaklar:
- Haas NGC: https://www.haascnc.com/service/online-operator-manuals/mill-operator-s-manual/mill---basic-programming.html
- FANUC CNC Guide: https://www.fanucamerica.com/products/software/cnc/cnc-guide
- Siemens ISO Milling: https://cache.industry.siemens.com/dl/files/913/109813913/att_1116668/v1/ONE_iso_milling_progr_man_0722_en-US.pdf
- Heidenhain ISO ve Klartext kılavuzları: https://content.heidenhain.de/doku/tnc_guide/html/en/index/1242135142456/1242135142489/1532701326494/1532701326494.html
