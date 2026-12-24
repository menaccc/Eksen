# Eksen'e katkıda bulunma

Hata bildirimleri ve öneriler için [Issues](https://github.com/menaccc/Eksen/issues) bölümünü kullanabilirsin. Kod katkısı göndermeden önce kapsamını proje sahibiyle görüş. [Kullanım lisansı](LICENSE) kapsamında kendi yaptığın değişiklikleri başkalarına dağıtmak için önceden yazılı izin gerekir.

Bir değişikliği küçük bir örnek üzerinden anlat. Hata bildiriminde işletim sistemi, FreeCAD sürümü, izlenen adımlar, beklenen sonuç ve gözlenen sonuç yer alsın. Bir düzeltme gönderirken aynı davranışı kapsayan bir test ekle.

## Kaynak yapısı

| Konum | Sorumluluk |
| --- | --- |
| `server.py` | Yerel HTTP sunucusu, FreeCAD ortamı ve istek yönlendirme |
| `cad.py`, `parts.py`, `assembly.py` | Model oluşturma, özellikler ve montajlar |
| `exchange.py`, `steptransport45.py`, `stepio.py` | STEP okuma, ayrı işlem ve önizleme |
| `cam.py`, `blank44.py`, `cnc43.py` | Takım yolu, kütük ve yerel dosya aktarımı |
| `ui/` | Tarayıcı arayüzü, çizim ve görselleştirme |
| `launcher/` | İsteğe bağlı Windows başlatıcısının C# kaynağı |
| `samples/`, `Ornekler_042/` | Deneme parçaları ve montajları |
| `tests/` | Testler ve geçmiş sürümlerin senaryoları |

## Testler

**Arayüz** — Node.js 24 ile depo kökünde çalıştır.

```sh
node tools/test-ui.cjs
```

Bu komut tarayıcı betiklerinin birleşik sözdizimini denetler, ardından Node testlerini çalıştırır. Eski tarayıcı senaryoları ayrıca Playwright, belirli çalıştırıcılar veya giriş dosyaları gerektirebilir.

**FreeCAD** — Örnek PowerShell komutunda yolu kendi kurulumuna göre değiştir.

```powershell
$env:EKSEN_FREECAD_BIN = 'C:\Program Files\FreeCAD 26.3\bin'
$env:PATH = "$env:EKSEN_FREECAD_BIN;$env:PATH"
& "$env:EKSEN_FREECAD_BIN\python.exe" -B -s .\tools\test-freecad.py
```

Bu seçki STEP, yerel dosyalar, CAM kütüğü ve EdingCNC çıktılarını sınar. Boyut sınırının geri gelmediğini kontrol etmek için komuttan önce `$env:EKSEN_TEST_513M = '1'` ayarla. Bu test boşlukla genişletilmiş basit geometri kullanır. Geçici klasörde en az 514 MiB boş alan gerekir.

**Başlatıcı** — Windows'ta .NET Framework 4.x C# derleyicisi varsa `.\build-launcher.cmd` çalıştır. `Eksen.exe` yerel bir derleme çıktısıdır. Kaynak depoya ekleme.

## Kontrol listesi

- Eksen'in normal açılışını ve değiştirdiğin işlemi örnek bir parçayla dene.
- STEP değişikliklerinde birden fazla örneğin konum ve birimlerini koruduğunu doğrula.
- CAM testlerinde örnek veriler ve geçici çıktı klasörleri kullan. Gerçek bir tezgâha komut gönderme.
- Kamuya açık örnekler için kendi oluşturduğun basit geometriyi kullan. Müşteri modellerini, kişisel dizinleri ve giriş bilgilerini ekleme.
- Arayüzdeki işlev listesini değiştirirken `KAPSAM.md` ve ilgili `status_*.py` kaydını güncelle. `python make_catalog.py` ile üretilen değişiklikleri gözden geçir.
