"""Assembly management, one-level child assemblies, placement and inspection."""
status = {
 'MON-003':('Kısmi','Montaj → Alt montaj → Dosyadan ekle. .eksen montajını gömülü kopyalarla ekle. Tek alt seviye.'),
 'MON-012':('Var','Montaj → Alt montaj. Seçili parçalardan adlandırılmış bir alt montaj oluştur. Tek alt seviye var.'),
 'MON-013':('Var','Alt montaj başlığı → Dağıt. Yalnız gruplama sırasında kurulan kilitler kaldırılır, konum ve önceki ilişkiler korunur.'),
 'MON-014':('Var','Alt montaj başlığına basıp üst düzey parçaları işaretle. Çakışan bağlantılar varsa esnek modu seç.'),
 'MON-015':('Var','Alt montajda parça işaretini kaldırıp Uygula. Son parçayı çıkarmak için Dağıt.'),
 'MON-016':('Var','Alt montaj → Rijit. Ana bileşeni taşı ve döndür. Bağlı parçalar onu izler. Tek sabit veya dış bağlantılı parça ana bileşen olmalı.'),
 'MON-017':('Var','Alt montaj → Esnek. Bileşenlerin ayrı hareketleri ve montaj ilişkileri aktiftir.'),
 'MON-041':('Kısmi','Montaj → Dizilim → Yol veya noktalar. XYZ kırık yolunda eşit aralıklı, sabit yönlü kopyalar. Eğriyle canlı bağlantı yok.'),
 'MON-042':('Kısmi','Yol veya noktalar → Eskiz. Ekstrüzyon eskizinin yardımcı noktalarını kullanır. Noktalar değişirse diziyi yeniden oluştur.'),
 'MON-043':('Kısmi','Yol veya noktalar → Delikler. Aynı çap ve boydaki paralel tam deliklerin merkez farklarını kullanır. Kaynak geometriyi sonradan izlemez.'),
 'MON-044':('Kısmi','Yol veya noktalar → Dizi. Gruplanmış bir dizinin bileşen orijinlerini yeni dizide kullan. Kaynağın yönü korunur. Konumlar anlık alınır.'),
 'MON-048':('Kısmi','Alt montaj olarak gruplanan nokta veya yol dizisinin başlığı → Dağıt. Kopyalar bağımsız kalır.'),
 'BUY-010':('Var','Montaj → Görünürlük → Seçimi gizle veya listeden işareti kaldır. Ana görünümde gizlenen parçalar modele, çakışma ve kütle hesaplarına dahildir.'),
 'BUY-011':('Var','Montaj ağacı → Gizlileri göster. Görünürlük ekranından tek tek de gösterilebilir.'),
 'BUY-012':('Var','Montaj → Görünürlük → Seçimi yalıt veya Alt montajı yalıt. Tümü için Gizlileri göster.'),
 'BUY-015':('Var','Montaj → Görünürlük. Bileşen listesini ada, hacme, alt montaja veya üçgen sayısına göre sırala. Ağaç sırası değişmez.'),
 'BUY-019':('Kısmi','Montaj → Bileşenler → Delik hizalama. Tam silindirik delik ve silindirlerde eksen açısı, merkez ve uç sapmaları, sınır ve CSV. Geçme kontrolü yapılmaz.')
}
