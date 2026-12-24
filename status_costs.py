"""Based on user-entered rates, without vendor prices or machine recommendations."""
status={
'KAL-013':('Var','Üretim → Maliyet. Parça yoğunluğu ve kg fiyatı kullanılır. Ek malzeme oranı girilebilir.'),
'KAL-014':('Kısmi','Talaşlı imalat → Yüz başına pay. Eksenlere paralel ham blok veya yalın disk ölçüsüne göre stok kütlesi.'),
'KAL-015':('Var','Maliyet → Tezgâh / saat ve çevrim süresi. Desteklenen kayıtlı CAM planı süreleri eklenebilir.'),
'KAL-016':('Var','Maliyet → Parti hazırlık süresi, saat ücreti ve parti başına sabit gider.'),
'KAL-017':('Kısmi','Maliyet → Kesim, büküm, kaynak veya özel işlem bedelleri. Birim fiyatları kullanıcı belirler.'),
'KAL-018':('Var','Maliyet → Özel işlemler → İşlem ekle. Parça veya parti başına en çok 12 gider.'),
'KAL-019':('Var','Maliyet → Hesapla → Yazdır / PDF veya CSV indir. Girilen maliyet yüzdesi eklenir. KDV hariç.'),
'KAL-020':('Kısmi','Sac levha → Maliyet. Brüt açınım, kesim çevresi, sac delikleri, yuvalar ve bükümler. Yerleşim optimizasyonu yok.'),
'KAL-021':('Kısmi','Maliyet → Talaşlı imalat. Stok ve çevrim süresi. Kayıtlı CAM planı isteğe bağlı yeniden hesaplanır.'),
'KAL-022':('Kısmi','Maliyet → Kaynaklı imalat. Kullanıcı kaynak boyunu ve metre fiyatını belirler.'),
'KAL-023':('Kısmi','Maliyet → Plastik enjeksiyon. Net kütle, ek malzeme, göz sayısı, tam çevrim sayısı ve kalıp gideri.'),
'KAL-024':('Kısmi','Maliyet → Döküm. Net kütle, ek malzeme, elle girilen süre ve kalıp gideri.'),
'KAL-025':('Kısmi','Maliyet → 3B baskı. Dilimleyicinin verdiği gram ve süreyi gir.'),
'KAL-026':('Kısmi','Montaj → Üretim → Maliyet. Her bileşen için kg fiyatı, montaj süresi ve özel giderler.'),
'KAL-031':('Kısmi','Maliyet → Enerji ve emisyon. Yalnız girilen malzeme ve elektrik katsayılarının kısmi kg CO₂e tahmini.'),
'KAL-032':('Kısmi','Maliyet → Enerji ve emisyon. Ortalama kW × toplam çevrim saati. Hazırlık ve bekleme süreleri hariç.'),
}
