"""Capabilities of the built-in sheet editor. Sketches added later are separate."""
status = {
 "SAC-001": ("Kısmi","Gelişmiş → Sac levha. Dikdörtgen tabanla düz, L, U ve Z kesitler."),
 "SAC-004": ("Kısmi","Sac levhayı düzenle → Kesit değiştir. Düz tabana en fazla iki kenar bükümü eklenebilir."),
 "SAC-007": ("Var","Sac levha → Kalınlık. Tüm kesitte sabittir."),
 "SAC-008": ("Var","Sac levha → İç yarıçap. Her iki büküm aynı yarıçapı kullanır."),
 "SAC-010": ("Kısmi","Sac levha → Büküm CSV. Eksen, yönlü açı, R, kalınlık, pay, düşüm ve etkin K. Harici tablo içe alınmaz."),
 "SAC-011": ("Var","Sac levha → K katsayısı. K ile hesapla seçilen bükümlerde kullanılır."),
 "SAC-012": ("Var","Sol veya sağ kanat → Pay gir. Alternatif olarak K ve açıdan hesaplanır."),
 "SAC-013": ("Var","Sol veya sağ kanat → Düşüm gir. Pay ve dış teğet mesafelerinden de hesaplanır."),
 "SAC-014": ("Kısmi","L, U ve Z flanşlarının boyları ile 5–150° açıları ayrı düzenlenir. Yalnız tabanın iki karşı kenarı."),
 "SAC-023": ("Kısmi","Z kesitinde iki ters yönlü büküm. Eşit açılar paralel kanatlar verir. Serbest eskiz üzerinden kademe yok."),
 "SAC-039": ("Kısmi","Sac levha → Kesimler. Taban veya kanada dik delik, X ve Y yuvası. Toplam en fazla 64 kesim."),
 "SAC-040": ("Var","Sol veya sağ kanat → Düzleştir. Seçili bükümü payı kadar açar. Sonraki eskizlerin konumunu kontrol et."),
 "SAC-041": ("Var","Sac levhayı düzenle → Düzleştir işaretini kaldır. Sac kesimleri ilgili yüzleri izler."),
 "SAC-042": ("Kısmi","Tüm kanatlarda Düzleştir seç. Sac düzenleyicisinde açılan kesimler korunur. Ayrı eskiz ve kenar işlemleri açınıma aktarılmaz."),
 "SAC-043": ("Var","Sac levha → Açınım önizlemesi. Kesimler ve büküm yerleriyle birlikte."),
 "SAC-044": ("Kısmi","Sac levha → DXF 90°. Dışa aktarılan açınımı çeyrek tur çevirir."),
 "SAC-045": ("Var","Açınımda büküm çizgileri ve soldan mesafeler gösterilir. DXF’te Büküm çizgileri kapatılabilir."),
 "SAC-046": ("Var","Açınım DXF. CUT dış sınır, delik ve yuvalar. BEND isteğe bağlı. Sonradan eklenen bağımsız model unsurları aktarılmaz.")
}
