# Eksen CAD/CAM

**0.48.1 Beta** · [English](README.en.md) · [Kullanım kılavuzu](BASLA.txt) · [Katkıda bulun](CONTRIBUTING.md)

Eksen, FreeCAD'in geometri ve CAM modülleriyle çalışan Türkçe bir CAD/CAM uygulaması. Bir yüzeye eskiz çizebilir, parçaya katı unsurlar ekleyebilir, montajı inceleyebilir ve tanımladığın kütükten takım yolu taslağı oluşturabilirsin.

Arayüz, bilgisayarında çalışan Python sunucusuna bağlanır. Sunucu yalnızca `127.0.0.1` üzerinden dinler. Temel çalışma akışı hesap veya bulut hizmeti gerektirmez.

**Kişisel ve şirket içi kullanım ücretsizdir.** Eksen ile tasarladığın parçaları ve çizimleri satabilirsin. Yazılımı başkalarına dağıtmak, satmak veya hizmet olarak sunmak için [önceden yazılı izin](#lisans) gerekir.

## Ekran görüntüleri

**Parça tasarımı** · Yatak plakasının ölçüleri, model ağacı ve plaka ayarları. Görüntüleri büyütmek için üzerlerine tıkla.

[![Eksen’de 144 × 96 × 16 mm yatak plakası, dört cep ve beş delik](docs/screenshots/part.png)](docs/screenshots/part.png)

| Montaj | Teknik resim | CAM |
| :---: | :---: | :---: |
| [![Flanş ve dairesel dizilmiş sekiz pim](docs/screenshots/assembly.png)](docs/screenshots/assembly.png) | [![Bağlantı plakasının dört görünüşü ve ölçüleri](docs/screenshots/drawing.png)](docs/screenshots/drawing.png) | [![Alüminyum kütük üzerinde alın frezeleme takım yolu](docs/screenshots/cam.png)](docs/screenshots/cam.png) |

## İlk çalıştırma

Windows 11 x64 üzerinde FreeCAD 26.3.0 ile test edildi.

1. [FreeCAD](https://www.freecad.org/downloads.php) kurulumunda Python, Part, Sketcher ve CAM modüllerinin bulunduğunu kontrol et.
2. Kaynak arşivini bir klasöre çıkar. `Eksen.cmd` dosyasını çalıştır. FreeCAD otomatik bulunamazsa `FreeCAD.exe` yolunu gir.
3. İlk denemede `Eksen_Kutuk.cmd` ile örnek plakayı aç. **CAM → Kütük ekle** üzerinden 110 × 70 × 8 mm parçanın etrafındaki 130 × 88 × 10 mm kütüğü incele.
4. Düzenlenebilir çalışmanı `Ctrl+S` ile `.eksen` olarak kaydet. Oturumu kapatmak için pencereyi kapatıp terminalde `Ctrl+C` kullan.

İsteğe bağlı Windows başlatıcısını `build-launcher.cmd` ile derleyebilirsin. Oluşan `Eksen.exe` dosyası uygulama klasöründe kalmalı. Linux için FreeCAD modüllerini yükleyebilen Python ortamında `sh Eksen.sh` komutu bulunuyor. Bu sürümün Linux kurulumu ayrıca doğrulanmadı.

## 3B baskı ve dilimleme

Eksen 0.48.1 modeli kendi içinde dilimler. Ayrı bir dilimleyici kurman gerekmez. **NumPy ve Shapely 2**, Eksen’in kullandığı FreeCAD Python ortamında bulunmalı. Bu paketler eksikse yerleşimi yine de STL olarak kaydedebilirsin.

**Dilimleme → Hız profili** altında Dengeli, Verimli, Orca Standart ve Eksen 0.47 seçenekleri var. Dengeli, OrcaSlicer 2.4.2'nin sayısal hız ve debi ayarlarına pay bırakır. **Verimli · Kısa yollar** seçeneğini ve **En hızlı yönü bul** düğmesini deneyebilirsin. 0,6 mm nozulda 0,20 mm katman için hızlar 0,18 mm profilinden alınır, katman 0,20 mm kalır. Kaynak, ayarlar ve karşılaştırmalar için [Hız profilleri](HIZ_PROFILLERI.md) bölümüne bak.

1. Windows’ta örnek flanşı `Eksen_Dilimle.cmd` ile aç. Kendi parçan için **Dilimleme** sekmesine geç veya **STL aç** düğmesini kullan. Yerleşim CAD modelini değiştirmez.
2. Yazıcıyı, takılı nozulu (0,4 ya da 0,6 mm) ve filamenti (PLA, PETG veya ABS) seç. Örnek, ELEGOO Centauri Carbon, 0,6 mm nozul ve PLA ile açılır. İki yazıcı profili de dokulu PEI tabla kullanır.
3. Yönü, ölçeği, adedi ve aralığı ayarla. **Shift + tık** ile grubun merkezini taşı. Çizgili köşe yazıcının ayırdığı alandır.
4. **Tablayı dilimle** düğmesine bas. **Önizle** ekranında ilk katmanı, ince duvarları, köprüleri ve destekleri katman katman incele. **Yalnız destek** ile sadece destek yollarını göster. Bu düğme, destek üretilen işlerde görünür. Sağdaki süre ve filament tüketimi tahminidir.
5. G-code veya dilimlenmiş `.gcode.3mf` dosyasını kaydet. Eksen yazıcıya iş göndermez. 3MF paketi modeli ve G-code’u içerir. Üreticiye özgü işlevler için uyumluluk garantisi yoktur.

**Bambu Lab P1S profili deneyseldir.** Fiziksel yazıcıda doğrulanmadı. Temiz bir nozul ve harici makaradan nozula kadar yüklenmiş filament gerektirir. AMS desteklenmez.

**Destekler yalnızca tabladan başlar.** Normal mod sütunlar, ağaç modu dallar oluşturur. Ağaç modunda geniş bölgeler için sütunlar kullanılır. Nozuldan dar ayrıntılar kaybolabilir. Baskıdan önce profil uyarılarını ve gerçek makinenin ayarlarını kontrol et.

**PLA ile destekli baskı.** Normal ve ağaç modlarında Eksen, yeterli yükseklik varsa en az üç katmanlı, %100 dolu bir destek çatısı oluşturur. Çatı üzerindeki ilk parça katmanının dolgu çizgileri son çatı katmanının çizgilerine diktir. Eksen bu ilk katmanda çıkıntı bölgesindeki hızı 22 mm/s ile sınırlar. 0,6 mm nozulu seçtikten sonra **Katman** menüsünden **0,20 mm** seçersen düşey boşluk da 0,20 mm olur. Varsayılan 0,30 mm ayarında boşluk 0,30 mm kalır. Daha küçük boşluk desteği sökmeyi zorlaştırabilir. Önce küçük bir numune bas.

Tek tablaya tek filamentle aynı modelden en fazla 16 adet yerleştirebilirsin. STL giriş sınırı 64 MiB, kopyalar dahil üçgen sınırı 200.000 ve G-code sınırı 120 MiB’dir. Ayrıntılar için [kılavuza](BASLA.txt) bak.

## Neler yapılabilir?

| Alan | Örnek işlem |
| --- | --- |
| Parça | Yüzeye dik eskiz aç, ölçülendir, katı ekle veya kes. |
| Montaj | Bileşenleri yerleştir, yüzey ilişkilerini düzenle ve patlatılmış görünümü incele. |
| Teknik resim | Etkin parçadan görünüş oluştur ve ölçülendir. |
| Dilimleme | Modeli tablaya yerleştir, katmanları incele ve baskı dosyanı kaydet. |
| STEP | Büyük montajı tara, bir katıyı ayır ve dünya koordinatlarını koruyarak yeni sekmede aç. |
| CAM | Kütük türünü, malzemesini ve paylarını belirle. Takım yolunu ve kalan malzeme tahminini incele. |
| CNC | Denetleyici profili seç ve taslak çıktıyı yerel klasöre, USB'ye veya bağlı bir ağ klasörüne aktar. |

## Sınırlar

- STEP ve STP için sabit giriş boyutu sınırı yok. 32 MiB ve üzerinde Eksen kaynağı geçici diske yazar ve ayrı bir FreeCAD işlemi çalıştırır. Boş disk alanı ve RAM açılabilecek modeli etkiler.
- Karmaşık montajlar **WebGL 2 önizlemesine** geçer. Üst sınırlar 25.000 bileşen ve 5 milyon üçgendir. Uygun bir katı seçildiğinde özgün STEP yeniden okunur. Tüm montajın bir kerede düzenlenebilmesi garanti edilmez.
- 128 MiB üzerindeki özgün STEP, proje ZIP'ine eklenmez. Kaynak dosyayı ayrıca sakla. Dış dosyalara bağlı STEP montajını tek dosya olarak dışa aktar.
- Bu dağıtım delik çapı için elle giriş ve özel şablonlar sunar. ISO 273 ölçü tablosunu içermez.
- Gelişmiş CAM işlemleri FreeCAD'in Python ortamında NumPy, Shapely 2 ve OpenCAMLib kullanır.

**CNC çıktıları taslaktır.** Katalogdaki bir profil tezgâh doğrulaması anlamına gelmez. Kodu hedef denetleyici, sıfır noktaları, takım, bağlama ve hareket sınırları açısından doğrulamadan tezgâhta çalıştırma. [CNC kapsamı](CNC_UYUM.md)

## Geliştirme

[Kaynak yapısı ve testler](CONTRIBUTING.md) · [İşlev takip listesi](KAPSAM.md) · [Güvenlik](SECURITY.md)

## Eksen'e destek ol

Eksen atölyende işini kolaylaştırdıysa geliştirilmesine gönüllü bir bağışla destek olabilirsin. [Destek için proje sahibiyle iletişime geç](https://github.com/menaccc/Eksen/issues/new?title=Eksen%20destek%20talebi). Bu sayfa herkese açıktır. Kişisel bilgilerini veya ödeme bilgilerini yazma.

Bağış tamamen isteğe bağlıdır ve ek lisans hakkı sağlamaz.

## Lisans

[Eksen CAD/CAM Kullanım Lisansı 1.0](LICENSE) kapsamında kaynak kodunu inceleyebilir, kendi kullanımın için uyarlayabilir ve işletmende kullanabilirsin. Kaynak kodu herkese açıktır ve yeniden dağıtım kısıtlıdır.

| Yapmak istediğin işlem | Koşul |
| --- | --- |
| Müşteriye ücret karşılığı tasarım yapmak, çizim, model, CNC programı veya üretilmiş parça satmak | Serbest. Eksen için satış payı ödemezsin. |
| Birine Eksen'i önermek | Bu deponun bağlantısını paylaşabilirsin. |
| Eksen'i, değiştirilmiş bir sürümünü veya kodunun önemli bir kısmını satmak, başka ürüne ekleyerek dağıtmak ya da ücretsiz paylaşmak | Önceden yazılı izin gerekir. |
| Üçüncü kişilere tarayıcı, API veya uzak masaüstü üzerinden Eksen kullandıran bir hizmet sunmak | Önceden yazılı izin gerekir. |

[Yazılı izin talebi oluştur](https://github.com/menaccc/Eksen/issues/new?title=Eksen%20lisans%20izni). Talebinde kullanım amacını kısaca anlat. Talep oluşturmak tek başına izin vermez. GitHub içindeki görüntüleme ve çatallama işlemlerinde platformun koşulları geçerlidir.

Yazı tipleri ve harici bağımlılıklar kendi lisanslarına tabidir. [Üçüncü taraf bildirimleri](THIRD_PARTY_NOTICES.md)
