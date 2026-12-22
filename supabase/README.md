# Yarışma veritabanı

Kulübün Supabase projesinde iki geçiş de uygulanmıştır. [Prova](migrations/20261216184446_prova_sahnesi.sql) ile [yarışma](migrations/20261216184459_yarisma_altyapisi.sql) ayrı veri kullanır. Yeni ve boş bir Supabase test ortamına kurulumda bu sırayı izleyin. Öğrenciler yerel ekran provası için Supabase anahtarı kullanmaz.

## Hangi ekip hangi veriyi kullanır?

| Nesne | Amaç |
|---|---|
| `prova_sahnesi` | Tek kurgusal örnek seçimi. `/api/prova` yalnızca bu tabloya, `/api/yarisma` diğerlerine bağlanır. |
| `yarismalar` | Her yarışma için aşama, sahnedeki performans ve sunucuya göre son an |
| `kategoriler` | Ortak JSON ile aynı sıradaki ölçütler. Vokal 5, enstrüman ve dans 4 ölçütlüdür. |
| `performanslar`, `uyeler` | Bir başvuruya bir sahne sırası verilir. Bireysel kayıtta bir, grup kaydında en az iki üye bulunur. |
| `juriler`, `juri_oturumlari` | Aktif kadro ve kişisel oturumlar. Oturum kaydı oy sayılmaz. |
| `kartlar` | Her jüri ve performans çifti için tek satır. Boş ölçüt değeri `null` olur. |
| `yildizlar` | Her jüri için tek karar. Performans seçimi +5, boş seçim pas anlamına gelir. |
| `genel_siralama` | Final bittikten sonra toplamı ve ortak dereceyi veren görünüm |

## Uygulama bağlantısı için görevler

[Yarışma ucu](../backend/yarisma.mjs) jüri girişini, kart kaydını, 30 saniyeyi, ek süreyi ve sahne yayınını bu işlemlere bağlar. Süre kontrolü ekranların düzenli isteklerinde yapılır. Açık ekran yoksa ilk istekte işlenir. Yıldız ve sıralama henüz bağlı değildir. Aşağıdaki maddeler yeni geliştirmelerde de geçerlidir.

1. **Ekip 1** sunucuda reji ve jüri oturumlarını doğrular. Jüri kimliğini doğrulanmış oturumdan bulur. Her istekte yarışma, aktiflik, süre ve iptali denetler. Oturum için güvenli rastgele bir değer üretir. Veritabanında yalnız SHA-256 özetini tutar. Herkese açık depoya gerçek veriler eklemez.
2. **Ekip 2** reji komutlarını ve jüri kartını kendi sunucu uçlarına bağlar. Her dokunuşta taslağı kaydeder. Bekleyen istekleri sıraya alır. Son onaylanmış taslağı ve kalan süreyi bağlantı yenilenince yükler.
3. **Ekip 3 ve 4** yayın verisi ile tasarımları bağlar. Örnek sahne çıktısı yalnızca izin verilen ad, kategori, sınıf, tur durumu ve oyunu kesinleştiren jüri adlarını içerir. Puanları, oturumları ve yıldızı veren kişiyi sahneye göndermeyin. Yıldız bildiriminde yalnızca anonim bir kutlama gösterin.

## Sunucu çağrıları

Yalnızca güvenilir sunucu, yetki denetiminden sonra bu işlemleri çağırır. Aşağıda `Y` yarışma, `P` performans, `J` jüri üyesi kimliğidir.

| Olay | İşlem |
|---|---|
| Reji performansı başlatır | `yarisma_akisi(Y,'baslat',P)` etkin jürilere boş kart açar. İlk performansla kadro ve başvurular kilitlenir. |
| Jüri bir tuşa dokunur | `kart_yaz(Y,P,J,'[8,9,null,9]',false)` taslak kaydeder. |
| Jüri gönderir | `kart_yaz(Y,P,J,'[8,9,8,9]',true)` tam kartı kesinleştirir. |
| Performans biter | `yarisma_akisi(Y,'bitir',P)` son 30 saniyeyi başlatır. Tüm kartlar kesinleşmişse doğrudan araya geçer. |
| Süre kontrolü | `yarisma_akisi(Y,'kontrol')` süresi dolan tam taslakları otomatik kaydeder. Eksikler varsa aşama `eksik` olur. |
| Reji ek süre verir | `yarisma_akisi(Y,'ek_sure',P,15)` örneğinde yalnızca eksik kartlara 15 saniye tanınır. |
| Tüm performanslar tamamlanır | `yarisma_akisi(Y,'yildiz_ac',null,60)` örneğinde reji 60 saniye tanır. |
| Yıldız veya pas | `yildizlar` tablosuna Y, J ve P yazılır. Pas için P yerine `null` kullanılır. Ardından `kontrol` çağrılır. |
| Bütün kararlar gelir veya süre dolar | `kontrol` aşamayı `bitti` yapar. Yönetim `genel_siralama` görünümünü yarışmaya göre filtreler. |

**Zamanlama** · Ek süre ve yıldız süresi örnek değerlerdir. Ekip 1, yönetimden gelen süreleri sunucuya iletir. Sunucu süreli aşamalarda düzenli aralıklarla, son anda ve yeniden bağlantıda `kontrol` çağırmalıdır. Veritabanı süre dolunca geç oyları hemen reddeder. Otomatik kayıt ve aşama değişikliği ilk kontrolde işlenir. Bağımsız bir zamanlayıcı kurulu değildir. Telefonda `otomatik` durumunu gören jüriye uyarı gösterin. Eksik ölçütleri vurgulayın.

**Puanlama** · Her performansta tüm jüriler aynı ölçütleri kullanır. Kart ortalamalarının toplamı, bütün puanların o kategorinin ölçüt sayısına bölünmesiyle bulunur. Yıldız başına 5 eklenir. Ortak sıralamada eşitlikler 1, 1, 2, 3 şeklinde ilerler. Reji yayını başlatınca sahne üçüncülüğü 3., ikinciliği 9., birinciliği 18. saniyede açar. Aynı derecedekiler birlikte gösterilir.

## Deneme ve erişim

Teknik koordinatör [akış testini](tests/akis.sql) ayrı test ortamında bir bütün olarak çalıştırabilir. Test iki kurgusal yarışma oluşturur, süreyi ileri alır ve sonunda işlemi geri sarar. İki yıldız alan grubun sonucu 35,5 olmalıdır. İkinci yarışmada ortak birincilik sınanır.

Tablolarda satır düzeyinde güvenlik açıktır. `anon` ve `authenticated` doğrudan okuyamaz veya yazamaz. Sunucunun `service_role` yetkisi kapsamlıdır. Anahtarı yalnızca öğretmenlerin denetlediği sunucuda saklayın. Jüriye yalnız kendi kartını, yöneticiye yetkisi kapsamındaki veriyi döndüren ayrı sunucu işlemleri yazın. İstemciden serbest tablo adı, işlem veya jüri kimliği alan bir uç açmayın. Gerçek verileri kullanmadan önce bu kontrolleri iki farklı jüri oturumuyla sınayın.
