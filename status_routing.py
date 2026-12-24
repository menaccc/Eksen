"""Single-run centerlines and editable sections, v0.6."""
status={
 'ROT-001':('Var','Üretim → Güzergâh → Şablon indir. Hat kesiti, yol, büküm ve pay JSON dosyasında saklanır. XYZ / Şablon aç ile geri alınır.'),
 'ROT-003':('Kısmi','Güzergâh → Seçili satıra modelden nokta aktar. Yüz merkezleri, referanslar ve parça orijinleri sabit XYZ değerlerine kopyalanır.'),
 'ROT-004':('Var','Güzergâh → Noktalar. Numaralı satırlarda koordinatları düzenle, nokta ekle, çıkar, sırayı değiştir veya XYZ dosyası aç.'),
 'ROT-005':('Kısmi','İlk ve son noktayı gir, eksen sırasını seç ve Dik yol oluştur. Montaj engellerinin çevresinden otomatik yönlendirme yok.'),
 'ROT-006':('Var','Üretim → Güzergâh. Tek bir açık hat için 2–32 XYZ noktası. Parçayı Güzergâhı düzenle ile tekrar düzenle.'),
 'ROT-010':('Var','Güzergâh → Rijit boru. Dış çap, et kalınlığı ve merkez hattı büküm yarıçapı. Teğet doğru ve dairesel yaylardan geçer.'),
 'ROT-011':('Kısmi','Esnek hortum → Esnek eğri. Boş kesitli B-spline süpürmesi. Minimum yarıçap örneklenir, fiziksel sarkma hesaplanmaz.'),
 'ROT-012':('Kısmi','Güzergâh → Tel. Tek dolu dairesel kesit, sabit yarıçap veya esnek yol.'),
 'ROT-013':('Kısmi','Güzergâh → Kablo. Kablo dış zarfı tek katı olarak modellenir. Damar ve bağlantı şeması yok.'),
 'ROT-014':('Kısmi','Güzergâh → Kablo tavası. Açık U kesitli tek parça. Delik ve kapak yok.'),
 'ROT-015':('Kısmi','Güzergâh → Kanal. Dikdörtgen içi boş kanal, sabit kesit ve et kalınlığı.'),
 'ROT-016':('Var','Güzergâh → Elektrik borusu. Boş dairesel kesitli rijit hat.'),
 'ROT-017':('Kısmi','Güzergâh → Şerit kablo. Genişlik, yükseklik ve ilk kesit açısı. Damarlar ayrı modellenmez.'),
 'ROT-018':('Kısmi','Kablo → Esnek eğri. B-spline merkez hattı boyunca dış zarf modellenir. Büküm sınırı örneklenir.'),
 'ROT-019':('Var','Güzergâh → Dairesel kesit. Özel çap ve XYZ yolu ile katı süpürme.'),
 'ROT-020':('Var','Güzergâh → Dikdörtgen kesit. Özel ölçüler, başlangıçta kesit döndürme ve XYZ yolu.'),
 'ROT-021':('Var','Güzergâh → Merkez hattı. Teğet düz boylar ve büküm yayları dahil, mm cinsinden.'),
 'ROT-022':('Var','Güzergâh → Paylı boy. Merkez uzunluğu ve elle girilen toplam kesim payı.'),
 'ROT-023':('Kısmi','Güzergâh → Malzeme CSV. Tek hat için kesit, boy, pay, hacim, büküm istasyonları ve noktalar.'),
 'ROT-026':('Kısmi','Güzergâh → Boy resmi DXF. Düzleştirilmiş tek merkez hattı, büküm istasyonları ve pay çizilir. Sac açınımı veya demet resmi değildir.')
}
