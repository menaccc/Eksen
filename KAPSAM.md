# Eksen işlev takip listesi

**35 bölüm · 1.429 takip maddesi · 18 Aralık 2026**

Her satır tek bir kullanıcı işlemini, seçeneği veya desteklenecek veri türünü tanımlar. Sabit koduyla bir geliştirme veya test kaydına bağlanabilir. Örneğin KAT-001, eskizden katı üretmeyi izler. Aynı eylem eskiz, parça ve montaj bağlamlarında farklı davranıyorsa ayrı satırlarda ele alınır.

Bu sayı, SOLIDWORKS komutlarının resmî toplamı veya Eksen’in tamamlanma oranı anlamına gelmez. Alt seçeneklerin ve eklentilerin kapsamı servis paketine, kuruluma ve lisansa göre değişir. Türkçe adlar işlevi tarif eder. Arayüzdeki çeviri farklı olabilir.

## Sürüm ve lisans sınırları

SOLIDWORKS Design Standard, parça ve montaj modelleme, teknik resim, sac, kaynaklı yapı ve kalıp araçlarını kapsar. Professional, Premium ve Ultimate paketleri ek işlevler sunar. Aynı adla anılan Simulation veya CAM paketleri ayrı ürün aileleridir. Bölüm başlıkları ürünün menü düzeninden bağımsız olarak mühendislik iş akışına göre gruplandı.

