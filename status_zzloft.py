"""Eksen 0.7 solid section tools. Surface commands are separate."""
status = {
    "KAT-031": ("Var", "Gelişmiş → Süpürme. Daire, elips, dikdörtgen veya yuvayı kırık çizgi, eğri, üç noktalı yay veya çember boyunca taşı."),
    "KAT-032": ("Var", "Süpürme → Gövdeyi kes. Yüz seçildiğinde yol koordinatları bu yüzün yerel sistemindedir."),
    "KAT-033": ("Var", "Süpürme → Daire. Çap ile 2–32 yol noktası gir. Yay ve çember üç nokta gerektirir."),
    "KAT-034": ("Kısmi", "Süpürme → Gövdeyi kes → Daire → Küresel kesici. Kürenin merkez yolu 2–8 noktalı kırık çizgidir. Serbest katı takım yok."),
    "KAT-035": ("Kısmi", "Süpürme → Kesit dönmesi → Kılavuz eğri. İki noktalı doğru çevresindeki yönler XYZ kılavuz noktalarıyla belirlenir. Kesit boyu kılavuza uyarlanmaz."),
    "KAT-036": ("Var", "Süpürme → Yönlendirme. Başlangıç açısı, en az dönme veya Frenet çerçevesi ve kırık yol köşe geçişi."),
    "KAT-037": ("Kısmi", "Süpürme → Burulma. Doğru boyunca ara açılı kesitlerden geçer. Dikdörtgende ±360°, elips ve yuvada ±90° sınırı vardır."),
    "KAT-038": ("Var", "Gelişmiş → Loft. 2–10 kesit. Daire, elips, dikdörtgen ve yuva. Doğrusal, yumuşak veya merkez eğrili geçiş."),
    "KAT-039": ("Var", "Loft → Gövdeyi kes. Kesit konumunu, boyutunu ve açısını ayrı düzenle. İşlemden sonra tek katı kalmalı."),
    "KAT-040": ("Var", "Loft → Kesit başlığındaki oklarla sıralamayı değiştir. Konumu yüzde olarak gir veya ara kesitleri eşit dağıt."),
    "KAT-041": ("Kısmi", "Loft → Köşe eşleme. Her dikdörtgenin dört köşesinden birini başlangıç olarak seç. Serbest eğri eşleme yok."),
    "KAT-042": ("Kısmi", "Loft → Merkez eğrisi. Kesitler girilen merkezlerden geçen eğriye dik yerleşir. Harici eğri seçilmez."),
    "KAT-043": ("Kısmi", "Loft → Köşe kılavuzları → Düzleme dik. Dikdörtgenlerde ilk veya son kesitte ya da iki uçta normal doğrultulu teğet. Komşu yüze teğetlik yok."),
    "KAT-044": ("Kısmi", "Loft → Köşe kılavuzları. Dikdörtgenlerin eşlenen köşelerinden dört kübik kılavuz geçer. FCStd çıktısında bu katı sabittir."),
}
