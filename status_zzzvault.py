"""Eksen 0.8 personal archive and machining."""
status={
 'CAM-025': ('Var','CAM → Yazı kazıma. Üst düzlemde tek çizgili büyük harf, Türkçe karakterler, sayılar, konum, döndürme ve paso ayarları.'),
 'CAM-037': ('Var','CAM → İşlem planı → Seçileni izle. Stok kontrolü adımlardaki üst yüzeyi örnekleyerek hedefle karşılaştırır. Tüm tezgâhı simüle etmez.'),
 'DOS-030': ('Kısmi','Proje kasası → Kullanım yerleri. Aynı kasanın güncel montajlarındaki eşleşen gömülü modeller.'),
 'OLC-030': ('Kısmi','Proje kasası → Karşılaştır. İki sürümde eklenen, silinen ve değişen unsurları kimlik veya sıra üzerinden bulur.'),
 'OLC-032': ('Kısmi','Proje kasası → Karşılaştır. Bileşen adı, kimliği ve parça içeriği değişikliklerini listeler.'),
}
for num,desc in {
 1:'Bilgisayarında adlandırılmış kasa aç.',
 5:'Açık projeyi ilk sürüm olarak ekle.',
 6:'Güncel taslağı kilitle ve düzenlemek üzere aç.',
 7:'Kilitli taslağı yeni revizyon adı ve notla teslim et.',
 8:'Yeni sürüm oluşturmadan kilidi kaldır.',
 9:'Güncel projeyi aç veya indir.',
 10:'Sürüm geçmişinden eski kopyayı aç veya indir.',
 11:'Sürüm geçmişini ve son 80 olayı incele.',
 12:'İki sürümün hacmini, boyutlarını, unsurlarını, kart ve bileşen değişikliklerini incele.',
 13:'Her sürüme benzersiz bir revizyon adı ver.',
 17:'Seçilen sürümün 3B görünüşünü incele.',
 21:'Taslak, incelemede veya onaylı durumunu gör.',
 22:'İncelemeye gönder, taslağa döndür veya açık işleri kapattıktan sonra onayla.',
 32:'Projeye görev ekle, açık işleri filtrele ve sonuçlananları kapat.',
 35:'Projeye bağlı değişiklik talebi kaydet ve kapat.',
 46:'Sürümle birlikte sorun kaydet ve sonuçlananları kapat.'
}.items():status[f'VER-{num:03d}']=('Var','Dosya → Proje kasası. '+desc)
for num,desc in {
 14:'Parça kodu, hazırlayan, revizyon ve açıklama alanlarını gösterir. Kart şablonu sabit.',
 16:'Kasa, durum, kilit, açık işler ve metin alanlarıyla ara.',
 18:'Gömülü bileşenleri listeler. Harici dosya bağlantısı yok.',
 19:'Bir parçayı içeren güncel montajları model içeriğiyle eşleştirir.',
 20:'Seçilen sürümdeki bileşenlerin tek düzeyli listesi.',
 30:'Projeyi, sürümleri ve açık işleri birlikte takip et. Takvim yok.',
 33:'Görev, değişiklik ve sorun kayıtlarıyla sınırlı.',
 36:'Kişisel taslak, inceleme ve onay adımları. Kullanıcı rolleri yok.',
 37:'Proje, onay ve açık iş sayıları.',
 38:'Süzülen projeleri ve durumları CSV olarak al.',
 43:'Bu bilgisayarda teslim alma kilidi. Bulut eşitlemesi yok.',
 44:'Kişisel kasada yerel revizyon oluştur.',
 45:'Değişiklik kaydını ve revizyonları yerel olarak izle.'
}.items():status[f'VER-{num:03d}']=('Kısmi','Dosya → Proje kasası. '+desc)