[2026 yenilikleri](https://help.solidworks.com/2026/english/WhatsNew/c_wn2026_welcome.htm) · [Design paketleri](https://www.solidworks.com/solution/solidworks-design-packages-find-your-best-fit) · [Eklentiler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_SOLIDWORKS_Office_Toolbar.htm) · [CAM lisansları](https://help.solidworks.com/2026/English/WhatsNew/c_wn_cam.htm)

## Bölüm dizini

| Kod | Konu | Madde |
| --- | --- | ---: |
| DOS | [Belge ve proje yönetimi](#dos) | 39 |
| ARI | [Komutlar, model ağacı ve seçim](#ari) | 58 |
| GOR | [Kamera, görünüm ve görsel değerlendirme](#gor) | 65 |
| ESK | [Eskiz geometrisi ve eğriler](#esk) | 54 |
| KST | [Eskiz ölçüleri, ilişkileri ve çözümü](#kst) | 55 |
| DUZ | [Eskiz düzenleme, dönüştürme ve bloklar](#duz) | 45 |
| REF | [Referans geometrisi ve uzaysal eğriler](#ref) | 35 |
| KAT | [Katı ekleme ve kesme](#kat) | 49 |
| DET | [Delikler, dişler, kenarlar ve biçim verme](#det) | 57 |
| DIZ | [Unsur dizileri, aynalama, doğrudan düzenleme ve çok gövdeli model](#diz) | 44 |
| YUZ | [Yüzey modelleme ve kalite](#yuz) | 28 |
| SAC | [Sac metal ve açınım](#sac) | 47 |
| KAY | [Kaynaklı imalat ve profil yapıları](#kay) | 35 |
| KLP | [Kalıp tasarımı ve plastik bağlantılar](#klp) | 18 |
| PRM | [Parametrik tasarım ve konfigürasyonlar](#prm) | 33 |
| MON | [Montaj, yerleşim ve bileşen yönetimi](#mon) | 57 |
| MAT | [Montaj ilişkileri](#mat) | 36 |
| BUY | [Büyük montajlar ve doğrulama](#buy) | 29 |
| RES | [Teknik resim ve pafta](#res) | 47 |
| ANT | [Ölçüler, toleranslar ve imalat işaretleri](#ant) | 54 |
| BOM | [Tablolar ve malzeme listesi](#bom) | 31 |
| AKT | [Dosya çeviricileri, tersine mühendislik ve 3B baskı](#akt) | 50 |
| OLC | [Ölçüm, karşılaştırma ve tasarım denetimi](#olc) | 44 |
| STD | [Toolbox ve akıllı bağlantı elemanları](#std) | 35 |
| ROT | [Boru, hortum ve kablo güzergâhları](#rot) | 26 |
| ELK | [Elektrik ve elektronik tasarım](#elk) | 28 |
| PMI | [Model tabanlı tanım ve tolerans analizi](#pmi) | 24 |
| CAM | [SOLIDWORKS CAM](#cam) | 47 |
| KAL | [Muayene, üretilebilirlik ve maliyet](#kal) | 35 |
| HRK | [Animasyon ve mekanizma analizi](#hrk) | 30 |
| FEA | [Yapısal ve termal analiz](#fea) | 52 |
| AKS | [Akış, ısı transferi ve plastik enjeksiyon](#aks) | 36 |
| VER | [Veri yönetimi ve ekip çalışması](#ver) | 46 |
| YAY | [Görselleştirme ve teknik iletişim](#yay) | 31 |
| OTO | [Otomasyon ve genişletme](#oto) | 29 |

<a id="dos"></a>

## DOS · Belge ve proje yönetimi

**Resmî kaynaklar**  
[Standart komutlar](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_standard.htm) · [Pack and Go](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_pack_and_go.htm) · [Dosya yardımcıları](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_solidworks_file_utilities.htm) · [Kaydetme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_file_save.htm) · [Seçenekler](https://help.solidworks.com/2026/English/SolidWorks/sldworks/HIDD_OPTIONS_SYSTEM_GENERAL.htm) · [Belge şablonları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_creating_new_sw_document.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| DOS-001 | Yeni belge | Parça oluştur |
| DOS-002 | Yeni belge | Montaj oluştur |
| DOS-003 | Yeni belge | Teknik resim oluştur |
| DOS-004 | Yeni belge | Şablon seç |
| DOS-005 | Yeni belge | Belgeden şablon kaydet |
| DOS-006 | Yeni belge | Belge birimlerini ayarla |
| DOS-007 | Yeni belge | Belge hassasiyetini belirle |
| DOS-008 | Yeni belge | Çizim standardını seç |
| DOS-009 | Dosya | Dosya aç |
| DOS-010 | Dosya | Salt okunur aç |
| DOS-011 | Dosya | Son belgeleri listele |
| DOS-012 | Dosya | Belgeyi yeniden yükle |
| DOS-013 | Dosya | Kaydet |
| DOS-014 | Dosya | Tümünü kaydet |
| DOS-015 | Dosya | Farklı kaydet |
| DOS-016 | Dosya | Kopyayı kaydet ve aç |
| DOS-017 | Dosya | Kopyayı kaydet ve devam et |
| DOS-018 | Dosya | Önceki sürüme kaydet |
| DOS-019 | Dosya | Önceki sürüm uyumluluğunu denetle |
| DOS-020 | Dosya | Kapat |
| DOS-021 | Dosya | Tümünü kapat |
| DOS-022 | Dosya | Baskı önizlemesi |
| DOS-023 | Dosya | Yazdır |
| DOS-024 | İlişkiler | Başvurulan dosyaları bul |
| DOS-025 | İlişkiler | Referansları değiştir |
| DOS-026 | İlişkiler | Pack and Go ile bağımlılıkları topla |
| DOS-027 | İlişkiler | Projeyi ZIP olarak paketle |
| DOS-028 | İlişkiler | Referansları koruyarak yeniden adlandır |
| DOS-029 | İlişkiler | Referansları koruyarak taşı |
| DOS-030 | İlişkiler | Dosya kullanım yerlerini ara |
| DOS-031 | Veri | Belge özeti |
| DOS-032 | Veri | Özel özellik tanımla |
| DOS-033 | Veri | Konfigürasyona özgü özellik tanımla |
| DOS-034 | Veri | Çizim özelliğini modele bağla |
| DOS-035 | Veri | Otomatik kurtarma |
| DOS-036 | Veri | Yedek sayısını ayarla |
| DOS-037 | Veri | Belge konumlarını tanımla |
| DOS-038 | Veri | Belge özelliklerini düzenle |
| DOS-039 | Veri | Sistem seçeneklerini yönet |

<a id="ari"></a>

## ARI · Komutlar, model ağacı ve seçim

**Resmî kaynaklar**  
[Ağaç gösterimleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_FeatureManager_Design_Tree_Conventions.htm) · [Görev bölmesi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_task_pane.htm) · [Seçim filtreleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Selection_Filter_selection.htm) · [Özelleştirme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_user_interface_customization.htm) · [Unsur düzenleme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Editing_Features.htm) · [Kütüphane unsurları](https://help.solidworks.com/2026/english/SolidWorks/Sldworks/r_library_features_machining.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| ARI-001 | Arayüz | CommandManager sekmelerini özelleştir |
| ARI-002 | Arayüz | Araç çubuklarını göster |
| ARI-003 | Arayüz | Klavye kısayolu ata |
| ARI-004 | Arayüz | Fare hareketi tanımla |
| ARI-005 | Arayüz | Bağlam menüsü |
| ARI-006 | Arayüz | Komut ara |
| ARI-007 | Arayüz | Görev bölmesini sabitle |
| ARI-008 | Arayüz | PropertyManager seçeneklerini düzenle |
| ARI-009 | Arayüz | Design Library’den öğe sürükle |
| ARI-010 | Arayüz | Kütüphane unsuru tanımla |
| ARI-011 | Ağaç | Unsur adına göre filtrele |
| ARI-012 | Ağaç | Ağaçta öğeyi bul |
| ARI-013 | Ağaç | Klasör oluştur |
| ARI-014 | Ağaç | Unsuru yeniden adlandır |
| ARI-015 | Ağaç | Unsur sırasını değiştir |
| ARI-016 | Ağaç | Üst ve alt bağımlılıkları göster |
| ARI-017 | Ağaç | Geçmişi geri sar |
| ARI-018 | Ağaç | Son duruma dön |
| ARI-019 | Ağaç | Unsuru düzenle |
| ARI-020 | Ağaç | Unsurun eskizini düzenle |
| ARI-021 | Ağaç | Unsur düzlemini değiştir |
| ARI-022 | Ağaç | Unsuru bastır |
| ARI-023 | Ağaç | Bastırmayı kaldır |
| ARI-024 | Ağaç | Bağımlılarla etkinleştir |
| ARI-025 | Ağaç | Yeniden oluştur |
| ARI-026 | Ağaç | Zorla yeniden oluştur |
| ARI-027 | Ağaç | Uyarı ve hataları incele |
| ARI-028 | Seçim | Tekli seçim |
| ARI-029 | Seçim | Çoklu seçim |
| ARI-030 | Seçim | Pencereyle seçim |
| ARI-031 | Seçim | Kesişenleri seç |
| ARI-032 | Seçim | Kementle seçim |
| ARI-033 | Seçim | Arkadaki öğeyi seç |
| ARI-034 | Seçim | Seçimi tersine çevir |
| ARI-035 | Seçim | Seçim kümesini kaydet |
| ARI-036 | Seçim | Zincir seç |
| ARI-037 | Seçim | Döngü seç |
| ARI-038 | Seçim | Teğet kenarları seç |
| ARI-039 | Seçim | Bağlı yüzleri seç |
| ARI-040 | Filtreler | Yüz filtresi |
| ARI-041 | Filtreler | Kenar filtresi |
| ARI-042 | Filtreler | Köşe filtresi |
| ARI-043 | Filtreler | Gövde filtresi |
| ARI-044 | Filtreler | Bileşen filtresi |
| ARI-045 | Filtreler | Eskiz öğesi filtresi |
| ARI-046 | Filtreler | Nokta filtresi |
| ARI-047 | Filtreler | Düzlem filtresi |
| ARI-048 | Filtreler | Eksen filtresi |
| ARI-049 | Filtreler | Ölçü filtresi |
| ARI-050 | Filtreler | Detaylandırma filtresi |
| ARI-051 | Filtreler | Filtreleri temizle |
| ARI-052 | Düzenleme | Geri al |
| ARI-053 | Düzenleme | Yinele |
| ARI-054 | Düzenleme | Kes |
| ARI-055 | Düzenleme | Kopyala |
| ARI-056 | Düzenleme | Yapıştır |
| ARI-057 | Düzenleme | Sil |
| ARI-058 | Düzenleme | Çoklu geri alma |

<a id="gor"></a>

## GOR · Kamera, görünüm ve görsel değerlendirme

**Resmî kaynaklar**  
[Görünüm](https://help.solidworks.com/2026/English/SolidWorks/sldworks/r_view_toolbar.htm) · [Standart görünüşler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_standard_views_toolbar.htm) · [Görünüm pencereleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_viewports.htm) · [Görselleştirme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_render_tools_toolbar.htm) · [Görüntü durumları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Display_States_in_Assemblies.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| GOR-001 | Kamera | Ön |
| GOR-002 | Kamera | Arka |
| GOR-003 | Kamera | Sol |
| GOR-004 | Kamera | Sağ |
| GOR-005 | Kamera | Üst |
| GOR-006 | Kamera | Alt |
| GOR-007 | Kamera | İzometrik |
| GOR-008 | Kamera | Dimetrik |
| GOR-009 | Kamera | Trimetrik |
| GOR-010 | Kamera | Yüze dik bak |
| GOR-011 | Kamera | Özel görünüş kaydet |
| GOR-012 | Kamera | Önceki görünüme dön |
| GOR-013 | Kamera | Standart yönleri güncelle |
| GOR-014 | Kamera | Birden çok görünüm penceresi aç |
| GOR-015 | Gezinme | Modele sığdır |
| GOR-016 | Gezinme | Seçime yaklaş |
| GOR-017 | Gezinme | Bölgeye yaklaş |
| GOR-018 | Gezinme | Sayfaya sığdır |
| GOR-019 | Gezinme | Yakınlaştır ve uzaklaştır |
| GOR-020 | Gezinme | Kaydır |
| GOR-021 | Gezinme | Döndür |
| GOR-022 | Gezinme | Bakış ekseni etrafında çevir |
| GOR-023 | Gezinme | Kamera hedefi belirle |
| GOR-024 | Gezinme | Perspektif aç |
| GOR-025 | Gezinme | Kesit görünümü |
| GOR-026 | Gezinme | Anlık görüntü al |
| GOR-027 | Gezinme | Model içinde gezinti oluştur |
| GOR-028 | Çizim modu | Tel kafes |
| GOR-029 | Çizim modu | Gizli çizgileri göster |
| GOR-030 | Çizim modu | Gizli çizgileri kaldır |
| GOR-031 | Çizim modu | Kenarlı gölgeleme |
| GOR-032 | Çizim modu | Kenarsız gölgeleme |
| GOR-033 | Çizim modu | RealView |
| GOR-034 | Çizim modu | Ortam gölgelemesi |
| GOR-035 | Çizim modu | Gölge |
| GOR-036 | Çizim modu | Şeffaflık |
| GOR-037 | Çizim modu | Karikatür görünümü |
| GOR-038 | Görünürlük | Düzlemler |
| GOR-039 | Görünürlük | Eksenler |
| GOR-040 | Görünürlük | Geçici eksenler |
| GOR-041 | Görünürlük | Orijinler |
| GOR-042 | Görünürlük | Koordinat sistemleri |
| GOR-043 | Görünürlük | Eskizler |
| GOR-044 | Görünürlük | İlişkiler |
| GOR-045 | Görünürlük | Ölçüler |
| GOR-046 | Görünürlük | Ölçü adları |
| GOR-047 | Görünürlük | Eğriler |
| GOR-048 | Görünürlük | Noktalar |
| GOR-049 | Görünürlük | Kütle merkezi |
| GOR-050 | Görünürlük | Sınır kutusu |
| GOR-051 | Görünürlük | Büküm çizgileri |
| GOR-052 | Görünürlük | Tüm detaylandırmalar |
| GOR-053 | Görünürlük | Görüntü durumu oluştur |
| GOR-054 | Görünürlük | Görüntü durumları arasında geç |
| GOR-055 | Görsel nitelikler | Yüze görünüm ata |
| GOR-056 | Görsel nitelikler | Unsura görünüm ata |
| GOR-057 | Görsel nitelikler | Gövdeye görünüm ata |
| GOR-058 | Görsel nitelikler | Bileşene görünüm ata |
| GOR-059 | Görsel nitelikler | Görünüm kopyala |
| GOR-060 | Görsel nitelikler | Görünüm yapıştır |
| GOR-061 | Görsel nitelikler | Kaplama ekle |
| GOR-062 | Görsel nitelikler | Doku yönünü düzenle |
| GOR-063 | Görsel nitelikler | Sahne seç |
| GOR-064 | Görsel nitelikler | Işık düzenle |
| GOR-065 | Görsel nitelikler | Kamera ekle |

<a id="esk"></a>

## ESK · Eskiz geometrisi ve eğriler

**Resmî kaynaklar**  
[Eskiz komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_sketch_toolbar.htm) · [Spline araçları](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/r_Spline_Tools_Toolbar.htm) · [Eskiz öğeleri](https://help.solidworks.com/2026/english/SolidWorks/Sldworks/c_sketch_entities_top.htm) · [3B eskiz](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Beginning_a_3D_Sketch.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| ESK-001 | Düzlem | 2B eskiz başlat |
| ESK-002 | Düzlem | 3B eskiz başlat |
| ESK-003 | Düzlem | Düzlemde 3B eskiz |
| ESK-004 | Düzlem | Hızlı eskiz |
| ESK-005 | Düzlem | Eskizden çık |
| ESK-006 | Düzlem | Izgara |
| ESK-007 | Düzlem | Izgaraya yakala |
| ESK-008 | Düzlem | Sayısal giriş |
| ESK-009 | Düzlem | Kapalı konturları gölgele |
| ESK-010 | Düzlem | Instant2D |
| ESK-011 | Düzlem | Eskiz resmi ekle |
| ESK-012 | Düzlem | Kalem eskizi ekle |
| ESK-013 | Düzlem | Dilimleme |
| ESK-014 | Temel şekiller | Nokta |
| ESK-015 | Temel şekiller | Çizgi |
| ESK-016 | Temel şekiller | Orta nokta çizgisi |
| ESK-017 | Temel şekiller | Merkez çizgisi |
| ESK-018 | Temel şekiller | Yardımcı geometri |
| ESK-019 | Temel şekiller | Köşeden dikdörtgen |
| ESK-020 | Temel şekiller | Merkezden dikdörtgen |
| ESK-021 | Temel şekiller | Üç noktadan köşe dikdörtgeni |
| ESK-022 | Temel şekiller | Üç noktadan merkez dikdörtgeni |
| ESK-023 | Temel şekiller | Paralelkenar |
| ESK-024 | Temel şekiller | Düzgün çokgen |
| ESK-025 | Yaylar | Merkez ve yarıçapla daire |
| ESK-026 | Yaylar | Çevreden üç noktayla daire |
| ESK-027 | Yaylar | Merkez yayı |
| ESK-028 | Yaylar | Teğet yay |
| ESK-029 | Yaylar | Üç nokta yayı |
| ESK-030 | Yaylar | Elips |
| ESK-031 | Yaylar | Kısmi elips |
| ESK-032 | Yaylar | Parabol |
| ESK-033 | Yaylar | Konik eğri |
| ESK-034 | Yuvalar | Düz yuva |
| ESK-035 | Yuvalar | Merkezden düz yuva |
| ESK-036 | Yuvalar | Üç noktalı yay yuvası |
| ESK-037 | Yuvalar | Merkezden yay yuvası |
| ESK-038 | Serbest eğri | Noktalardan spline |
| ESK-039 | Serbest eğri | Kontrol çokgenli spline |
| ESK-040 | Serbest eğri | Yüzey üstünde spline |
| ESK-041 | Serbest eğri | Denklemden eğri |
| ESK-042 | Serbest eğri | Spline noktası ekle |
| ESK-043 | Serbest eğri | Kontrol köşesi ekle |
| ESK-044 | Serbest eğri | Teğetlik denetimi |
| ESK-045 | Serbest eğri | Eğrilik denetimi |
| ESK-046 | Serbest eğri | Spline sadeleştir |
| ESK-047 | Serbest eğri | Spline uydur |
| ESK-048 | Serbest eğri | Stil spline’ına dönüştür |
| ESK-049 | Serbest eğri | Genel spline’a dönüştür |
| ESK-050 | Serbest eğri | Spline tutamaçlarını göster |
| ESK-051 | Serbest eğri | Kontrol çokgenini göster |
| ESK-052 | Serbest eğri | Büküm noktalarını göster |
| ESK-053 | Serbest eğri | En küçük yarıçapı göster |
| ESK-054 | Serbest eğri | Eğrilik tarağı |

<a id="kst"></a>

## KST · Eskiz ölçüleri, ilişkileri ve çözümü

**Resmî kaynaklar**  
[İlişki türleri](https://help.solidworks.com/2026/english/solidworks/sldworks/c_Description_of_Sketch_Relations.htm) · [3B ilişkiler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Sketch_Relations_in_3D_Sketches.htm) · [Eskiz ölçüleri](https://help.solidworks.com/2026/english/SolidWorks/acadhelp/c_moving2d3d_sketch_dimensions.htm) · [Tam tanımlama](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Fully_Defined_Sketches.htm) · [Eskiz onarımı](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_SKETCH_GEOM_DIAGNOSTICS.htm) · [SketchXpert](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_SketchXpert.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| KST-001 | Ölçülendirme | Akıllı ölçü |
| KST-002 | Ölçülendirme | Yatay uzunluk |
| KST-003 | Ölçülendirme | Düşey uzunluk |
| KST-004 | Ölçülendirme | Hizalı uzunluk |
| KST-005 | Ölçülendirme | Açı |
| KST-006 | Ölçülendirme | Yarıçap |
| KST-007 | Ölçülendirme | Çap |
| KST-008 | Ölçülendirme | Yay uzunluğu |
| KST-009 | Ölçülendirme | Merkez çizgisine göre çap |
| KST-010 | Ölçülendirme | Yol uzunluğu |
| KST-011 | Ölçülendirme | Sürücü ölçü |
| KST-012 | Ölçülendirme | Referans ölçüsü |
| KST-013 | Ölçülendirme | Ölçü önizlemesi |
| KST-014 | Ölçülendirme | Ölçüye denklem bağla |
| KST-015 | Ölçülendirme | Ölçü değerlerini ilişkilendir |
| KST-016 | Geometrik ilişki | Yatay |
| KST-017 | Geometrik ilişki | Düşey |
| KST-018 | Geometrik ilişki | Çakışık |
| KST-019 | Geometrik ilişki | Eşdoğrusal |
| KST-020 | Geometrik ilişki | Ortak yarıçap ve merkez |
| KST-021 | Geometrik ilişki | Dik |
| KST-022 | Geometrik ilişki | Paralel |
| KST-023 | Geometrik ilişki | Teğet |
| KST-024 | Geometrik ilişki | Eşmerkezli |
| KST-025 | Geometrik ilişki | Orta nokta |
| KST-026 | Geometrik ilişki | Kesişim |
| KST-027 | Geometrik ilişki | Eşit uzunluk |
| KST-028 | Geometrik ilişki | Eşit yarıçap |
| KST-029 | Geometrik ilişki | Simetrik |
| KST-030 | Geometrik ilişki | Sabit |
| KST-031 | Geometrik ilişki | Serbest bırak |
| KST-032 | Geometrik ilişki | Noktaları birleştir |
| KST-033 | Geometrik ilişki | Delip geçme ilişkisi (Pierce) |
| KST-034 | Geometrik ilişki | Eşit eğrilik |
| KST-035 | Geometrik ilişki | Eşit yuva uzunluğu |
| KST-036 | 3B ilişki | X doğrultusunda |
| KST-037 | 3B ilişki | Y doğrultusunda |
| KST-038 | 3B ilişki | Z doğrultusunda |
| KST-039 | 3B ilişki | Düzlem üzerinde |
| KST-040 | 3B ilişki | Yüzey üzerinde |
| KST-041 | 3B ilişki | Kenar üzerinde |
| KST-042 | 3B ilişki | Yüze paralel |
| KST-043 | 3B ilişki | Yüze dik |
| KST-044 | Çözüm | Otomatik ilişki kur |
| KST-045 | Çözüm | İlişki ekle |
| KST-046 | Çözüm | İlişkileri göster |
| KST-047 | Çözüm | İlişki sil |
| KST-048 | Çözüm | Eksik tanımı göster |
| KST-049 | Çözüm | Aşırı tanımı göster |
| KST-050 | Çözüm | Eskizi tam tanımla |
| KST-051 | Çözüm | Çakışan ilişkileri SketchXpert ile incele |
| KST-052 | Çözüm | Küçük boşlukları bul |
| KST-053 | Çözüm | Üst üste binen parçaları bul |
| KST-054 | Çözüm | İlişkiyi veya ölçüyü otomatik onar |
| KST-055 | Çözüm | Unsur için eskiz geçerliliğini kontrol et |

<a id="duz"></a>

## DUZ · Eskiz düzenleme, dönüştürme ve bloklar

**Resmî kaynaklar**  
[Komut listesi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_sketch_toolbar.htm) · [Eskiz düzenleme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_sketch_tools_top.htm) · [Kırpma](https://help.solidworks.com/2026/english/SolidWorks/acadhelp/c_moving2d3d_trim.htm) · [Bloklar](https://help.solidworks.com/2026/english/solidworks/sldworks/r_blocks_toolbar.htm) · [2B veriden 3B model](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_2d_to_3d_toolbar_import_export.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| DUZ-001 | Düzenleme | Eskiz radyüsü |
| DUZ-002 | Düzenleme | Eskiz pahı |
| DUZ-003 | Düzenleme | Sürükleyerek kırp |
| DUZ-004 | Düzenleme | Köşe kırp |
| DUZ-005 | Düzenleme | İç kısmı kırp |
| DUZ-006 | Düzenleme | Dış kısmı kırp |
| DUZ-007 | Düzenleme | En yakına kırp |
| DUZ-008 | Düzenleme | Uzat |
| DUZ-009 | Düzenleme | Böl |
| DUZ-010 | Düzenleme | Eşit aralıklı noktalara ayır |
| DUZ-011 | Düzenleme | Eşit uzunluklara ayır |
| DUZ-012 | Düzenleme | Öğeyi değiştir |
| DUZ-013 | Düzenleme | Sürüklerken bağlantıyı ayır |
| DUZ-014 | Dönüşüm | Taşı |
| DUZ-015 | Dönüşüm | Kopyala |
| DUZ-016 | Dönüşüm | Döndür |
| DUZ-017 | Dönüşüm | Ölçekle |
| DUZ-018 | Dönüşüm | Esnet |
| DUZ-019 | Dönüşüm | Aynala |
| DUZ-020 | Dönüşüm | Dinamik aynala |
| DUZ-021 | Dönüşüm | Doğrusal eskiz dizisi |
| DUZ-022 | Dönüşüm | Dairesel eskiz dizisi |
| DUZ-023 | Dönüşüm | Tüm eskizi dönüştür |
| DUZ-024 | Dönüşüm | Çözmeden taşı |
| DUZ-025 | Dönüşüm | Yolu birleştir |
| DUZ-026 | İzdüşüm | Kenarları eskize dönüştür |
| DUZ-027 | İzdüşüm | Siluet çıkar |
| DUZ-028 | İzdüşüm | Düzlemde ötele |
| DUZ-029 | İzdüşüm | Yüzeyde ötele |
| DUZ-030 | İzdüşüm | Kesişim eğrisi oluştur |
| DUZ-031 | İzdüşüm | Yüz eğrilerini çıkar |
| DUZ-032 | İzdüşüm | Eskiz öğelerini çöz |
| DUZ-033 | İzdüşüm | 2B görünüşleri 3B düzlemlere yerleştir |
| DUZ-034 | Blok | Blok oluştur |
| DUZ-035 | Blok | Dosyadan blok ekle |
| DUZ-036 | Blok | Bloğu düzenle |
| DUZ-037 | Blok | Bloğa öğe ekle |
| DUZ-038 | Blok | Bloktan öğe çıkar |
| DUZ-039 | Blok | Bloğu kaydet |
| DUZ-040 | Blok | Bloğu çöz |
| DUZ-041 | Blok | Blok ekleme noktasını belirle |
| DUZ-042 | Blok | Blok ölçeğini değiştir |
| DUZ-043 | Blok | Blok açısını ayarla |
| DUZ-044 | Blok | Eskiz metni ekle |
| DUZ-045 | Blok | Eğri boyunca metin yerleştir |

<a id="ref"></a>

## REF · Referans geometrisi ve uzaysal eğriler

**Resmî kaynaklar**  
[Referanslar](https://help.solidworks.com/2026/English/SolidWorks/sldworks/r_reference_geometry_toolbar.htm) · [Eğriler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Curves_Toolbar.htm) · [Helis ve spiral](https://help.solidworks.com/2026/english/solidworks/sldworks/t_Helix_or_Spiral_-_Creating.htm) · [Referans noktası](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Creating_Single_Reference_Points.htm) · [Kütle merkezi](https://help.solidworks.com/2026/english/solidworks/sldworks/c_Center_of_Mass_Point_Ref_Geom.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| REF-001 | Düzlem | Ofset düzlem |
| REF-002 | Düzlem | Açılı düzlem |
| REF-003 | Düzlem | İki yüz arasındaki orta düzlem |
| REF-004 | Düzlem | Üç noktadan düzlem |
| REF-005 | Düzlem | Yüze teğet düzlem |
| REF-006 | Düzlem | Eğriye normal düzlem |
| REF-007 | Düzlem | Paralel düzlem |
| REF-008 | Düzlem | Dik düzlem |
| REF-009 | Eksen | Doğrusal kenardan eksen |
| REF-010 | Eksen | İki düzlemin kesişim ekseni |
| REF-011 | Eksen | İki noktadan eksen |
| REF-012 | Eksen | Silindir ekseni |
| REF-013 | Eksen | Konik yüz ekseni |
| REF-014 | Eksen | Noktadan yüzeye normal eksen |
| REF-015 | Diğer referanslar | Referans noktası |
| REF-016 | Diğer referanslar | Yay merkezinden nokta |
| REF-017 | Diğer referanslar | İzdüşüm noktası |
| REF-018 | Diğer referanslar | Eğri boyunca nokta dizisi |
| REF-019 | Diğer referanslar | Koordinat sistemi |
| REF-020 | Diğer referanslar | Kütle merkezi noktası |
| REF-021 | Diğer referanslar | Montaj ilişkisi referansı |
| REF-022 | Diğer referanslar | Sınır kutusu |
| REF-023 | Diğer referanslar | Izgara sistemi |
| REF-024 | Eğriler | İzdüşümle ayırma çizgisi |
| REF-025 | Eğriler | Siluetle ayırma çizgisi |
| REF-026 | Eğriler | Kesişimle ayırma çizgisi |
| REF-027 | Eğriler | Yüze eğri izdüşür |
| REF-028 | Eğriler | İki eskizden izdüşüm eğrisi |
| REF-029 | Eğriler | Bileşik eğri |
| REF-030 | Eğriler | XYZ listesinden eğri |
| REF-031 | Eğriler | Referans noktalarından eğri |
| REF-032 | Eğriler | Sabit adımlı helis |
| REF-033 | Eğriler | Değişken adımlı helis |
| REF-034 | Eğriler | Konik helis |
| REF-035 | Eğriler | Düzlemsel spiral |

<a id="kat"></a>

## KAT · Katı ekleme ve kesme

**Resmî kaynaklar**  
[Katı unsurlar](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Features_Toolbar_features.htm) · [Ekstrüzyon](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_extrude_propertymanager.htm) · [Süpürme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/hidd_dve_feat_sweep.htm) · [Loft](https://help.solidworks.com/2026/english/swtutorialonline/t_creating_the_loft.htm) · [Bitiş koşulları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_End_Conditions_in_Configurations.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| KAT-001 | Prizmatik | Ekstrüzyonla katı oluştur |
| KAT-002 | Prizmatik | Ekstrüzyonla kes |
| KAT-003 | Prizmatik | Açık eskizden ince unsur |
| KAT-004 | Prizmatik | İki yönde ekstrüzyon |
| KAT-005 | Prizmatik | Yönü ters çevir |
| KAT-006 | Prizmatik | Ekstrüzyona eğim ver |
| KAT-007 | Prizmatik | Kontur seç |
| KAT-008 | Prizmatik | Sonucu birleştir |
| KAT-009 | Prizmatik | Etkilenen gövdeleri seç |
| KAT-010 | Başlangıç | Eskiz düzleminden |
| KAT-011 | Başlangıç | Yüzden veya düzlemden |
| KAT-012 | Başlangıç | Köşeden |
| KAT-013 | Başlangıç | Ofsetten |
| KAT-014 | Bitiş | Sabit derinlik |
| KAT-015 | Bitiş | Tümünden geç |
| KAT-016 | Bitiş | İki yönde tümünden geç |
| KAT-017 | Bitiş | Sonraki yüze kadar |
| KAT-018 | Bitiş | Köşeye kadar |
| KAT-019 | Bitiş | Yüzeye kadar |
| KAT-020 | Bitiş | Yüzeyden ofsetli |
| KAT-021 | Bitiş | Gövdeye kadar |
| KAT-022 | Bitiş | Orta düzleme göre simetrik |
| KAT-023 | Döndürme | Döndürerek katı oluştur |
| KAT-024 | Döndürme | Döndürerek kes |
| KAT-025 | Döndürme | İnce cidarlı döndürme |
| KAT-026 | Döndürme | Dönüş ekseni seç |
| KAT-027 | Döndürme | Tek yönde açı |
| KAT-028 | Döndürme | İki yönde açı |
| KAT-029 | Döndürme | Simetrik açı |
| KAT-030 | Döndürme | Tam devir |
| KAT-031 | Süpürme | Profil süpürerek katı oluştur |
| KAT-032 | Süpürme | Profil süpürerek kes |
| KAT-033 | Süpürme | Daire kesitiyle süpür |
| KAT-034 | Süpürme | Katı takımla süpürerek kes |
| KAT-035 | Süpürme | Kılavuz eğri ekle |
| KAT-036 | Süpürme | Profil yönlendirmesini ayarla |
| KAT-037 | Süpürme | Yol boyunca burulma tanımla |
| KAT-038 | Çok kesit | Loft ile katı oluştur |
| KAT-039 | Çok kesit | Loft ile kes |
| KAT-040 | Çok kesit | Kesit sırasını belirle |
| KAT-041 | Çok kesit | Eşleştirme noktalarını düzenle |
| KAT-042 | Çok kesit | Merkez çizgisiyle loft |
| KAT-043 | Çok kesit | Başlangıç ve bitiş teğetliği |
| KAT-044 | Çok kesit | Kılavuz eğrilerle loft |
| KAT-045 | Çok kesit | İki doğrultuda sınır katısı |
| KAT-046 | Çok kesit | Sınır kesmesi |
| KAT-047 | Yüzey bağlantısı | Yüzeyi kalınlaştır |
| KAT-048 | Yüzey bağlantısı | Kalınlaştırarak kes |
| KAT-049 | Yüzey bağlantısı | Yüzeyle kes |

<a id="det"></a>

## DET · Delikler, dişler, kenarlar ve biçim verme

**Resmî kaynaklar**  
[Delik sihirbazı](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/r_HIDD_DVE_HW_HOLE_SPEC.htm) · [Diş](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_create_cut_thread.htm) · [Radyüs](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_fillet_propertymanager.htm) · [Pah](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_chamfer_pm.htm) · [Kalıp eğimi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_neutral_plane_draft.htm) · [Biçim unsurları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Features_Toolbar_features.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| DET-001 | Delik | Basit delik |
| DET-002 | Delik | Standart delik sihirbazı |
| DET-003 | Delik | Serbest geçiş deliği |
| DET-004 | Delik | Silindirik havşa |
| DET-005 | Delik | Konik havşa |
| DET-006 | Delik | Düz kılavuz deliği |
| DET-007 | Delik | Konik kılavuz deliği |
| DET-008 | Delik | Eski tip delik |
| DET-009 | Delik | Silindirik havşalı yuva |
| DET-010 | Delik | Konik havşalı yuva |
| DET-011 | Delik | Düz delik yuvası |
| DET-012 | Delik | Kademeli gelişmiş delik |
| DET-013 | Delik | Montajda delik serisi |
| DET-014 | Delik | Konum noktaları |
| DET-015 | Delik | Kör delik derinliği |
| DET-016 | Delik | Matkap uç açısı |
| DET-017 | Diş | Kozmetik vida dişi |
| DET-018 | Diş | Keserek diş aç |
| DET-019 | Diş | Malzeme ekleyerek diş oluştur |
| DET-020 | Diş | Sağ diş |
| DET-021 | Diş | Sol diş |
| DET-022 | Diş | Çok ağızlı diş |
| DET-023 | Diş | Başlangıç açısı |
| DET-024 | Diş | Saplama sihirbazı |
| DET-025 | Radyüs | Sabit yarıçap |
| DET-026 | Radyüs | Değişken yarıçap |
| DET-027 | Radyüs | Yüzler arası radyüs |
| DET-028 | Radyüs | Tam yuvarlatma |
| DET-029 | Radyüs | Simetrik radyüs |
| DET-030 | Radyüs | Asimetrik radyüs |
| DET-031 | Radyüs | Teğet kenarlara yay |
| DET-032 | Radyüs | Yarıçap kontrol noktası |
| DET-033 | Radyüs | FilletXpert |
| DET-034 | Pah | Açı ve mesafe |
| DET-035 | Pah | İki eşit uzaklık |
| DET-036 | Pah | İki farklı uzaklık |
| DET-037 | Pah | Üç kenarlı köşe pahı |
| DET-038 | Pah | Ofset yüz pahı |
| DET-039 | Pah | İki yüz arası pah |
| DET-040 | Pah | Pah yönünü değiştir |
| DET-041 | Biçim | Kabuk oluştur |
| DET-042 | Biçim | Farklı et kalınlıkları |
| DET-043 | Biçim | Takviye nervürü |
| DET-044 | Biçim | Kubbe |
| DET-045 | Biçim | Nötr düzlemden eğim |
| DET-046 | Biçim | Ayırma çizgisinden eğim |
| DET-047 | Biçim | Kademeli eğim |
| DET-048 | Biçim | Yüzeye kabart |
| DET-049 | Biçim | Yüzeye oy |
| DET-050 | Biçim | Yüzeye çizgi sar |
| DET-051 | Biçim | Girinti (Indent) |
| DET-052 | Biçim | Serbest biçim |
| DET-053 | Biçim | Deforme et |
| DET-054 | Biçim | Bük |
| DET-055 | Biçim | Bur |
| DET-056 | Biçim | Konikleştir |
| DET-057 | Biçim | Uzat |

<a id="diz"></a>

## DIZ · Unsur dizileri, aynalama, doğrudan düzenleme ve çok gövdeli model

**Resmî kaynaklar**  
[Unsur ve gövde komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Features_Toolbar_features.htm) · [Ayna](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Mirror_Feature_Overview.htm) · [Dizi içinde dizi](https://help.solidworks.com/2026/english/solidworks/sldworks/t_Patterns_of_Patterns.htm) · [Çok gövdeli parça](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_Multibody_Overview.htm) · [Patlatma](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Creating_Exploded_Views_Multibody_Parts.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| DIZ-001 | Dizi | Tek doğrultuda dizi |
| DIZ-002 | Dizi | İki doğrultuda dizi |
| DIZ-003 | Dizi | Dairesel dizi |
| DIZ-004 | Dizi | Eşit açılı dağılım |
| DIZ-005 | Dizi | Eğri güdümlü dizi |
| DIZ-006 | Dizi | Eskiz güdümlü dizi |
| DIZ-007 | Dizi | Tablo güdümlü dizi |
| DIZ-008 | Dizi | Dolgu dizisi |
| DIZ-009 | Dizi | Değişken dizi |
| DIZ-010 | Dizi | Dizi içinde dizi |
| DIZ-011 | Dizi | Örnek atla |
| DIZ-012 | Dizi | Örnek ölçüsü değiştir |
| DIZ-013 | Dizi | Geometri dizisi |
| DIZ-014 | Dizi | Görsel özellikleri yay |
| DIZ-015 | Ayna | Unsur aynala |
| DIZ-016 | Ayna | Yüz aynala |
| DIZ-017 | Ayna | Gövde aynala |
| DIZ-018 | Ayna | Karşı el parçası türet |
| DIZ-019 | Gövde | Birleştir |
| DIZ-020 | Gövde | Çıkar |
| DIZ-021 | Gövde | Ortak hacim al |
| DIZ-022 | Gövde | Kesiştir |
| DIZ-023 | Gövde | Gövde böl |
| DIZ-024 | Gövde | Gövdeleri ayrı parça olarak kaydet |
| DIZ-025 | Gövde | Gövde sil |
| DIZ-026 | Gövde | Seçili gövdeleri koru |
| DIZ-027 | Gövde | Gövde taşı |
| DIZ-028 | Gövde | Gövde kopyala |
| DIZ-029 | Gövde | Gövde döndür |
| DIZ-030 | Gövde | Tekdüze ölçekle |
| DIZ-031 | Gövde | Eksenlere göre ölçekle |
| DIZ-032 | Gövde | Başka parça ekle |
| DIZ-033 | Gövde | Türetilmiş parça oluştur |
| DIZ-034 | Gövde | Gövdeleri ayrı göster |
| DIZ-035 | Gövde | Çok gövdeli patlatma |
| DIZ-036 | Doğrudan düzenleme | Yüzü ötele |
| DIZ-037 | Doğrudan düzenleme | Yüzü taşı |
| DIZ-038 | Doğrudan düzenleme | Yüzü döndür |
| DIZ-039 | Doğrudan düzenleme | Yüzü sil |
| DIZ-040 | Doğrudan düzenleme | Silinen yüzü yamala |
| DIZ-041 | Doğrudan düzenleme | Yüzü değiştir |
| DIZ-042 | Doğrudan düzenleme | Kenarları onar |
| DIZ-043 | Doğrudan düzenleme | Instant3D ile ölçü değiştir |
| DIZ-044 | Doğrudan düzenleme | Canlı kesit düzlemi |

<a id="yuz"></a>

## YUZ · Yüzey modelleme ve kalite

**Resmî kaynaklar**  
[Yüzey araçları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Surfaces_Toolbar.htm) · [Yüzey analizleri](https://help.solidworks.com/2026/English/SolidWorks/sldworks/r_view_toolbar.htm) · [Geometri analizi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_tools_toolbar.htm) · [Geçiş yüzeyi](https://help.solidworks.com/2026/English/SolidWorks/sldworks/t_Lofted_Surface.htm) · [Süpürülmüş yüzey](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Swept_Surfaces.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| YUZ-001 | Üretim | Ekstrüzyon yüzeyi |
| YUZ-002 | Üretim | Dönel yüzey |
| YUZ-003 | Üretim | Süpürülmüş yüzey |
| YUZ-004 | Üretim | Loft yüzeyi |
| YUZ-005 | Üretim | Sınır yüzeyi |
| YUZ-006 | Üretim | Düzlemsel yüzey |
| YUZ-007 | Üretim | Ötelenmiş yüzey |
| YUZ-008 | Üretim | Işınsal yüzey |
| YUZ-009 | Üretim | Dolgu yüzeyi |
| YUZ-010 | Üretim | Orta yüzey |
| YUZ-011 | Üretim | Kurallı yüzey |
| YUZ-012 | Üretim | Ayırma yüzeyi |
| YUZ-013 | Üretim | Ağdan yüzey oluştur |
| YUZ-014 | Düzenleme | Yüzey uzat |
| YUZ-015 | Düzenleme | Standart kırp |
| YUZ-016 | Düzenleme | Karşılıklı kırp |
| YUZ-017 | Düzenleme | Kırpmayı geri al |
| YUZ-018 | Düzenleme | Yüzeyleri ör |
| YUZ-019 | Düzenleme | Kapalı yüzeyden katı oluştur |
| YUZ-020 | Düzenleme | Yüzey deliğini kaldır |
| YUZ-021 | Düzenleme | Yüzey değiştir |
| YUZ-022 | Düzenleme | Yüzey açınımı |
| YUZ-023 | Kalite | Zebra şeritleri |
| YUZ-024 | Kalite | Eğrilik renklendirmesi |
| YUZ-025 | Kalite | Yüzey eğrilik tarakları |
| YUZ-026 | Kalite | Sapma analizi |
| YUZ-027 | Kalite | Teğet geçişi incele |
| YUZ-028 | Kalite | Eğrilik sürekliliğini incele |

<a id="sac"></a>

## SAC · Sac metal ve açınım

**Resmî kaynaklar**  
[Sac komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Sheet_Metal_Toolbar.htm) · [K faktörü](https://help.solidworks.com/2026/english/solidworks/sldworks/c_K_Factor.htm) · [Büküm hesapları](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_Bend_Allowance_and_Bend_Deduction.htm) · [Kalınlık tabloları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Sheet_Metal_Gauge_Tables.htm) · [Tırnak ve yuva](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_creating_a_tab_and_slot.htm) · [Çok gövdeli sac](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_multibody_created_with_SM_Commands.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| SAC-001 | Tanım | Taban flanşı |
| SAC-002 | Tanım | Tırnak |
| SAC-003 | Tanım | Katıyı saca dönüştür |
| SAC-004 | Tanım | Bükümleri ekle |
| SAC-005 | Tanım | Çok gövdeli sac oluştur |
| SAC-006 | Tanım | Sabit yüz seç |
| SAC-007 | Tanım | Kalınlık ata |
| SAC-008 | Tanım | İç büküm yarıçapı ata |
| SAC-009 | Tanım | Kalınlık tablosu |
| SAC-010 | Tanım | Büküm tablosu |
| SAC-011 | Tanım | K faktörü |
| SAC-012 | Tanım | Büküm payı |
| SAC-013 | Tanım | Büküm düşümü |
| SAC-014 | Şekil | Kenar flanşı |
| SAC-015 | Şekil | Gönye flanşı |
| SAC-016 | Şekil | Süpürülmüş flanş |
| SAC-017 | Şekil | Bükümlü loft |
| SAC-018 | Şekil | Şekillendirilmiş loft |
| SAC-019 | Şekil | Açık kenar kıvırma |
| SAC-020 | Şekil | Kapalı kenar kıvırma |
| SAC-021 | Şekil | Damla kıvırma |
| SAC-022 | Şekil | Rulo kıvırma |
| SAC-023 | Şekil | Kademe (Jog) |
| SAC-024 | Şekil | Eskiz bükümü |
| SAC-025 | Şekil | Çapraz kırma |
| SAC-026 | Köşe | Kapalı köşe |
| SAC-027 | Köşe | Kaynaklı köşe |
| SAC-028 | Köşe | Köşe kırma |
| SAC-029 | Köşe | Köşe kırpma |
| SAC-030 | Köşe | Köşe rahatlatma |
| SAC-031 | Köşe | Büküm çentiği |
| SAC-032 | Köşe | Yırtma (Rip) |
| SAC-033 | Köşe | Büküm rahatlatma |
| SAC-034 | İmalat | Şekillendirme takımı oluştur |
| SAC-035 | İmalat | Şekillendirme takımı uygula |
| SAC-036 | İmalat | Damgalama |
| SAC-037 | İmalat | Sac takviyesi |
| SAC-038 | İmalat | Tırnak ve yuva eşleştir |
| SAC-039 | İmalat | Normale göre kes |
| SAC-040 | İmalat | Seçili bükümleri aç |
| SAC-041 | İmalat | Yeniden katla |
| SAC-042 | İmalat | Tümünü düzleştir |
| SAC-043 | İmalat | Bükümsüz göster |
| SAC-044 | İmalat | Açınım yönünü belirle |
| SAC-045 | İmalat | Büküm çizgilerini göster |
| SAC-046 | İmalat | Açınımı DXF olarak dışa aktar |
| SAC-047 | İmalat | Açınımı DWG olarak dışa aktar |

<a id="kay"></a>

## KAY · Kaynaklı imalat ve profil yapıları

**Resmî kaynaklar**  
[Kaynak araçları](https://help.solidworks.com/2026/English/SolidWorks/sldworks/r_weldments_toolbar.htm) · [Yapı sistemi](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_structure_systems.htm) · [Kesim listesi](https://help.solidworks.com/2026/English/SolidWorks/sldworks/HIDD_DVE_INSERT_WELDMENT.htm) · [Kaynak dikişi](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/t_Creating_Weld_Beads.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| KAY-001 | Profil | Kaynaklı parça tanımla |
| KAY-002 | Profil | Profil standardı seç |
| KAY-003 | Profil | Profil kesiti seç |
| KAY-004 | Profil | Profil boyutu seç |
| KAY-005 | Profil | Yapı elemanı ekle |
| KAY-006 | Profil | Profil grubu tanımla |
| KAY-007 | Profil | Profil konumunu belirle |
| KAY-008 | Profil | Profili döndür |
| KAY-009 | Profil | Profili aynala |
| KAY-010 | Profil | Uçları gönyele |
| KAY-011 | Profil | Alın birleşimi oluştur |
| KAY-012 | Profil | Kırp ve uzat |
| KAY-013 | Birleşim | Takviye levhası |
| KAY-014 | Birleşim | Uç kapağı |
| KAY-015 | Birleşim | Köşe kaynağı |
| KAY-016 | Birleşim | Oluk kaynağı |
| KAY-017 | Birleşim | Kaynak dikişi |
| KAY-018 | Birleşim | Aralıklı kaynak tanımla |
| KAY-019 | Birleşim | Kaynak bilgisini tabloya aktar |
| KAY-020 | Yapı sistemi | Birincil profil çizgiden |
| KAY-021 | Yapı sistemi | Birincil profil noktadan |
| KAY-022 | Yapı sistemi | Birincil profil düzlemlerden |
| KAY-023 | Yapı sistemi | İkincil profil referans düzleminden |
| KAY-024 | Yapı sistemi | İkincil profil iki eleman arasında |
| KAY-025 | Yapı sistemi | Basit köşe yönetimi |
| KAY-026 | Yapı sistemi | İki elemanlı köşe yönetimi |
| KAY-027 | Yapı sistemi | Karmaşık köşe yönetimi |
| KAY-028 | Yapı sistemi | Bağlantı noktasını hizala |
| KAY-029 | Kesim listesi | Liste oluştur |
| KAY-030 | Kesim listesi | Listeyi güncelle |
| KAY-031 | Kesim listesi | Eş gövdeleri grupla |
| KAY-032 | Kesim listesi | Boy ve uç açılarını listele |
| KAY-033 | Kesim listesi | Kesim öğesi özelliği düzenle |
| KAY-034 | Kesim listesi | Satırları sırala |
| KAY-035 | Kesim listesi | Sınır kutusu ölçülerini ekle |

<a id="klp"></a>

## KLP · Kalıp tasarımı ve plastik bağlantılar

**Resmî kaynaklar**  
[Kalıp araçları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Mold_Tools_Toolbar_mold.htm) · [Ayırma çizgisi analizi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_DVE_PARTING_LINE_ANALYSIS.htm) · [Bağlantı unsurları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_fastening_features_toolbar.htm) · [Çıkış analizleri](https://help.solidworks.com/2026/English/SolidWorks/sldworks/r_view_toolbar.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| KLP-001 | Kalıp | Çıkış yönü belirle |
| KLP-002 | Kalıp | Kalıp açısı analizi |
| KLP-003 | Kalıp | Ters açı analizi |
| KLP-004 | Kalıp | Ayırma çizgisi analizi |
| KLP-005 | Kalıp | Çekme payı için ölçekle |
| KLP-006 | Kalıp | Kalıp klasörleri oluştur |
| KLP-007 | Kalıp | Ayırma çizgisi oluştur |
| KLP-008 | Kalıp | Açıklıkları kapat |
| KLP-009 | Kalıp | Ayırma yüzeyi oluştur |
| KLP-010 | Kalıp | Kalıp bloklarını ayır |
| KLP-011 | Kalıp | Maça çıkar |
| KLP-012 | Kalıp | Kalıp boşluğu çıkar |
| KLP-013 | Plastik unsur | Montaj çıkıntısı |
| KLP-014 | Plastik unsur | Geçme kancası |
| KLP-015 | Plastik unsur | Kanca yuvası |
| KLP-016 | Plastik unsur | Havalandırma açıklığı |
| KLP-017 | Plastik unsur | Dudak |
| KLP-018 | Plastik unsur | Kanal |

<a id="prm"></a>

## PRM · Parametrik tasarım ve konfigürasyonlar

Yerleşik konfigürasyon tablosu bağımsız çalışır. Excel tabanlı tasarım tablosu için Microsoft Excel kurulumu gerekir. Optimizasyon kapsamı lisansa bağlıdır.

**Resmî kaynaklar**  
[Denklemler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_EQUATION_MANAGER.htm) · [Konfigürasyon tablosu](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_ModifyCfg_Modify_Configurations.htm) · [Tasarım tablosu](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/c_Design_Table_Configurations.htm) · [Görüntü durumları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Display_States_in_Assemblies.htm) · [Sensörler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Sensors_OH.htm) · [Değerlendirme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Evaluating_Design_Scenarios.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| PRM-001 | Denklemler | Global değişken tanımla |
| PRM-002 | Denklemler | Birimli ifade gir |
| PRM-003 | Denklemler | Ölçüleri birbirine bağla |
| PRM-004 | Denklemler | Matematik işlevi kullan |
| PRM-005 | Denklemler | Koşullu ifade kur |
| PRM-006 | Denklemler | Çözüm sırasını düzenle |
| PRM-007 | Denklemler | Denklem bastır |
| PRM-008 | Denklemler | Denklemi konfigürasyona bağla |
| PRM-009 | Denklemler | Denklem dosyasına bağlan |
| PRM-010 | Varyant | Konfigürasyon ekle |
| PRM-011 | Varyant | Türetilmiş konfigürasyon |
| PRM-012 | Varyant | Etkin konfigürasyonu değiştir |
| PRM-013 | Varyant | Ölçüleri yapılandır |
| PRM-014 | Varyant | Unsur bastırmasını yapılandır |
| PRM-015 | Varyant | Malzemeyi yapılandır |
| PRM-016 | Varyant | Özel özelliği yapılandır |
| PRM-017 | Varyant | Bileşen varyantını seç |
| PRM-018 | Varyant | Montaj ilişkisini yapılandır |
| PRM-019 | Varyant | Görüntü durumunu yapılandır |
| PRM-020 | Varyant | Malzeme listesi parça numarasını yapılandır |
| PRM-021 | Tablo | Yerleşik konfigürasyon tablosu |
| PRM-022 | Tablo | Excel tasarım tablosu |
| PRM-023 | Tablo | Harici tasarım tablosuna bağlan |
| PRM-024 | Tablo | Tabloyla konfigürasyon üret |
| PRM-025 | Tablo | Tabloyla profil boyutu belirle |
| PRM-026 | İzleme | Kütle sensörü |
| PRM-027 | İzleme | Ölçü sensörü |
| PRM-028 | İzleme | Yakınlık sensörü |
| PRM-029 | İzleme | Girişim sensörü |
| PRM-030 | İzleme | Simülasyon verisi sensörü |
| PRM-031 | İzleme | Eşik uyarısı |
| PRM-032 | İzleme | Değişkenlerle tasarım taraması |
| PRM-033 | İzleme | Kısıt ve hedeflerle optimizasyon |

<a id="mon"></a>

## MON · Montaj, yerleşim ve bileşen yönetimi

**Resmî kaynaklar**  
[Montaj komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Assembly_Toolbar.htm) · [Montaj unsurları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Creating_Assembly_Features.htm) · [Bileşen dizileri](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_component_patterns.htm) · [Zincir dizisi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_chain_component_pattern.htm) · [Akıllı bileşenler](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_Smart_Components.htm) · [Çarpışma](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Collision_Detection_SWassy_probs.htm) · [Yerleşim eskizi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_assembly_layout_sketch.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| MON-001 | Yerleştirme | Var olan bileşeni ekle |
| MON-002 | Yerleştirme | Montaj içinde yeni parça |
| MON-003 | Yerleştirme | Montaj içinde alt montaj |
| MON-004 | Yerleştirme | Sanal bileşen oluştur |
| MON-005 | Yerleştirme | Sanal bileşeni dış dosyaya kaydet |
| MON-006 | Yerleştirme | Çoklu bileşen yerleştir |
| MON-007 | Yerleştirme | Bileşen önizleme penceresi |
| MON-008 | Yerleştirme | Bağlantılarıyla kopyala |
| MON-009 | Yerleştirme | Akıllı bileşen tanımla |
| MON-010 | Yerleştirme | Akıllı bileşen ekle |
| MON-011 | Yerleştirme | Bileşen değiştir |
| MON-012 | Yapı | Alt montaj oluştur |
| MON-013 | Yapı | Alt montajı dağıt |
| MON-014 | Yapı | Bileşeni alt montaja taşı |
| MON-015 | Yapı | Bileşeni üst seviyeye çıkar |
| MON-016 | Yapı | Rijit alt montaj |
| MON-017 | Yapı | Esnek alt montaj |
| MON-018 | Yapı | Parçayı esnek yap |
| MON-019 | Yapı | Yerleşim eskizi oluştur |
| MON-020 | Yapı | Montaj bağlamında düzenle |
| MON-021 | Yapı | Dış referansları listele |
| MON-022 | Yapı | Dış bağlantıyı kilitle |
| MON-023 | Yapı | Dış bağlantıyı kes |
| MON-024 | Yapı | Yeni dış referansı engelle |
| MON-025 | Yapı | Montajı çok gövdeli parçaya dönüştür |
| MON-026 | Hareket | Sabitle |
| MON-027 | Hareket | Serbest bırak |
| MON-028 | Hareket | Geçici sabitle |
| MON-029 | Hareket | Geçici grupla |
| MON-030 | Hareket | Serbest taşı |
| MON-031 | Hareket | Eksen boyunca taşı |
| MON-032 | Hareket | XYZ kadar taşı |
| MON-033 | Hareket | Hedef XYZ konumuna taşı |
| MON-034 | Hareket | Serbest döndür |
| MON-035 | Hareket | Belirli eksende döndür |
| MON-036 | Hareket | Açısal değerle döndür |
| MON-037 | Hareket | Çarpışmada dur |
| MON-038 | Hareket | Fiziksel dinamikleri etkinleştir |
| MON-039 | Bileşen dizileri | Doğrusal dizi |
| MON-040 | Bileşen dizileri | Dairesel dizi |
| MON-041 | Bileşen dizileri | Eğri güdümlü dizi |
| MON-042 | Bileşen dizileri | Eskiz güdümlü dizi |
| MON-043 | Bileşen dizileri | Unsur dizisinden bileşen dizisi |
| MON-044 | Bileşen dizileri | Bileşen dizisinden dizi |
| MON-045 | Bileşen dizileri | Zincir bileşen dizisi |
| MON-046 | Bileşen dizileri | Aynalanmış bileşen |
| MON-047 | Bileşen dizileri | Ters el kopyası |
| MON-048 | Bileşen dizileri | Diziyi çöz |
| MON-049 | Bileşen dizileri | Dizi referansını onar |
| MON-050 | Montaj unsurları | Montaj deliği |
| MON-051 | Montaj unsurları | Montajda ekstrüzyonla kes |
| MON-052 | Montaj unsurları | Montajda döndürerek kes |
| MON-053 | Montaj unsurları | Montaj pahı |
| MON-054 | Montaj unsurları | Montaj radyüsü |
| MON-055 | Montaj unsurları | Montaj unsurunun etkileyeceği bileşenleri belirle |
| MON-056 | Montaj unsurları | Unsuru parçaya aktar |
| MON-057 | Montaj unsurları | Kayış ve zincir bağlantısı |

<a id="mat"></a>

## MAT · Montaj ilişkileri

**Resmî kaynaklar**  
[Standart](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Standard_Mates_SWassy.htm) · [Gelişmiş](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_mate_pm_advanced.htm) · [Mekanik](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_mate_pm_mechanical.htm) · [MateXpert](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_DVE_Mate_Diagnostics.htm) · [Montaj komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Assembly_Toolbar.htm) · [Manyetik bağlantılar](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_tools_toolbar.htm) · [SmartMates](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_SmartMates_Overview_SWassy.htm) · [Mate Controller](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_assembly_mate_controller.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| MAT-001 | Standart | Çakışık |
| MAT-002 | Standart | Eşmerkezli |
| MAT-003 | Standart | Paralel |
| MAT-004 | Standart | Dik |
| MAT-005 | Standart | Teğet |
| MAT-006 | Standart | Kilit |
| MAT-007 | Standart | Mesafe |
| MAT-008 | Standart | Açı |
| MAT-009 | Gelişmiş | Profil merkezleme |
| MAT-010 | Gelişmiş | Simetrik |
| MAT-011 | Gelişmiş | Genişlik |
| MAT-012 | Gelişmiş | Yol |
| MAT-013 | Gelişmiş | Doğrusal hareket bağlayıcısı |
| MAT-014 | Gelişmiş | Sınırlı mesafe |
| MAT-015 | Gelişmiş | Sınırlı açı |
| MAT-016 | Mekanik | Kam ve takipçi |
| MAT-017 | Mekanik | Yuva |
| MAT-018 | Mekanik | Menteşe |
| MAT-019 | Mekanik | Dişli oranı |
| MAT-020 | Mekanik | Kremayer ve pinyon |
| MAT-021 | Mekanik | Vida ilişkisi ve adımı |
| MAT-022 | Mekanik | Kardan mafsalı |
| MAT-023 | Yönetim | İlişki yönünü ters çevir |
| MAT-024 | Yönetim | Eşmerkezli dönmeyi kilitle |
| MAT-025 | Yönetim | Hızlı ilişki |
| MAT-026 | Yönetim | SmartMates |
| MAT-027 | Yönetim | Manyetik ilişki |
| MAT-028 | Yönetim | İlişki referansı yayımla |
| MAT-029 | Yönetim | Birden çok bileşeni aynı referansa bağla |
| MAT-030 | Yönetim | İlişkiyi düzenle |
| MAT-031 | Yönetim | İlişkiyi bastır |
| MAT-032 | Yönetim | İlişki öğesini değiştir |
| MAT-033 | Yönetim | Otomatik onar |
| MAT-034 | Yönetim | MateXpert ile çelişki bul |
| MAT-035 | Yönetim | Mate Controller ile konum kaydet |
| MAT-036 | Yönetim | Konumları canlandır |

<a id="buy"></a>

## BUY · Büyük montajlar ve doğrulama

**Resmî kaynaklar**  
[Büyük montaj açma](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_opening_large_assemblies.htm) · [Sadeleştirme](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Simplifying_Large_Assemblies_SWassy.htm) · [SpeedPak](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Creating_a_SpeedPak.htm) · [Montaj görselleştirme](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/c_Assembly_Visualization_Overview.htm) · [Montaj denetimleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Assembly_Toolbar.htm) · [Patlatma](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Exploding_and_Collapsing_an_Exploded_View_parts.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| BUY-001 | Performans | Tam çözümlü aç |
| BUY-002 | Performans | Hafif modda aç |
| BUY-003 | Performans | Büyük tasarım incelemesi |
| BUY-004 | Performans | Seçilen bileşenleri çöz |
| BUY-005 | Performans | SpeedPak konfigürasyonu oluştur |
| BUY-006 | Performans | SpeedPak örneği yerleştir |
| BUY-007 | Performans | Unsurları sadeleştir |
| BUY-008 | Performans | Ayrıntıları kaldır (Defeature) |
| BUY-009 | Performans | Performans değerlendirmesi |
| BUY-010 | İnceleme | Bileşen gizle |
| BUY-011 | İnceleme | Gizli bileşenleri göster |
| BUY-012 | İnceleme | Seçimi yalıt |
| BUY-013 | İnceleme | Montaj şeffaflığı |
| BUY-014 | İnceleme | Zarf bileşeni |
| BUY-015 | İnceleme | Bileşenleri özelliğe göre sırala |
| BUY-016 | İnceleme | Özelliğe göre renklendir |
| BUY-017 | İnceleme | Girişim tespiti |
| BUY-018 | İnceleme | Minimum boşluk denetimi |
| BUY-019 | İnceleme | Delik hizalama denetimi |
| BUY-020 | Patlatma | Patlatılmış görünüm oluştur |
| BUY-021 | Patlatma | Doğrusal adım |
| BUY-022 | Patlatma | Döner adım |
| BUY-023 | Patlatma | Radyal adım |
| BUY-024 | Patlatma | Alt montaj patlatmasını kullan |
| BUY-025 | Patlatma | Akıllı patlatma çizgisi |
| BUY-026 | Patlatma | Elle patlatma çizgisi çiz |
| BUY-027 | Patlatma | Patlatmayı oynat |
| BUY-028 | Patlatma | Montajı topla |
| BUY-029 | Patlatma | Kısaltılmış model görünümü |

<a id="res"></a>

## RES · Teknik resim ve pafta

Otomatik resim komutunun kapsamı servis paketine ve bağlantılı hizmetlere göre değişir. 2026 SP4/FD04 yenilikleri ayrıca belgelenmiştir.

**Resmî kaynaklar**  
[Görünüş komutları](https://help.solidworks.com/2026/english/SolidWorks/Sldworks/r_Drawing_Toolbar.htm) · [Görünüş yönetimi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_views_of_parts_and_assemblies.htm) · [Pafta biçimi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_drawing_sheet_format_size.htm) · [Teknik resim](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_detailing_drawing.htm) · [Otomatik resim](https://help.solidworks.com/2026/english/whatsnew/c_wn2026_drawings_auto_generate_drawings_sp4.htm) · [Detaylandırma modunda PDM](https://help.solidworks.com/2026/English/EnterprisePDM/fileexplorer/c_large_design_review_detailing_mode_addin.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| RES-001 | Pafta | Şablondan pafta oluştur |
| RES-002 | Pafta | Pafta ekle |
| RES-003 | Pafta | Pafta kopyala |
| RES-004 | Pafta | Paftayı sırala |
| RES-005 | Pafta | Boyut seç |
| RES-006 | Pafta | Yatay veya dikey yön seç |
| RES-007 | Pafta | Pafta ölçeği |
| RES-008 | Pafta | Birinci açı izdüşümü |
| RES-009 | Pafta | Üçüncü açı izdüşümü |
| RES-010 | Pafta | Çerçeve düzenle |
| RES-011 | Pafta | Antet oluştur |
| RES-012 | Pafta | Antet alanını özelliklere bağla |
| RES-013 | Pafta | Bölge ızgarası tanımla |
| RES-014 | Görünüş | Model görünüşü |
| RES-015 | Görünüş | Standart üç görünüş |
| RES-016 | Görünüş | İzdüşüm görünüşü |
| RES-017 | Görünüş | Yardımcı görünüş |
| RES-018 | Görünüş | Göreli görünüş |
| RES-019 | Görünüş | Kesit görünüşü |
| RES-020 | Görünüş | Kademeli kesit |
| RES-021 | Görünüş | Hizalanmış kesit |
| RES-022 | Görünüş | Yarım kesit |
| RES-023 | Görünüş | Taşınmış kesit |
| RES-024 | Görünüş | Detay görünüşü |
| RES-025 | Görünüş | Kısmi kesit |
| RES-026 | Görünüş | Kırılmış görünüş |
| RES-027 | Görünüş | Kırpılmış görünüş |
| RES-028 | Görünüş | Alternatif konum |
| RES-029 | Görünüş | Boş görünüş |
| RES-030 | Görünüş | Ön tanımlı görünüş |
| RES-031 | Görünüş | Sac açınımı |
| RES-032 | Görünüş | Patlatılmış montaj |
| RES-033 | Düzenleme | Görünüş hizala |
| RES-034 | Düzenleme | Hizalamayı kaldır |
| RES-035 | Düzenleme | Görünüşü döndür |
| RES-036 | Düzenleme | Konumu kilitle |
| RES-037 | Düzenleme | Görünüş ölçeğini ayarla |
| RES-038 | Düzenleme | Görüntü biçimini ayarla |
| RES-039 | Düzenleme | Teğet kenarı göster veya gizle |
| RES-040 | Düzenleme | Bileşeni görünüşte gizle |
| RES-041 | Düzenleme | Kesit kapsamını seç |
| RES-042 | Düzenleme | Konfigürasyonu değiştir |
| RES-043 | Düzenleme | Modeli değiştir |
| RES-044 | Düzenleme | Görünüşü güncelle |
| RES-045 | Düzenleme | Çizimi tam çöz |
| RES-046 | Düzenleme | Detaylandırma modunda aç |
| RES-047 | Düzenleme | Teknik resmi otomatik üret |

<a id="ant"></a>

## ANT · Ölçüler, toleranslar ve imalat işaretleri

**Resmî kaynaklar**  
[Ölçüler](https://help.solidworks.com/2026/english/solidworks/sldworks/c_dimensions_top.htm) · [Detaylandırma komutları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Annotations_Toolbar.htm) · [Geometrik tolerans](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_DVE_GTOL.htm) · [Detaylandırma](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_detailing_overview.htm) · [Notlar](https://help.solidworks.com/2026/english/solidworks/sldworks/t_create_notes.htm) · [Otomatik ölçülendirme](https://help.solidworks.com/2026/English/SolidWorks/Sldworks/c_Autodimension_a_Drawing.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| ANT-001 | Ölçüler | Model ölçülerini al |
| ANT-002 | Ölçüler | Otomatik ölçülendir |
| ANT-003 | Ölçüler | Akıllı ölçü |
| ANT-004 | Ölçüler | Yatay ölçü |
| ANT-005 | Ölçüler | Düşey ölçü |
| ANT-006 | Ölçüler | Açı |
| ANT-007 | Ölçüler | Çap |
| ANT-008 | Ölçüler | Yarıçap |
| ANT-009 | Ölçüler | Pah ölçüsü |
| ANT-010 | Ölçüler | Yay boyu |
| ANT-011 | Ölçüler | Ordinat ölçüsü |
| ANT-012 | Ölçüler | Yatay ordinat |
| ANT-013 | Ölçüler | Düşey ordinat |
| ANT-014 | Ölçüler | Taban çizgisinden ölçü |
| ANT-015 | Ölçüler | Zincir ölçü |
| ANT-016 | Ölçüler | Referans ölçüsü |
| ANT-017 | Ölçüler | İkili birim |
| ANT-018 | Ölçüler | Ölçüleri otomatik yerleştir |
| ANT-019 | Ölçüler | Ölçüleri hizala |
| ANT-020 | Ölçüler | Ölçüler arası boşluk düzenle |
| ANT-021 | Tolerans | Temel ölçü |
| ANT-022 | Tolerans | Simetrik tolerans |
| ANT-023 | Tolerans | İki yönlü tolerans |
| ANT-024 | Tolerans | Sınır ölçüleri |
| ANT-025 | Tolerans | Minimum sınır |
| ANT-026 | Tolerans | Maksimum sınır |
| ANT-027 | Tolerans | Geçme sınıfı |
| ANT-028 | Tolerans | Geometrik tolerans çerçevesi |
| ANT-029 | Tolerans | Referans elemanı |
| ANT-030 | Tolerans | Referans hedefi |
| ANT-031 | Tolerans | Yüzey pürüzlülüğü |
| ANT-032 | İşaretler | Not |
| ANT-033 | İşaretler | Özelliğe bağlı not |
| ANT-034 | İşaretler | Doğrusal not dizisi |
| ANT-035 | İşaretler | Dairesel not dizisi |
| ANT-036 | İşaretler | Balon |
| ANT-037 | İşaretler | Otomatik balon |
| ANT-038 | İşaretler | Yığılmış balon |
| ANT-039 | İşaretler | Manyetik çizgi |
| ANT-040 | İşaretler | Çok kırıklı kılavuz |
| ANT-041 | İşaretler | Kaynak simgesi |
| ANT-042 | İşaretler | Kaynak dikişi taraması |
| ANT-043 | İşaretler | Uç işlemi |
| ANT-044 | İşaretler | Delik çağrısı |
| ANT-045 | İşaretler | Kozmetik diş |
| ANT-046 | İşaretler | Merkez işareti |
| ANT-047 | İşaretler | Merkez çizgisi |
| ANT-048 | İşaretler | Pim simgesi |
| ANT-049 | İşaretler | Alan taraması |
| ANT-050 | İşaretler | Alan dolgusu |
| ANT-051 | İşaretler | Revizyon simgesi |
| ANT-052 | İşaretler | Revizyon bulutu |
| ANT-053 | İşaretler | Konum etiketi |
| ANT-054 | İşaretler | Detaylandırmaları gizle ve göster |

<a id="bom"></a>

## BOM · Tablolar ve malzeme listesi

**Resmî kaynaklar**  
[Tablo türleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_tables_overview.htm) · [Malzeme listesi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Bill_of_Materials1.htm) · [Varyanta göre adet](https://help.solidworks.com/2026/English/SolidWorks/sldworks/t_displaying_config_quantities_boms.htm) · [Kesim listesini sıralama](https://help.solidworks.com/2026/english/SolidWorks/Sldworks/t_weldment_cut_lists_sorting.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| BOM-001 | Malzeme listesi | Üst düzey bileşenler |
| BOM-002 | Malzeme listesi | Yalnız parçalar |
| BOM-003 | Malzeme listesi | Girintili alt montajlar |
| BOM-004 | Malzeme listesi | Excel tabanlı liste |
| BOM-005 | Malzeme listesi | Konfigürasyon bazlı adet |
| BOM-006 | Malzeme listesi | Sütunu model özelliğine bağla |
| BOM-007 | Malzeme listesi | Kalem numarası ata |
| BOM-008 | Malzeme listesi | Bileşeni liste dışı bırak |
| BOM-009 | Malzeme listesi | Aynı bileşenleri grupla |
| BOM-010 | Malzeme listesi | Balonları listeye bağla |
| BOM-011 | Diğer tablolar | Revizyon |
| BOM-012 | Diğer tablolar | Delik |
| BOM-013 | Diğer tablolar | Kaynaklı parça kesim listesi |
| BOM-014 | Diğer tablolar | Tasarım |
| BOM-015 | Diğer tablolar | Genel |
| BOM-016 | Diğer tablolar | Antet |
| BOM-017 | Diğer tablolar | Kaynak |
| BOM-018 | Diğer tablolar | Büküm |
| BOM-019 | Diğer tablolar | Zımba |
| BOM-020 | Diğer tablolar | Genel tolerans |
| BOM-021 | Düzenleme | Şablon seç |
| BOM-022 | Düzenleme | Sabitleme noktası belirle |
| BOM-023 | Düzenleme | Satır ekle |
| BOM-024 | Düzenleme | Sütun ekle |
| BOM-025 | Düzenleme | Satır ve sütun sırasını değiştir |
| BOM-026 | Düzenleme | Sırala |
| BOM-027 | Düzenleme | Hücreleri birleştir |
| BOM-028 | Düzenleme | Tabloyu böl |
| BOM-029 | Düzenleme | Denklem ekle |
| BOM-030 | Düzenleme | Tabloyu dosyaya kaydet |
| BOM-031 | Düzenleme | Tablo şablonu oluştur |

<a id="akt"></a>

## AKT · Dosya çeviricileri, tersine mühendislik ve 3B baskı

Biçimlerin okuma ve yazma yetenekleri farklıdır. Örneğin CATIA V5 çeviricisi için 2026 yardımında Design Premium ve Ultimate belirtilir. FeatureWorks ve ScanTo3D eklenti araçlarıdır.

**Resmî kaynaklar**  
[Dosya türleri ve sürümleri](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_import_export_file_information.htm) · [İçe ve dışa aktarım](https://help.solidworks.com/2026/english/solidworks/sldworks/c_Importing-Exporting_SOLIDWORKS_Documents.htm) · [3D Interconnect](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_sw_3d_interconnect.htm) · [İçe aktarım onarımı](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Import_Diagnostics_Overview.htm) · [FeatureWorks](https://help.solidworks.com/2026/English/SolidWorks/fworks/c_automatic_versus_interactive_feature_recognition.htm) · [ScanTo3D](https://help.solidworks.com/2026/english/solidworks/ScanTo3D/c_Scanto3d_overview.htm) · [Print3D](https://help.solidworks.com/2026/english/solidworks/sldworks/HIDD_DVE_3DPRINT_PREVIEW.htm) · [STEP ayarları](https://help.solidworks.com/2026/english/solidworks/sldworks/HIDD_EXPORT_OPTIONS_STEP.htm) · [Ağ dönüşümü](https://help.solidworks.com/2026/english/solidworks/sldworks/t_convert_mesh_brep_standard_brep.htm) · [Baskı dosyaları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_exporting_3D_print_files_impexp.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| AKT-001 | Nötr biçimler | STEP parçası aç |
| AKT-002 | Nötr biçimler | STEP montajı aç |
| AKT-003 | Nötr biçimler | STEP olarak kaydet |
| AKT-004 | Nötr biçimler | STEP AP203 |
| AKT-005 | Nötr biçimler | STEP AP214 |
| AKT-006 | Nötr biçimler | IGES içe aktar |
| AKT-007 | Nötr biçimler | IGES dışa aktar |
| AKT-008 | Nötr biçimler | Parasolid metin |
| AKT-009 | Nötr biçimler | Parasolid ikili |
| AKT-010 | Nötr biçimler | ACIS SAT |
| AKT-011 | Nötr biçimler | IFC içe aktar |
| AKT-012 | Nötr biçimler | IFC dışa aktar |
| AKT-013 | Nötr biçimler | 3D XML dışa aktar |
| AKT-014 | 2B ve yayın | DXF içe aktar |
| AKT-015 | 2B ve yayın | DWG içe aktar |
| AKT-016 | 2B ve yayın | DXF dışa aktar |
| AKT-017 | 2B ve yayın | DWG dışa aktar |
| AKT-018 | 2B ve yayın | Katman eşleştir |
| AKT-019 | 2B ve yayın | PDF çıktısı |
| AKT-020 | 2B ve yayın | eDrawings yayımla |
| AKT-021 | 2B ve yayın | Görünüşü resim olarak kaydet |
| AKT-022 | Yerli CAD verisi | Inventor içe aktar |
| AKT-023 | Yerli CAD verisi | Creo ve Pro/ENGINEER içe aktar |
| AKT-024 | Yerli CAD verisi | CATIA V5 içe aktar |
| AKT-025 | Yerli CAD verisi | NX içe aktar |
| AKT-026 | Yerli CAD verisi | Solid Edge içe aktar |
| AKT-027 | Yerli CAD verisi | 3D Interconnect bağlantısı kur |
| AKT-028 | Yerli CAD verisi | Bağlı modeli güncelle |
| AKT-029 | Yerli CAD verisi | Dış bağlantıyı kes |
| AKT-030 | Onarım | Hatalı yüzleri bul |
| AKT-031 | Onarım | Yüz boşluklarını bul |
| AKT-032 | Onarım | İçe alınan geometriyi onar |
| AKT-033 | Onarım | Otomatik unsur tanı |
| AKT-034 | Onarım | Etkileşimli unsur tanı |
| AKT-035 | Onarım | Nokta bulutu al |
| AKT-036 | Onarım | ScanTo3D ile ağı hazırla |
| AKT-037 | Onarım | Ağdan yüzey uydur |
| AKT-038 | Onarım | Ağdan eğri çıkar |
| AKT-039 | Ağ ve baskı | STL içe aktar |
| AKT-040 | Ağ ve baskı | STL dışa aktar |
| AKT-041 | Ağ ve baskı | 3MF dışa aktar |
| AKT-042 | Ağ ve baskı | Ağ gövdesine dönüştür |
| AKT-043 | Ağ ve baskı | Ağ gövdesini bölütle |
| AKT-044 | Ağ ve baskı | Üçgen sayısını azalt |
| AKT-045 | Ağ ve baskı | Ağ BREP’ini klasik BREP’e dönüştür |
| AKT-046 | Ağ ve baskı | 3B doku oluştur |
| AKT-047 | Ağ ve baskı | Yazıcı hacmini belirle |
| AKT-048 | Ağ ve baskı | Baskı yönünü seç |
| AKT-049 | Ağ ve baskı | Baskı ölçeğini ayarla |
| AKT-050 | Ağ ve baskı | Destek gerektiren alanları göster |

<a id="olc"></a>

## OLC · Ölçüm, karşılaştırma ve tasarım denetimi

Utilities, Design Checker ve belirli tasarım etütlerinde paket veya eklenti koşulları bulunur.

**Resmî kaynaklar**  
[Değerlendirme araçları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_tools_toolbar.htm) · [Ölçüm](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_using_the_measure_tool.htm) · [Utilities](https://help.solidworks.com/2026/english/solidworks/sldworks/c_solidworks_utilities_overview.htm) · [Design Checker](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_TASK_DESIGN_CHECKER.htm) · [Malzeme](https://help.solidworks.com/2026/english/SolidWorks/cworks/t_custom_material_creating.htm) · [Tasarım optimizasyonu](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_Performing_Optimization.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| OLC-001 | Ölçüm | İki nokta arası uzaklık |
| OLC-002 | Ölçüm | Eksenlere göre uzaklık bileşenleri |
| OLC-003 | Ölçüm | En kısa uzaklık |
| OLC-004 | Ölçüm | Yay merkezi aralığı |
| OLC-005 | Ölçüm | Açı |
| OLC-006 | Ölçüm | Kenar uzunluğu |
| OLC-007 | Ölçüm | Çevre |
| OLC-008 | Ölçüm | Yüz alanı |
| OLC-009 | Ölçüm | Hacim |
| OLC-010 | Ölçüm | Kütle |
| OLC-011 | Ölçüm | Yoğunluk |
| OLC-012 | Ölçüm | Ağırlık merkezi |
| OLC-013 | Ölçüm | Atalet momentleri |
| OLC-014 | Ölçüm | Asal eksenler |
| OLC-015 | Ölçüm | Kesit alanı |
| OLC-016 | Ölçüm | Kesit özellikleri |
| OLC-017 | Malzeme | Kütüphaneden malzeme seç |
| OLC-018 | Malzeme | Gövdeye malzeme ata |
| OLC-019 | Malzeme | Özel malzeme oluştur |
| OLC-020 | Malzeme | Malzeme özelliklerini değiştir |
| OLC-021 | Malzeme | Malzeme kütüphanesi oluştur |
| OLC-022 | Kontrol | Katı geçerliliği |
| OLC-023 | Kontrol | Açık kenar denetimi |
| OLC-024 | Kontrol | Küçük yüz ve kısa kenar analizi |
| OLC-025 | Kontrol | Kalınlık analizi |
| OLC-026 | Kontrol | Simetri kontrolü |
| OLC-027 | Kontrol | Tasarım etüdü |
| OLC-028 | Kontrol | Parametre optimizasyonu |
| OLC-029 | Utilities | Belge karşılaştır |
| OLC-030 | Utilities | Unsur karşılaştır |
| OLC-031 | Utilities | Geometri karşılaştır |
| OLC-032 | Utilities | Malzeme listesi karşılaştır |
| OLC-033 | Utilities | Gövde karşılaştır |
| OLC-034 | Utilities | 3B ürün tanımı karşılaştır |
| OLC-035 | Utilities | Unsur bul ve değiştir |
| OLC-036 | Utilities | Özellik aktar |
| OLC-037 | Utilities | Gelişmiş seçim |
| OLC-038 | Utilities | Rapor yönetimi |
| OLC-039 | Design Checker | Denetim kuralları oluştur |
| OLC-040 | Design Checker | Örnek belgeden kural öğren |
| OLC-041 | Design Checker | Etkin belgeyi denetle |
| OLC-042 | Design Checker | Var olan dosyaya göre denetle |
| OLC-043 | Design Checker | Notlarda bul ve değiştir |
| OLC-044 | Design Checker | Yazım denetimi |

<a id="std"></a>

## STD · Toolbox ve akıllı bağlantı elemanları

Toolbox bir eklentidir. Temsili dişli modelleri imalat için kesin evolvent diş profilini sağlamaz. Bağlantı elemanlarının vida dişi ayrıntısı sınırlıdır.

**Resmî kaynaklar**  
[Toolbox](https://help.solidworks.com/2026/English/SolidWorks/toolbox/c_toolbox_overview.htm) · [Smart Fasteners](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_Smart_Fasteners_Overview.htm) · [Bağlantı ayarları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_NEW_SMARTFASTENER_DLG.htm) · [Kiriş hesabı](https://help.solidworks.com/2026/English/SolidWorks/toolbox/t_toolbox_beam_calculations.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| STD-001 | Toolbox kütüphanesi | Standart seç |
| STD-002 | Toolbox kütüphanesi | Seri seç |
| STD-003 | Toolbox kütüphanesi | Boyut seç |
| STD-004 | Toolbox kütüphanesi | Firma standardı oluştur |
| STD-005 | Toolbox kütüphanesi | Yeni boyutu konfigürasyon olarak kaydet |
| STD-006 | Toolbox kütüphanesi | Yeni boyutu ayrı dosya olarak kaydet |
| STD-007 | Toolbox kütüphanesi | Kütüphane parçasını montaja ekle |
| STD-008 | Standart parçalar | Rulman |
| STD-009 | Standart parçalar | Cıvata |
| STD-010 | Standart parçalar | Vida |
| STD-011 | Standart parçalar | Somun |
| STD-012 | Standart parçalar | Pul |
| STD-013 | Standart parçalar | Pim |
| STD-014 | Standart parçalar | Segman |
| STD-015 | Standart parçalar | Sac bağlantı elemanı |
| STD-016 | Standart parçalar | Delme burcu |
| STD-017 | Standart parçalar | Dişli |
| STD-018 | Standart parçalar | Zincir dişlisi |
| STD-019 | Standart parçalar | Triger kasnağı |
| STD-020 | Standart parçalar | Kam |
| STD-021 | Standart parçalar | Yapısal profil |
| STD-022 | Akıllı bağlantı | Deliği tanı |
| STD-023 | Akıllı bağlantı | Delik serisini tanı |
| STD-024 | Akıllı bağlantı | Delik dizisine bağlantı elemanı yerleştir |
| STD-025 | Akıllı bağlantı | Bağlantı çapını seç |
| STD-026 | Akıllı bağlantı | Boyu ayarla |
| STD-027 | Akıllı bağlantı | Baş tarafına pul ekle |
| STD-028 | Akıllı bağlantı | Karşı tarafa pul ekle |
| STD-029 | Akıllı bağlantı | Somun ekle |
| STD-030 | Akıllı bağlantı | Bağlantı grubunu düzenle |
| STD-031 | Hesap araçları | Kiriş gerilmesi |
| STD-032 | Hesap araçları | Kiriş sehimi |
| STD-033 | Hesap araçları | Rulman kapasitesi |
| STD-034 | Hesap araçları | Rulman ömrü |
| STD-035 | Hesap araçları | Standart kanal açma |

<a id="rot"></a>

## ROT · Boru, hortum ve kablo güzergâhları

Routing, Design Premium kapsamında veya ayrı lisansla sunulabilir.

**Resmî kaynaklar**  
[Güzergâh türleri](https://help.solidworks.com/2026/english/SolidWorks/sldpiping/c_route_types.htm) · [Boru ve hortum](https://help.solidworks.com/2026/english/swtutorialonline/SOLIDWORKS_Routing_-_Pipes_and_Tubes.htm) · [Kütüphane yönetimi](https://help.solidworks.com/2026/english/SolidWorks/sldpiping/HIDD_ROUTING_LIB_WIZARD_MAIN_DLG.htm) · [Kablo açınımı](https://help.solidworks.com/2026/English/SolidWorks/sldpiping/t_create_flatten_route.htm) · [Açınım resmi](https://help.solidworks.com/2026/english/SolidWorks/sldpiping/r_flatten_route_drawing_property_manager.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| ROT-001 | Routing | Güzergâh şablonu |
| ROT-002 | Routing | Güzergâh kütüphanesi |
| ROT-003 | Routing | Bağlantı noktası |
| ROT-004 | Routing | Güzergâh noktası |
| ROT-005 | Routing | Otomatik yol |
| ROT-006 | Routing | Elle yol |
| ROT-007 | Routing | Branşman |
| ROT-008 | Routing | Bağlantı elemanı ekle |
| ROT-009 | Routing | Kütüphane bileşeni oluştur |
| ROT-010 | Hat türleri | Rijit boru |
| ROT-011 | Hat türleri | Esnek hortum |
| ROT-012 | Hat türleri | Tel |
| ROT-013 | Hat türleri | Kablo |
| ROT-014 | Hat türleri | Kablo tavası |
| ROT-015 | Hat türleri | Kanal |
| ROT-016 | Hat türleri | Elektrik borusu |
| ROT-017 | Hat türleri | Şerit kablo |
| ROT-018 | Hat türleri | Esnek kablo |
| ROT-019 | Hat türleri | Özel dairesel kesit |
| ROT-020 | Hat türleri | Özel dikdörtgen kesit |
| ROT-021 | Çıktılar | Boru uzunluğu |
| ROT-022 | Çıktılar | Kablo boyu |
| ROT-023 | Çıktılar | Malzeme listesi |
| ROT-024 | Çıktılar | Otomatik balonlama |
| ROT-025 | Çıktılar | Kablo demetini düzleştir |
| ROT-026 | Çıktılar | Açınım teknik resmi |

<a id="elk"></a>

## ELK · Elektrik ve elektronik tasarım

Electrical Schematic ve Electrical 3D ayrı ürünlerdir. CircuitWorks, ECAD–MCAD veri alışverişi için kullanılan bir eklentidir.

**Resmî kaynaklar**  
[Electrical Schematic](https://www.solidworks.com/product/solidworks-electrical-schematic) · [Electrical 3D](https://www.solidworks.com/product/solidworks-electrical-3d) · [Raporlar](https://help.solidworks.com/2026/english/swelec/r_swelec_report_design_rule_management.htm) · [CircuitWorks](https://www.solidworks.com/product/circuitworks-for-solidworks) · [Kablolar](https://help.solidworks.com/2026/english/swelec/c_swelec_about_cables.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| ELK-001 | Electrical Schematic | Tek hat şeması |
| ELK-002 | Electrical Schematic | Çok hatlı şema |
| ELK-003 | Electrical Schematic | Karma şema |
| ELK-004 | Electrical Schematic | Sembol kütüphanesi |
| ELK-005 | Electrical Schematic | Üretici parça verisi |
| ELK-006 | Electrical Schematic | Kablo tanımı |
| ELK-007 | Electrical Schematic | Damar ataması |
| ELK-008 | Electrical Schematic | Tel numaralandırma |
| ELK-009 | Electrical Schematic | Bileşen etiketi |
| ELK-010 | Electrical Schematic | Çapraz referans |
| ELK-011 | Electrical Schematic | Klemens sırası |
| ELK-012 | Electrical Schematic | Klemens çizimi |
| ELK-013 | Electrical Schematic | Pano yerleşimi |
| ELK-014 | Electrical Schematic | Proje raporu |
| ELK-015 | Electrical Schematic | Tasarım kuralı denetimi |
| ELK-016 | Electrical 3D | Şemadaki parçayı 3B bileşene bağla |
| ELK-017 | Electrical 3D | Panoya cihaz yerleştir |
| ELK-018 | Electrical 3D | 3B kablo güzergâhı |
| ELK-019 | Electrical 3D | 3B tel güzergâhı |
| ELK-020 | Electrical 3D | Kablo demeti güzergâhı |
| ELK-021 | Electrical 3D | Gerçek hat uzunluğunu hesapla |
| ELK-022 | Electrical 3D | Şema ve mekanik modeli eşitle |
| ELK-023 | CircuitWorks | ECAD kart verisi al |
| ELK-024 | CircuitWorks | Kartı 3B montaja dönüştür |
| ELK-025 | CircuitWorks | Elektronik bileşeni mekanik modelle eşleştir |
| ELK-026 | CircuitWorks | Bileşen kütüphanesi yönet |
| ELK-027 | CircuitWorks | Kart değişikliklerini karşılaştır |
| ELK-028 | CircuitWorks | Değişiklikleri ECAD’e geri aktar |

<a id="pmi"></a>

## PMI · Model tabanlı tanım ve tolerans analizi

MBD yayınlama ve TolAnalyst lisansları ayrıca değerlendirilir.

**Resmî kaynaklar**  
[DimXpert](https://help.solidworks.com/2026/english/SolidWorks/sldworks/t_using_dimxpert.htm) · [TolAnalyst](https://help.solidworks.com/2026/english/SolidWorks/tolanalyst/c_TolAnalyst_Overview.htm) · [MBD](https://www.solidworks.com/product/solidworks-mbd) · [3B görünümler](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_3D_views_for_model_based_definition.htm) · [Model yayınlama](https://help.solidworks.com/2026/english/solidworks/sldworks/c_publishing_models.htm) · [STEP AP242](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_publish_step242.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| PMI-001 | DimXpert | Ölçülendirilecek unsuru tanı |
| PMI-002 | DimXpert | Boyut ölçüsü |
| PMI-003 | DimXpert | Konum ölçüsü |
| PMI-004 | DimXpert | Referans elemanı |
| PMI-005 | DimXpert | Geometrik tolerans |
| PMI-006 | DimXpert | Otomatik ölçülendirme şeması |
| PMI-007 | DimXpert | Kısıt durumunu göster |
| PMI-008 | DimXpert | Tolerans unsuru filtresi |
| PMI-009 | TolAnalyst | İki unsur arasında kritik ölçü tanımla |
| PMI-010 | TolAnalyst | Montaj sırası tanımla |
| PMI-011 | TolAnalyst | Montaj kısıtlarını belirle |
| PMI-012 | TolAnalyst | Tolerans yığılmasını çöz |
| PMI-013 | TolAnalyst | En kötü durum sınırlarını incele |
| PMI-014 | TolAnalyst | Katkı yapan ölçüleri sırala |
| PMI-015 | MBD | 3B açıklama görünüşü |
| PMI-016 | MBD | 3B PMI oluştur |
| PMI-017 | MBD | 3B görünüm yakala |
| PMI-018 | MBD | 3B görünümü güncelle |
| PMI-019 | MBD | Kesit durumunu kaydet |
| PMI-020 | MBD | Görünümde malzeme listesi |
| PMI-021 | MBD | Yayın şablonu özelleştir |
| PMI-022 | MBD | 3B PDF yayımla |
| PMI-023 | MBD | eDrawings yayımla |
| PMI-024 | MBD | STEP AP242 ile PMI aktar |

<a id="cam"></a>

## CAM · SOLIDWORKS CAM

2026 yardımına göre CAM Standard, aktif SOLIDWORKS Subscription Service kapsamındaki Design lisanslarıyla gelir. CAM Professional ayrı satın alınır. 3+2 eksen maddesi indekslemeli işlemeyi ifade eder.

**Resmî kaynaklar**  
[2026 sürüm ve lisans bilgisi](https://help.solidworks.com/2026/English/WhatsNew/c_wn_cam.htm) · [CAM paketleri](https://www.solidworks.com/product/solidworks-cam) · [Standard işlevleri](https://www.solidworks.com/certifications/cam-cswp-cam) · [Standard eğitimi](https://www.solidworks.com/support/training/solidworks-cam-standard) · [Professional eğitimi](https://www.solidworks.com/support/training/solidworks-cam-professional) · [Torna yeniliği](https://help.solidworks.com/2026/english/WhatsNew/c_wn2026_cam_bar_break_chamfers.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| CAM-001 | Standard · kurulum | Tezgâh tanımla |
| CAM-002 | Standard · kurulum | İş parçası stoğunu tanımla |
| CAM-003 | Standard · kurulum | İş koordinat sistemini belirle |
| CAM-004 | Standard · kurulum | Bağlama yönünü belirle |
| CAM-005 | Standard · kurulum | Takım tanımla |
| CAM-006 | Standard · kurulum | Takım parametrelerini değiştir |
| CAM-007 | Standard · kurulum | Teknoloji veritabanı yönet |
| CAM-008 | Standard · kurulum | İşleme kuralları tanımla |
| CAM-009 | Standard · kurulum | Toleransa dayalı işleme |
| CAM-010 | Standard · tanıma | Otomatik unsur tanıma |
| CAM-011 | Standard · tanıma | Etkileşimli unsur tanıma |
| CAM-012 | Standard · tanıma | İşlenebilir unsurları çıkar |
| CAM-013 | Standard · tanıma | İşlenebilir unsuru elle oluştur |
| CAM-014 | Standard · tanıma | İşleme sınırı tanımla |
| CAM-015 | Standard · tanıma | Kaçınılacak alan tanımla |
| CAM-016 | Standard · tanıma | Operasyon planı üret |
| CAM-017 | Standard · tanıma | Operasyon planını kaydet |
| CAM-018 | Standard · tanıma | Operasyon sırasını düzenle |
| CAM-019 | Standard · frezeleme | 2,5 eksen kaba frezeleme |
| CAM-020 | Standard · frezeleme | Kontur finişi |
| CAM-021 | Standard · frezeleme | Alın frezeleme |
| CAM-022 | Standard · frezeleme | Cep boşaltma |
| CAM-023 | Standard · frezeleme | Kenar yuvarlama |
| CAM-024 | Standard · frezeleme | Pah frezeleme |
| CAM-025 | Standard · frezeleme | Yazı kazıma |
| CAM-026 | Standard · delikler | Punta delme |
| CAM-027 | Standard · delikler | Delik delme |
| CAM-028 | Standard · delikler | Silindirik havşa işleme |
| CAM-029 | Standard · delikler | Konik havşa işleme |
| CAM-030 | Standard · delikler | Çok kademeli delik işleme |
| CAM-031 | Standard · delikler | Kılavuz çekme |
| CAM-032 | Standard · delikler | Raybalama |
| CAM-033 | Standard · çıktı | Kesme parametrelerini düzenle |
| CAM-034 | Standard · çıktı | Takım yolu oluştur |
| CAM-035 | Standard · çıktı | Takım yolunu değiştir |
| CAM-036 | Standard · çıktı | Tasarım değişikliğine göre güncelle |
| CAM-037 | Standard · çıktı | Takım yolunu canlandır |
| CAM-038 | Standard · çıktı | Son işlemciyle NC kodu üret |
| CAM-039 | Professional | Montaj içinde frezeleme |
| CAM-040 | Professional | Fikstürle işleme hazırlığı |
| CAM-041 | Professional | CAM konfigürasyonları |
| CAM-042 | Professional | VoluMill ile yüksek verimli kaba işleme |
| CAM-043 | Professional | İndekslemeli 3+2 eksen |
| CAM-044 | Professional | İki eksenli tornalama |
| CAM-045 | Professional | Torna takım yolu düzenleme |
| CAM-046 | Professional | Torna son işlemi |
| CAM-047 | Professional | Çubuk stokta koparma pahı |

<a id="kal"></a>

## KAL · Muayene, üretilebilirlik ve maliyet

Inspection ayrı ürün ailesidir. Sürüm ve pakete göre ölçüm yönetimi değişir. SustainabilityXpress tek katılı parça değerlendirmesine odaklanır.

**Resmî kaynaklar**  
[Inspection](https://www.solidworks.com/product/solidworks-inspection) · [DFMXpress](https://help.solidworks.com/2026/English/SolidWorks/DFMXpress/c_DFMXpress_overview.htm) · [Üretim kuralları](https://help.solidworks.com/2026/english/SolidWorks/DFMXpress/t_rules_configuring.htm) · [Costing](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_costing_top.htm) · [Maliyet yöntemi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_how_costing_works.htm) · [Sustainability](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Sustainability_Products.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| KAL-001 | Inspection | Teknik resim karakteristiği çıkar |
| KAL-002 | Inspection | 3B PMI’dan karakteristik çıkar |
| KAL-003 | Inspection | Otomatik balonla |
| KAL-004 | Inspection | Balonları yeniden numaralandır |
| KAL-005 | Inspection | Ölçüm değerlerini kaydet |
| KAL-006 | Inspection | Kontrol formu hazırla |
| KAL-007 | Inspection | İlk numune raporu oluştur |
| KAL-008 | Inspection | Boyutsal sonuçları karşılaştır |
| KAL-009 | DFMXpress | Üretim yöntemi seç |
| KAL-010 | DFMXpress | İmalat kuralı tanımla |
| KAL-011 | DFMXpress | Üretilebilirlik denetimi |
| KAL-012 | DFMXpress | Sorunlu geometrileri listele |
| KAL-013 | Costing | Malzeme maliyeti |
| KAL-014 | Costing | Stok maliyeti |
| KAL-015 | Costing | Tezgâh maliyeti |
| KAL-016 | Costing | Kurulum maliyeti |
| KAL-017 | Costing | İşlem maliyeti |
| KAL-018 | Costing | Özel işlem ekleme |
| KAL-019 | Costing | Teklif raporu |
| KAL-020 | Costing | Sac maliyeti |
| KAL-021 | Costing | Talaşlı imalat maliyeti |
| KAL-022 | Costing | Kaynaklı imalat maliyeti |
| KAL-023 | Costing | Plastik enjeksiyon maliyeti |
| KAL-024 | Costing | Döküm maliyeti |
| KAL-025 | Costing | 3B baskı maliyeti |
| KAL-026 | Costing | Montaj maliyeti |
| KAL-027 | Sustainability | Malzeme seçimi |
| KAL-028 | Sustainability | Üretim bölgesi |
| KAL-029 | Sustainability | Kullanım bölgesi |
| KAL-030 | Sustainability | Taşıma senaryosu |
| KAL-031 | Sustainability | Karbon ayak izi |
| KAL-032 | Sustainability | Enerji tüketimi |
| KAL-033 | Sustainability | Hava asitlenmesi |
| KAL-034 | Sustainability | Su ötrofikasyonu |
| KAL-035 | Sustainability | Referans tasarımla karşılaştırma |

<a id="hrk"></a>

## HRK · Animasyon ve mekanizma analizi

Animasyon, temel hareket ve Motion Analysis ayrı çözüm düzeyleridir. Son grup için Motion eklentisi ve uygun lisans gerekir.

**Resmî kaynaklar**  
[Hareket etütleri](https://help.solidworks.com/2026/english/SolidWorks/motionstudies/c_Introduction_to_Motion_Studies.htm) · [Animasyon sihirbazı](https://help.solidworks.com/2026/english/SolidWorks/MotionStudies/HIDD_ANIMATIONWIZARD.htm) · [Hareket öğeleri](https://help.solidworks.com/2026/english/SolidWorks/motionstudies/c_motion_study_elements_overview.htm) · [Olay tabanlı analiz](https://help.solidworks.com/2026/english/SolidWorks/motionstudies/c_event_based_motion_overview.htm) · [Motorlar](https://help.solidworks.com/2026/english/SolidWorks/motionstudies/HIDD_DVE_AEMSIM_MOTORS_NEW.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| HRK-001 | Animasyon | Yeni hareket etüdü |
| HRK-002 | Animasyon | Zaman çizelgesi |
| HRK-003 | Animasyon | Anahtar kare |
| HRK-004 | Animasyon | Bileşen hareketi |
| HRK-005 | Animasyon | Model dönüşü |
| HRK-006 | Animasyon | Patlatma animasyonu |
| HRK-007 | Animasyon | Toplama animasyonu |
| HRK-008 | Animasyon | Kamera geçişi |
| HRK-009 | Animasyon | Görünürlük değişimi |
| HRK-010 | Animasyon | Hareket sonucunu animasyona al |
| HRK-011 | Animasyon | Animasyonu dışa aktar |
| HRK-012 | Temel hareket | Döner motor |
| HRK-013 | Temel hareket | Doğrusal motor |
| HRK-014 | Temel hareket | Yerçekimi |
| HRK-015 | Temel hareket | Doğrusal yay |
| HRK-016 | Temel hareket | Burulma yayı |
| HRK-017 | Temel hareket | Katı gövde teması |
| HRK-018 | Motion Analysis | Sönümleyici |
| HRK-019 | Motion Analysis | Kuvvet |
| HRK-020 | Motion Analysis | Tork |
| HRK-021 | Motion Analysis | Sürtünme |
| HRK-022 | Motion Analysis | Hareket profili |
| HRK-023 | Motion Analysis | Olay tabanlı görev |
| HRK-024 | Motion Analysis | Hareket çözümü |
| HRK-025 | Motion Analysis | Konum grafiği |
| HRK-026 | Motion Analysis | Hız grafiği |
| HRK-027 | Motion Analysis | İvme grafiği |
| HRK-028 | Motion Analysis | Tepki kuvveti |
| HRK-029 | Motion Analysis | Motor torku |
| HRK-030 | Motion Analysis | Hareket sonucunu yapısal analize aktar |

<a id="fea"></a>

## FEA · Yapısal ve termal analiz

SimulationXpress kısıtlı bir başlangıç aracıdır. Simulation Standard, Professional ve Premium düzeylerinin etüt ve çözücü kapsamları farklıdır.

**Resmî kaynaklar**  
[SimulationXpress](https://help.solidworks.com/2026/English/SolidWorks/cosmosxpresshelp/c_Overview_of_SOLIDWORKS_SimulationXpress.htm) · [Simülasyon etütleri](https://help.solidworks.com/2026/english/SolidWorks/cworks/c_Simulation_Studies.htm) · [Simulation ürün karşılaştırması](https://www.solidworks.com/product/solidworks-simulation) · [Frekans](https://help.solidworks.com/2026/english/solidworks/sldworks/c_Frequency_Analysis.htm) · [Doğrusal olmayan analiz](https://help.solidworks.com/2026/English/SolidWorks/Cworks/c_Performing_Nonlinear_Analysis.htm) · [Topoloji](https://help.solidworks.com/2026/english/SolidWorks/cworks/hidd_topology_options.htm) · [Isıl analiz](https://help.solidworks.com/2026/English/SolidWorks/cosmosxpresshelp/c_Thermal_Analysis.htm)

| Kod | Grup | İşlev |
| --- | --- | --- |
| FEA-001 | SimulationXpress | Tek gövdede malzeme ata |
| FEA-002 | SimulationXpress | Sabitleme seç |
| FEA-003 | SimulationXpress | Kuvvet veya basınç uygula |
| FEA-004 | SimulationXpress | Doğrusal statik çöz |
| FEA-005 | SimulationXpress | İlk gerilme raporunu üret |
| FEA-006 | Simulation · hazırlık | Katı eleman |
| FEA-007 | Simulation · hazırlık | Kabuk eleman |
| FEA-008 | Simulation · hazırlık | Kiriş eleman |
| FEA-009 | Simulation · hazırlık | Karma ağ |
| FEA-010 | Simulation · hazırlık | Malzeme ata |
| FEA-011 | Simulation · hazırlık | Fikstür tanımla |
| FEA-012 | Simulation · hazırlık | Basınç |
| FEA-013 | Simulation · hazırlık | Kuvvet |
| FEA-014 | Simulation · hazırlık | Yerçekimi |
| FEA-015 | Simulation · hazırlık | Tork |
| FEA-016 | Simulation · hazırlık | Sıcaklık yükü |
| FEA-017 | Simulation · hazırlık | Bağlı temas |
| FEA-018 | Simulation · hazırlık | Penetrasyonsuz temas |
| FEA-019 | Simulation · hazırlık | Otomatik temas algılama |
| FEA-020 | Simulation · hazırlık | Cıvata bağlantısı |
| FEA-021 | Simulation · hazırlık | Pim bağlantısı |
| FEA-022 | Simulation · hazırlık | Yay bağlantısı |
| FEA-023 | Simulation · hazırlık | Ağ oluştur |
| FEA-024 | Simulation · hazırlık | Yerel ağ incelt |
| FEA-025 | Simulation · etüt | Doğrusal statik |
| FEA-026 | Simulation · etüt | Yorulma |
| FEA-027 | Simulation · etüt | Doğal frekans |
| FEA-028 | Simulation · etüt | Burkulma |
| FEA-029 | Simulation · etüt | Kararlı ısıl analiz |
| FEA-030 | Simulation · etüt | Geçici ısıl analiz |
| FEA-031 | Simulation · etüt | Düşürme testi |
| FEA-032 | Simulation · etüt | Basınçlı kap |
| FEA-033 | Simulation · etüt | Alt modelleme |
| FEA-034 | Simulation · etüt | Topoloji optimizasyonu |
| FEA-035 | Simulation · etüt | Doğrusal olmayan statik |
| FEA-036 | Simulation · etüt | Doğrusal olmayan dinamik |
| FEA-037 | Simulation · etüt | Modal zaman geçmişi |
| FEA-038 | Simulation · etüt | Harmonik cevap |
| FEA-039 | Simulation · etüt | Rastgele titreşim |
| FEA-040 | Simulation · etüt | Tepki spektrumu |
| FEA-041 | Simulation · etüt | Kompozit kabuk |
| FEA-042 | Sonuçlar | Gerilme haritası |
| FEA-043 | Sonuçlar | Şekil değiştirme haritası |
| FEA-044 | Sonuçlar | Yer değiştirme |
| FEA-045 | Sonuçlar | Emniyet katsayısı |
| FEA-046 | Sonuçlar | Tepki kuvvetleri |
| FEA-047 | Sonuçlar | Mod şekilleri |
| FEA-048 | Sonuçlar | Sıcaklık dağılımı |
| FEA-049 | Sonuçlar | Sonuç sorgusu |
| FEA-050 | Sonuçlar | Deforme görünümü canlandır |
| FEA-051 | Sonuçlar | Etütleri karşılaştır |
| FEA-052 | Sonuçlar | Analiz raporu |

<a id="aks"></a>

## AKS · Akış, ısı transferi ve plastik enjeksiyon

Flow Simulation ve Plastics ayrı ürün aileleridir. HVAC ve elektronik soğutma ek modüllerdir. Plastics etütleri Standard, Professional ve Premium düzeylerine göre değişir.

**Resmî kaynaklar**  
[FloXpress karşılaştırması](https://help.solidworks.com/2026/English/SOLIDWORKS/floxpress/c_comparing_floxpress_flow_simulation.htm) · [Flow Simulation](https://www.solidworks.com/product/solidworks-flow-simulation) · [Plastics](https://www.solidworks.com/product/solidworks-plastics)

| Kod | Grup | İşlev |
| --- | --- | --- |
| AKS-001 | FloXpress | İç hacim kontrolü |
| AKS-002 | FloXpress | Akışkan seçimi |
| AKS-003 | FloXpress | Giriş ve çıkış koşulları |
| AKS-004 | FloXpress | Temel iç akış görüntüsü |
| AKS-005 | Flow Simulation | İç akış |
| AKS-006 | Flow Simulation | Dış akış |
| AKS-007 | Flow Simulation | Akış bölgesi |
| AKS-008 | Flow Simulation | Sınır koşulları |
| AKS-009 | Flow Simulation | Isı kaynağı |
| AKS-010 | Flow Simulation | Isı iletimi |
| AKS-011 | Flow Simulation | Taşınım |
| AKS-012 | Flow Simulation | Işınım |
| AKS-013 | Flow Simulation | Zamana bağlı çözüm |
| AKS-014 | Flow Simulation | Hedefler |
| AKS-015 | Flow Simulation | Parametrik çalışma |
| AKS-016 | Flow Simulation | Akış çizgileri |
| AKS-017 | Flow Simulation | Kesit grafiği |
| AKS-018 | Flow Simulation | Basınç |
| AKS-019 | Flow Simulation | Hız |
| AKS-020 | Flow Simulation | Sıcaklık |
| AKS-021 | Flow Simulation | Kuvvetler |
| AKS-022 | Flow Simulation | Elektronik soğutma |
| AKS-023 | Flow Simulation | HVAC |
| AKS-024 | Plastics | Polimer malzemesi |
| AKS-025 | Plastics | Enjeksiyon noktası |
| AKS-026 | Plastics | Dolum zamanı |
| AKS-027 | Plastics | Akış cephesi |
| AKS-028 | Plastics | Birleşme çizgisi |
| AKS-029 | Plastics | Hava kapanı |
| AKS-030 | Plastics | Enjeksiyon basıncı |
| AKS-031 | Plastics | Ütüleme |
| AKS-032 | Plastics | Yolluk sistemi |
| AKS-033 | Plastics | Çok gözlü kalıp |
| AKS-034 | Plastics | Soğutma devresi |
| AKS-035 | Plastics | Soğuma süresi |
| AKS-036 | Plastics | Çarpılma analizi |

<a id="ver"></a>

## VER · Veri yönetimi ve ekip çalışması

PDM Standard ve Professional sürümleri, Manage ve 3DEXPERIENCE hizmetleri ayrı kapsamlarla sunulur. Manage, PDM Professional altyapısını genişletir.

**Resmî kaynaklar**  
[PDM paketleri](https://www.solidworks.com/product/solidworks-pdm) · [İş akışları](https://help.solidworks.com/2026/english/EnterprisePDM/admin/c_workflow.htm) · [Profesyonel görevler](https://help.solidworks.com/2026/english/EnterprisePDM/fileexplorer/c_Tasks.htm) · [Çoklu iş akışları](https://help.solidworks.com/2026/english/EnterprisePDM/admin/c_workflow_multiple.htm) · [Manage](https://www.solidworks.com/product/solidworks-manage) · [Bulut hizmetleri](https://www.solidworks.com/media/how-get-started-cloud-services-solidworks)

| Kod | Grup | İşlev |
| --- | --- | --- |
| VER-001 | PDM | Kasa oluştur |
| VER-002 | PDM | Kullanıcı tanımla |
| VER-003 | PDM | Grup tanımla |
| VER-004 | PDM | İzin ata |
| VER-005 | PDM | Dosyayı kasaya ekle |
| VER-006 | PDM | Düzenlemek için teslim al |
| VER-007 | PDM | Değişiklikleri geri teslim et |
| VER-008 | PDM | Teslim almayı iptal et |
| VER-009 | PDM | Son sürümü al |
| VER-010 | PDM | Eski sürümü al |
| VER-011 | PDM | Geçmişi incele |
| VER-012 | PDM | Sürüm karşılaştır |
| VER-013 | PDM | Revizyon tanımla |
| VER-014 | PDM | Veri kartı |
| VER-015 | PDM | Değişken eşleştirme |
| VER-016 | PDM | Gelişmiş arama |
| VER-017 | PDM | CAD önizleme |
| VER-018 | PDM | Dosya referansları |
| VER-019 | PDM | Kullanım yerleri |
| VER-020 | PDM | Malzeme listesi |
| VER-021 | PDM | İş akışı durumu |
| VER-022 | PDM | Durum geçişi |
| VER-023 | PDM | Bildirim |
| VER-024 | PDM | PDF dönüşümü |
| VER-025 | PDM Professional | Çoklu iş akışı |
| VER-026 | PDM Professional | Otomatik görev |
| VER-027 | PDM Professional | Dağıtık kasa çoğaltma |
| VER-028 | PDM Professional | Web erişimi |
| VER-029 | PDM Professional | Dış sistem entegrasyonu |
| VER-030 | Manage | Proje yönetimi |
| VER-031 | Manage | Kaynak kapasitesi |
| VER-032 | Manage | Görev takibi |
| VER-033 | Manage | Kayıt yönetimi |
| VER-034 | Manage | Ürün ağacı yönetimi |
| VER-035 | Manage | Değişiklik talebi |
| VER-036 | Manage | Onay süreci |
| VER-037 | Manage | Gösterge panosu |
| VER-038 | Manage | Rapor oluşturma |
| VER-039 | 3DEXPERIENCE | Model paylaş |
| VER-040 | 3DEXPERIENCE | Tarayıcıda incele |
| VER-041 | 3DEXPERIENCE | Model üzerine not bırak |
| VER-042 | 3DEXPERIENCE | Buluta kaydet |
| VER-043 | 3DEXPERIENCE | Kilitle ve kilidi kaldır |
| VER-044 | 3DEXPERIENCE | Revizyon oluştur |
| VER-045 | 3DEXPERIENCE | Değişiklik yönetimi |
| VER-046 | 3DEXPERIENCE | Sorun kaydı |

<a id="yay"></a>

## YAY · Görselleştirme ve teknik iletişim

Visualize, Composer ve eDrawings bağımsız ürün veya yayınlama bileşenleridir. İnceleme ve çıktı seçenekleri lisans ile dosyanın yayın ayarlarına bağlıdır.

**Resmî kaynaklar**  
[Visualize](https://www.solidworks.com/tr/product/solidworks-visualize) · [Döner tabla](https://help.solidworks.com/2026/english/visualize/t_turntable_tools.htm) · [Animasyon](https://help.solidworks.com/2026/English/Visualize/c_animations.htm) · [Composer](https://www.solidworks.com/product/solidworks-composer) · [eDrawings](https://help.solidworks.com/2026/english/eDrawings/c_ProductInstallations.htm) · [eDrawings ürün bilgisi](https://www.solidworks.com/media/solidworks-edrawings-overview)

| Kod | Grup | İşlev |
| --- | --- | --- |
| YAY-001 | Visualize | CAD modelini al |
| YAY-002 | Visualize | Modeli güncelle |
| YAY-003 | Visualize | Görünüm malzemesi tanımla |
| YAY-004 | Visualize | Doku eşleştir |
| YAY-005 | Visualize | HDR ortamı |
| YAY-006 | Visualize | Arka plan |
| YAY-007 | Visualize | Fiziksel kamera |
| YAY-008 | Visualize | Alan derinliği |
| YAY-009 | Visualize | Aydınlatma |
| YAY-010 | Visualize | Tek kare render |
| YAY-011 | Visualize | Döner tabla |
| YAY-012 | Visualize | Anahtar kare animasyonu |
| YAY-013 | Visualize | Etkileşimli çıktı |
| YAY-014 | Visualize | Render kuyruğu |
| YAY-015 | Composer | Montaj talimatı oluştur |
| YAY-016 | Composer | Söküm sırası göster |
| YAY-017 | Composer | Teknik illüstrasyon |
| YAY-018 | Composer | Parça etiketi |
| YAY-019 | Composer | Görünüm kaydet |
| YAY-020 | Composer | Patlatılmış görünüş |
| YAY-021 | Composer | Montaj animasyonu |
| YAY-022 | Composer | Teknik dokümanı modelle güncelle |
| YAY-023 | eDrawings | Parça önizle |
| YAY-024 | eDrawings | Montaj önizle |
| YAY-025 | eDrawings | Teknik resim görüntüle |
| YAY-026 | eDrawings | Konfigürasyon görüntüle |
| YAY-027 | eDrawings | Kesit al |
| YAY-028 | eDrawings | Ölçüm yap |
| YAY-029 | eDrawings | İşaretleme ekle |
| YAY-030 | eDrawings | Ekip incelemesi |
| YAY-031 | eDrawings | eDrawings dosyası oluştur |

<a id="oto"></a>

## OTO · Otomasyon ve genişletme

Zamanlanabilir görevler lisansa göre değişir. Xpress araçlarının kullanılabilirliği kurulum kanalına bağlıdır.

**Resmî kaynaklar**  
[Makro](https://help.solidworks.com/2026/English/SolidWorks/sldworks/c_recording_playing_macros.htm) · [2026 API yenilikleri](https://help.solidworks.com/2026/English/WhatsNew/c_wn2026_fundamentals_api.htm) · [Eklenti nesneleri](https://help.solidworks.com/2026/english/api/sldworksapiprogguide/Overview/Accessing_Add-ins.htm) · [Görev zamanlayıcı](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_SOLIDWORKS_Task_Scheduler_Overview.htm) · [Resim üretimi](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_TASK_DRW_CREATION.htm) · [Xpress araçları](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_tools_toolbar.htm) · [DriveWorksXpress](https://www.solidworks.com/partner-product/driveworksxpress)

| Kod | Grup | İşlev |
| --- | --- | --- |
| OTO-001 | Makro ve API | Makro kaydet |
| OTO-002 | Makro ve API | Makroyu çalıştır |
| OTO-003 | Makro ve API | Makroyu düzenle |
| OTO-004 | Makro ve API | Makroya kısayol ata |
| OTO-005 | Makro ve API | Eklentiyi yükle |
| OTO-006 | Makro ve API | Başlangıçta etkinleştir |
| OTO-007 | Makro ve API | Eklenti nesnesine eriş |
| OTO-008 | Makro ve API | Belge aç ve kaydet |
| OTO-009 | Makro ve API | Geometri oku |
| OTO-010 | Makro ve API | Unsur üret |
| OTO-011 | Makro ve API | Özel özellik güncelle |
| OTO-012 | Makro ve API | Montaj bileşenlerini dolaş |
| OTO-013 | Makro ve API | Teknik resim görünüşü yönet |
| OTO-014 | Makro ve API | Olay bildirimi al |
| OTO-015 | Task Scheduler | Toplu dönüştürme |
| OTO-016 | Task Scheduler | Toplu yazdırma |
| OTO-017 | Task Scheduler | Dosya güncelleme |
| OTO-018 | Task Scheduler | Teknik resim oluşturma |
| OTO-019 | Task Scheduler | İçe aktarma görevi |
| OTO-020 | Task Scheduler | Dışa aktarma görevi |
| OTO-021 | Task Scheduler | Özel özellikleri toplu güncelleme |
| OTO-022 | Task Scheduler | Özel görev zamanlama |
| OTO-023 | DriveWorksXpress | Şablon modeli seç |
| OTO-024 | DriveWorksXpress | Ölçüyü değişkene bağla |
| OTO-025 | DriveWorksXpress | Girdi formu oluştur |
| OTO-026 | DriveWorksXpress | Tasarım kuralı tanımla |
| OTO-027 | DriveWorksXpress | Varyant parça üret |
| OTO-028 | DriveWorksXpress | Varyant montaj üret |
| OTO-029 | DriveWorksXpress | Varyant teknik resim üret |
