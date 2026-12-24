"""Edition 0.10. Capabilities and exact limitations in the interactive catalog."""
status = {
    "KAT-006": ("Var", "Başlangıç ve bitiş → Eğim. Dış konturla birlikte iç konturlara ters açı uygula. Eğim için kapalı kesit ve paralel başlangıç gerekir. Cidar, eğik bitiş ve ilişkili çoklu kesitlerle birleşmez."),
    "KAT-007": ("Var", "Ekstrüzyon → Başlangıç ve bitiş → Kontur seç. İstediğin çevrimleri etkinleştir. İç içe sınırlar sırayla boşluk ve ada oluşturur. Ayrı adalar eklemede veya kesmede tek nihai katı bırakmalı. İlişkili çoklu eskizlerde ayrı seçim yapılamaz."),
    "KAT-011": ("Var", "Başlangıç ve bitiş → Başlangıç. Düz veya eğik yüz ve kayıtlı düzlem seç. Eğik başlangıç tek yönlü mesafe, tümünden geç ve yüz hedefleriyle kullanılabilir. Kayıtlı düzlemlerden o andaki koordinatlar alınır."),
    "KAT-012": ("Var", "Başlangıç → Köşe. Gerçek katı köşesini eksen üzerine izdüşür. Bağlantı açıkken köşeyi her hesaplamada günceller. Yüz ve köşe sayısı ya da köşenin sınırdaki yeri değişirse tekrar seç."),
    "KAT-018": ("Var", "Bitiş → Yüze veya köşeye kadar. Gerçek köşenin eksen üzerindeki konumunu kullan. Bağlantıyı kaldırarak sabit bir bitiş de kaydedebilirsin."),
    "KAT-019": ("Kısmi", "Bitiş → Yüze veya köşeye kadar. Paralel veya eğik düz yüze bağla. Yeniden hesaplamada yüzün konumunu izler. Eğrisel hedef desteklenmiyor."),
    "KAT-020": ("Kısmi", "Bitiş → Yüzeyden ofsetli. Bağlı düz hedefin normali boyunca pozitif mesafe önce, negatif mesafe sonra durur. Eğrisel yüzey yok."),
    "KAT-026": ("Var", "Döndürme → Dönüş ekseni. Yatay, düşey veya iki nokta seç. Yardımcı çizgi veya merkez çizgisinin uçlarını da alabilirsin. Uçlar kopyalanır. Çizgiyle otomatik bağ kurulmaz."),
    "DET-002": ("Kısmi", "Gelişmiş → Delik sihirbazı. Özel çaplar ve düzenlenebilir şablonlarla delik aç."),
    "DET-003": ("Kısmi", "Delik sihirbazı → Daire → Delik çapı. Geçiş çapını elle gir. Standart ölçü tablosu bu dağıtıma dahil değil."),
    "DET-012": ("Var", "Delik sihirbazı → Kademeli → Tek unsur. Daire veya düz yuva için iki omuz ve ana delik oluştur. Başlangıç ve bitiş menüsünden kademe çap ve derinliklerini düzenle veya kademeleri kaldır. Matkap uçlu delikler ayrı kesimler olarak kaydedilir.")
}
