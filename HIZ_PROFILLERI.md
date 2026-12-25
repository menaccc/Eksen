# Eksen 0.48.1 | Hız profilleri

Windows’ta ZIP’in tamamını çıkar, `Eksen_Dilimle.cmd` dosyasını aç. **Dilimleme → Hız profili** alanında önce **Dengeli · Orca** ile başla. Makine, takılı nozul ve makara ayarlarını kontrol et. Mod değiştirince aynı tablayı yeniden dilimle.

| Mod | Kullanım | Centauri Carbon PLA, 0,6 mm nozul ve 0,30 mm katman |
|---|---|---|
| Dengeli · Orca | İlk deneme için varsayılan. Dış duvar hızına, ivmeye ve debiye pay bırakır. | Dış 90, iç 127, dolgu 170, boş geçiş 400 mm/sn. Debi en çok 17,8 mm³/sn. |
| Verimli · Kısa yollar | Delik sırasını düzenler. İçte kalan dolu katmanlar için ayrı hız ve ivme kullanır. | Dış 120, iç 150, dolgu 200, boş geçiş 500 mm/sn. Debi en çok 21 mm³/sn. |
| Orca · Standart | Orca sistem profilinin hedef hızlarını kullanır. | Dış 120, iç 150, dolgu 200, boş geçiş 500 mm/sn. Debi en çok 21 mm³/sn. |
| Eksen 0.47 · Yavaş | Önceki yol sırasını ve hızları yeni süre hesabıyla denemek için. | Dış 32, iç 42, dolgu 52, boş geçiş 100 mm/sn. Debi en çok 7,5 mm³/sn. |

