# Eksen CAD/CAM

**0.45 Beta** · [English](README.en.md) · [Kullanım kılavuzu](BASLA.txt) · [Katkıda bulun](CONTRIBUTING.md)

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

## Neler yapılabilir?

| Alan | Örnek işlem |
| --- | --- |
| Parça | Yüzeye dik eskiz aç, ölçülendir, katı ekle veya kes. |
| Montaj | Bileşenleri yerleştir, yüzey ilişkilerini düzenle ve patlatılmış görünümü incele. |
| Teknik resim | Etkin parçadan görünüş oluştur ve ölçülendir. |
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
