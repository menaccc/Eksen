"""CAM queue functionality. No controller postprocessing or communication."""
status = {
    "CAM-005": ("Kısmi", "CAM → İşlem planı → Takım listesi. Freze çapları ve modeldeki delik çapları, ayrıca özel çap."),
    "CAM-006": ("Kısmi", "İşlem planı → işlem seç. Çap, devir, ilerleme, dalma ve paso. Takım boyu veya tutucu modeli yok."),
    "CAM-016": ("Kısmi", "CAM → İşlem planı → Modelden plan oluştur. Cepler, çapa göre delik grupları ve dış kontur için başlangıç sırası."),
    "CAM-017": ("Var", "İşlem planı → Plana kaydet → Ctrl+S. Sıra, ayarlar ve kaynak geometri .eksen içinde tutulur."),
    "CAM-018": ("Var", "İşlem planı → işlem seç → yukarı veya aşağı taşı. En fazla 24 ayrı işlem."),
    "CAM-034": ("Var", "CAM → İşlem planı → Kontrol et. Tüm yollar güncel modelden yeniden hesaplanır."),
    "CAM-035": ("Kısmi", "Plan listesinden işlemi seç ve ayarları değiştir. Tekil NC hareketleri düzenlenmez."),
    "CAM-036": ("Kısmi", "Model değişince taslak çıkışı durur. Güncel modeli kullan → hedefleri gözden geçir → Kontrol et."),
    "CAM-037": ("Var", "CAM → İşlem planı → Seçileni izle. Tek yolun hareket önizlemesi, talaş veya çarpışma simülasyonu yok."),
    "CAM-038": ("Kısmi", "İşlem planı → Taslak ZIP. Sıralı NC taslakları ve kurulum CSV dosyası. Tezgâha özgü son işlemci yok."),
}