**Debi sınırı** başlığını açınca kaynak filament ve işlem profili görünür. 0 otomatik seçimi kullanır. Daha düşük bir değer girmek tüm model ekstrüzyonlarına ve temizleme çizgisine üst sınır koyar. Daha yüksek bir giriş profil sınırını aşamaz. Orijinal malzeme veya sıcaklık farklıysa kendi makaranın doğrulanmış debisini kullan. [OrcaSlicer debi kalibrasyonu](https://www.orcaslicer.com/wiki/calibration/volumetric_speed_calib)

Gösterilen hızlar hedef değerdir. Örneğin 0,6 mm nozul, 0,30 mm katman ve 0,65 mm çizgi genişliğinde Eksen’in hesaba kattığı kesit yaklaşık 0,1757 mm² olur. 21 mm³/sn sınırı 200 mm/sn hedefli dolguyu yaklaşık 119,5 mm/sn ile sınırlar. Küçük delikler, köprüler ve kısa katmanlar daha yavaş basılabilir.

## Hareket planı

- Eksen aynı deliğin duvarlarını peş peşe çizer. Çevreler ayrılırsa veya eşleştirme belirsizse eski sıraya döner. Dolgu çizgilerini yeniden sıralarken boş mesafe ile uzun geçiş sayısını karşılaştırır.
- Aynı bölgede kalan kısa geçişlerde gereksiz geri çekmeyi ve Z kaldırmayı azaltır. Katman geçişlerinde ve uzun boşluklarda bu hareketleri korur.
- PLA destek çatısı ve ilk köprü hatları en çok 22 mm/sn ile basılır. “Daha düzgün alt yüzey” düğmesi 0,20 mm katmanı seçer. Boşluk katman adımına uyar.
- Kısa katmanlar için fan ve baskı hızı ayarlanır. Minimum hıza ulaşıldığında nozul parça üzerinde bekletilmez. [OrcaSlicer katman soğutması](https://www.orcaslicer.com/wiki/material_settings/cooling/material_cooling)
- **Önizle → Süre ve hareketler** bölümünde hazırlık, baskı, boş hareket ve geri çekme sayısı yer alır. Soğutma yavaşlaması baskıya dahildir. Hareket modeli ivmeyi ve virajları hesaba katar. Hazırlık için 140 saniye ayrılır. Çok düşük elle girilen debilerde uzayan temizleme süresi de eklenir.

## Baskı yönü ve Verimli modu

**Yerleşim → En hızlı yönü bul** altı ana yönü seçili hız, nozul, duvar sayısı ve dolgu ayarlarıyla dilimler. Tabla dışına taşan ve yetersiz tabla teması olan yönleri eler. Destek kapalıysa destek uyarısı veren yönleri de eler. Destek açık olduğunda her çıkıntının gerçekten desteklendiğini ve modelin yeterli dayanımı koruduğunu önizlemede kontrol et. Tarama 90 saniyede durabilir. Sonuç yalnızca tamamlanan adayları kapsar. Seçimi kabul etmek için **Yönü uygula** ve ardından **Tablayı dilimle** düğmelerine bas.

**Verimli** mod, küçük yuvarlak deliklerin iç çevrelerinde hız sınırını yarıçapa ve ivmeye göre hesaplar. Centauri Carbon’da uygun iç duvarları 0,010 mm, gyroid dolgusunu 0,025 mm yol toleransı içinde G2/G3 yaylarına çevirebilir. Dış duvar ve köprüler bu dönüşümün dışındadır. Makinen yay komutlarını desteklemiyorsa Dengeli veya Orca Standart kullan. P1S doğrusal hareket kullanır. İnce dikdörtgen kesitlerde kalan tek hatlık orta boşluk yeni profillerde uygun genişlikte dolgu alır.

## OrcaSlicer 2.4.2 ile 0.48.1 karşılaştırması

Centauri Carbon ve PLA ile üç duvar, %15 gyroid iç dolgu, tek kopya ve kenar şeridi kapalı. Ters L braketinde normal destek her iki yönde de açık. Karşılaştırma 21 mm³/sn debi tavanı, aynı çizgi genişliği, katman, üst ve alt kabuk sayısı ile yapıldı. Orca kendi destek katman aralığını seçebiliyor. Destekli brakette Orca 107, Eksen 78 baskı düzlemi oluşturdu. Parça katman sayısı her ikisinde 78. İki motorun ürettiği malzeme miktarları ve destek yolları farklıdır.

| Numune | Nozul / katman | Orca tahmini | Eksen Verimli tahmini | Orca / Eksen gramajı |
|---|---|---|---|---|
| Ters L braket, çıkıntı üstte | 0,6 / 0,20 mm | 9 dk 18 sn | 11 dk 59 sn | 5,32 / 5,33 g |
| Ters L braket, geniş yüzey tablaya dönük | 0,6 / 0,20 mm | 8 dk 15 sn | 8 dk 40 sn | 3,01 / 2,87 g |
| 60 × 40 × 8 mm plaka, dört Ø5 delik | 0,4 / 0,20 mm | 19 dk 23 sn | 17 dk 17 sn | 9,69 / 9,49 g |
| 180 × 28 × 9 mm ray | 0,6 / 0,30 mm | 22 dk 12 sn | 21 dk 26 sn | 23,61 / 23,21 g |

Eksen ve Orca hazırlık süresini farklı hesaplar. İkinci karşılaştırma aynı hareket modeliyle her iki G-code dosyasını ilk parça katmanından son baskı yoluna kadar inceler. Hazırlığı ve parkı dışarıda bırakır. İvme, yay, geri çekme ve eşzamanlı eksen hareketleri için aynı varsayımları kullanır. Köşe hızı referansı 5 mm/sn’dir.

| Numune | Orca hareketi | Eksen hareketi | Eksen süre farkı |
|---|---:|---:|---:|
| Ters L, çıkıntı üstte | 497,76 sn | 566,47 sn | %13,8 daha uzun |
| Ters L, çevrilmiş | 437,33 sn | 374,37 sn | %14,4 daha kısa |
| Delikli plaka | 947,20 sn | 875,07 sn | %7,6 daha kısa |
| Uzun ray | 1.216,45 sn | 1.136,12 sn | %6,6 daha kısa |

Bu sonuçlar yazılım tahminidir. Gerçek baskı süresi, yüzey ve dayanım doğrulanmadı. Özellikle yayların yazıcıda kaç harekete bölündüğü süreyi etkileyebilir. İki Centauri Carbon dosyasıyla ortak hesabı tekrarlamak için `python tools/compare_print48.py orca.gcode eksen.gcode` çalıştır. Araç, mutlak XYZ ve bağıl E içeren, test edilen katman işaretlerine sahip bu iki G-code türünü okur. Negatif yüzde Eksen süresinin daha kısa olduğunu gösterir.

## Kaynak ve sınırlar

[OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) 2.4.2 Windows kurulumunun sistem profilleri kullanıldı. Kaynaklar `resources/profiles/Elegoo` (02.04.00.06) ve `resources/profiles/BBL` (02.01.00.19). Eksen’in aktarıcısı, kalıtım zincirini çözüp makineyle uyumluluğu denetler. Yalnızca profil adları ve sayısal ayarlar alınır. Kullanıcı profilleri, çalıştırılabilir komutlar ve yazıcı makroları aktarılmaz.

66 eşleşme, iki yazıcı, üç malzeme ve toplam 11 nozul/katman çiftini kapsar. Centauri Carbon için Elegoo PLA, PETG ve ABS profilleri, P1S için uyumlu X1C işlem profilleri ile Bambu PLA Basic, Generic PETG ve Generic ABS kullanılır. 0,6 mm nozul ve 0,20 mm katman için en yakın profil 0,18 mm'dir. Katman ve kesit hesabı seçilen 0,20 mm üzerinden yapılır.

Eksen kendi geometrisini, başlatma ve bitirme komutlarını, sıcaklıklarını ve destek planını kullanır. Orca Standart seçimiyle de iki programın yolları ve süreleri farklı olabilir. P1S desteği deneyseldir ve AMS içermez. Yeni hızlar bu makinelerde fiziksel olarak sınanmadı.

Yüklü OrcaSlicer profillerini paketle karşılaştırmak için Eksen klasöründe `python -B tools/import_orca48.py --check` çalıştır. Yeni bir aday tabloyu ayrı üretmek için `python -B tools/import_orca48.py --output aday.json` komutunu kullan. Kaynağı değiştirdiğinde profil adlarını ve sınırları doğrula.
