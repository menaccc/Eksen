"""Görünüm ve kesit araçları · 0.10"""
status = {
    'GOR-025': ('Var', 'Değerlendir → Kesit görünümü. Birlikte en fazla üç düzlem. X/Y/Z, seçili yüz, referans veya iki açıyla eğik kesit. Sürgü, mm cinsinden konum ve bağımsız yön. Görsel kesit modeli değiştirmez.'),
    'GOR-036': ('Var', 'Görünüm → Renk. Gövdeye, bileşene, yüze veya delik ve ceplere %10–100 opaklık ata. Öndeki opak yüzler arka katmanları örter. Saydam katmanların birleşimi yaklaşık hesaplanır.'),
    'GOR-040': ('Var', 'Görünüm → Göster → Geçici eksenler. Parça ve görünür montaj bileşenlerindeki tam ve kısmi silindir, koni ve torus yüzlerinden dönme eksenlerini çıkarır.'),
    'GOR-043': ('Var', 'Görünüm → Göster → Eskiz profilleri. Etkin eskizleri, delikleri, yardımcı çizgileri, süpürme ve loft kesitlerini yerleştirilmiş konumlarında gösterir. İçe alınan geçmişsiz katılarda kaynak eskiz bulunmaz.'),
    'GOR-044': ('Var', 'Görünüm → Göster → Eskiz ilişkileri. Eskizlere kaydedilen kullanıcı ilişkilerini öğe numaralarıyla gösterir. Ağaçtan tek unsur veya bileşen seçerek süz.'),
    'GOR-045': ('Kısmi', 'Görünüm → Göster. Dış ölçüleri ve unsur ölçülerini ayrı aç. Delik ve cep, profil, döndürme, kör ekstrüzyon, sac ve kullanıcı tanımlı eskiz ölçüleri. Tüm bitirme işlemleri ve desen parametreleri etiketlenmez.'),
    'GOR-046': ('Var', 'Görünüm → Göster → Ölçü adları. Dış boyutların eksenlerini, görünen unsur ölçülerinin adlarını ve montajda ilgili bileşeni gösterir.'),
    'GOR-047': ('Var', 'Gelişmiş → Eğri / eksen → Görünüme ekle. En çok 24 örneklenmiş görünüm eğrisini projeye kaydet. Görünüm → Göster ile ayrı ayrı gizle veya kaldır. Süpürme yollarını ve eğri kenarları da gösterir.'),
    'GOR-051': ('Var', 'Görünüm → Göster → Büküm çizgileri. L, U ve Z saclarda açılmış ve katlı kanatların gerçek büküm ortalarını gösterir. Büküm çentiklerini ve montaj konumunu hesaba katar.'),
    'GOR-055': ('Var', 'Görünüm → Renk → Modelden yüz seç. Parçada ve montajda düz veya eğri yüz için renk ve opaklık. Parçada Ctrl ile toplu yüz seçimi. Atamalar yüz numarasına bağlı. Geometri değişince kontrol et.'),
    'GOR-056': ('Kısmi', 'Görünüm → Renk. Delik ve ceplere tek tek veya toplu renk ve opaklık ata. Diğer işlemlerde yüzleri doğrudan seç.'),
    'GOR-063': ('Var', 'Görünüm → Sahne / ışık. Altı sahne arka planı, ışık yönünü, şiddeti, gölgeyi ve ortam ışığını birlikte ayarlar. Özel rengi veya ayarladığın sahneyi görüntü durumuna kaydet.'),
}
