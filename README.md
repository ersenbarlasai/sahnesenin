# Sahne Senin Kaplan

Yapay zekâ kulübünün bir aylık yarışma projesi. Sekiz öğrenci dört ikili ekipte çalışır. Kulüp danışmanı yarışma kurallarını ve teslimleri takip eder. Teknik koordinatör ekiplerin kodunu inceler ve birleştirir.

**İlk hedef** · Rejiden bir grup veya bireysel yarışmacı seçin. Aynı adı sahnede ve telefonda görün. Jüri kartında kategoriye ait ölçütlerin açıldığını kontrol edin.

Bu sürümde iki prova vardır. **Ekran provasında** jürinin seçimleri cihazda kalır ve yarışmacı değişince silinir. **Oylama provasında** jüri kişisel bağlantıyla girer, oylar veritabanına kaydedilir, 30 saniye ve ek süre çalışır. İkisi de kurgusal verilerle çalışır. Gerçek başvuru ve jüri kaydı ekranları, QR, Altın Yıldız ve sıralama gösterimi öğrenci görevleridir.

## Veritabanı

[Kurallar, sunucu çağrıları ve testler](supabase/README.md) teknik ekibin ortak başvuru kaynağıdır. Jüri girişi ve oy kaydı `/api/yarisma` ucundan bu kurallara bağlanır.

## İlk toplantı

1. [Öğrenci kılavuzunu](ekip/kilavuz/Ogrenci-Kilavuzu.pdf) ve [başlangıç rehberini](ekip/00-Buradan-Baslayin.txt) okuyun. Öğretmeninizden görev numaranızı alın.
2. [Görev takibi şablonunu](ekip/03-Gorev-Takibi.csv) bir kez ekip içi özel bir tabloya aktarın. Adları ve teslim tarihlerini sadece o kopyaya yazın.
3. Aşağıdaki görev dosyanızı ve [örnek veriyi](ekip/02-Ornek-Veri.json) açın. Görev dosyasında haftanızı ve çalışma yönteminizi seçin. İlgili dosyaları öğretmeninizin onayladığı yapay zekâ aracıyla paylaşın. [Ortak talimat ve yarışma kuralları](ekip/01-Ortak-Prompt.txt) her görev metninde de bulunur.
4. Her değişikliği kendi cihazınızda deneyin. Eşiniz aynı denemeyi kendi cihazında tekrarlasın.

| Ekip | Görev dosyası | GitHub dalı | Çalışma alanı |
|---|---|---|---|
| 1 | [1 · Kayıtlar ve bağlantılar](ekip/Gorevler/Ogrenci-1.txt) | `database` | `backend/kayitlar.mjs`, `test/` |
| 1 | [2 · Puanlama ve akış](ekip/Gorevler/Ogrenci-2.txt) | `scoring` | `backend/yildiz.mjs`, `test/` |
| 2 | [3 · Yönetim paneli](ekip/Gorevler/Ogrenci-3.txt) | `admin` | `frontend/admin/` |
| 2 | [4 · Mobil jüri](ekip/Gorevler/Ogrenci-4.txt) | `jury` | `frontend/jury/` |
| 3 | [5 · Logo ve görsel kimlik](ekip/Gorevler/Ogrenci-5.txt) | `design` | `public/kimlik/` |
| 3 | [6 · Sahne görselleri](ekip/Gorevler/Ogrenci-6.txt) | `backgrounds` | `public/sahneler/` |
| 4 | [7 · Sahne ve animasyon](ekip/Gorevler/Ogrenci-7.txt) | `stage` | `frontend/stage/` |
| 4 | [8 · Müzik ve efektler](ekip/Gorevler/Ogrenci-8.txt) | `audio` | `public/ses/` |

Ortak dosyalar `backend/yarisma.mjs`, `frontend/main.tsx`, `frontend/contest.ts`, `frontend/style.css` ve `package.json` dosyalarıdır. Bunları değiştirmeden önce teknik koordinatöre sorun. Uygulanmış veritabanı geçişlerini değiştirmeyin.

Bağlantılı işlerde ekranla sunucu arasında gidecek alanları koddan önce birlikte yazın. Öğrenci 1 ile 3 kayıtları, 2 ile 4 yıldızı, 2 ile 7 sonuç gösterimini kararlaştırır.

**Marka** · Renkler, logolar ve kullanım kuralları [marka rehberinde](ekip/04-Marka-Rehberi.txt) yazar. Logolar `public/marka/`, renk değişkenleri `frontend/style.css` dosyasının başındadır.

Yeni klasörleri ilk dosyanızı eklerken oluşturun. Ham medya dosyalarını ekip içinde saklayın. Depoya yalnızca yayımlanmasına izin verilen, uygulamaya hazır dosyaları ekleyin.

## İlk çalıştırma · Windows ve macOS

Node.js 24 LTS ve GitHub Desktop kurun. Depoyu bilgisayarınıza klonlayın. Kendi görev dalınıza geçin. Proje klasöründe terminal açın.

```sh
npm ci
npm run dev
```

Üç ayrı sekmede [yönetimi](http://127.0.0.1:5173/admin), [jüri kartını](http://127.0.0.1:5173/juri) ve [sahneyi](http://127.0.0.1:5173/sahne) açın. Ritim Ekibi ile başlayın. Vokal yarışmacısını sahneye alın. Jürinin dört dans ölçütünün yerini beş vokal ölçütü almalı. Enstrümanda dört ölçüt görünmeli. Sunucuyu Ctrl+C ile durdurun.

### Oylama provası

1. Yönetimde **Oylama provasını kur** düğmesine basın. Her jüri üyesi için **Bağlantı oluştur** deyin ve bağlantıyı yalnızca o üyeye verin.
2. Üye bağlantıyı açıp adını onaylar. Bağlantı 7 gün geçerlidir. **Yeni bağlantı** veya **İptal et** eski oturumu kapatır.
3. Yönetimde **Başlat**, performans bitince **Performansı bitir** deyin. 30 saniye dolunca tam kartlar otomatik kaydedilir. Eksik kart varsa ek süre verin.

Tek bilgisayarda birden çok jüriyi denemek için her bağlantıyı ayrı bir tarayıcıda veya tarayıcı profilinde açın. Örneğin Chrome, Chrome gizli pencere ve Edge kullanın. Aynı tarayıcının iki gizli penceresi tek oturum sayılır. Yerel sunucu oyları bellekte tutar. Yeniden başlatınca silinir.

Testler bulut hesabı istemez. Veritabanı kuralları bilgisayarda çalışır.

```sh
npm test
```

### Gerçek telefonla yerel prova

Bilgisayar ve telefon aynı güvenilir ağa bağlıyken çalıştırın.

```sh
npm run build
npm start -- --ag
```

Rejiyi bilgisayarda [127.0.0.1:4173/admin](http://127.0.0.1:4173/admin) üzerinden açın. Terminaldeki jüri adresini telefonda, sahne adresini projeksiyon bilgisayarında açın. Ağdaki cihazlar birbirine erişebilmelidir. Yerel sunucu sahne seçimini bellekte tutar. Yeniden başlatınca ilk örneğe döner.

## Değişiklikleri birleştirme

- **Her oturumda** GitHub Desktop ile Fetch origin yapın. Kendi görev dalınızda güncel `development` değişikliklerini alın. Ortak dosyalardaki değişiklikleri önce teknik koordinatörle konuşun.
- **Göndermeden önce** `npm run build` ve `npm test` çalıştırın. Testi geçirmek için testi silmeyin.
- **Her teslimde** küçük bir değişikliği kaydedip kendi dalınıza gönderin. Pull Request açarken hedef olarak `development` seçin. Ne değiştiğini, nasıl denediğinizi ve sonucu yazın. Yazma yetkisi için öğretmenin GitHub daveti gerekir. Altı öğrenci dalında (`scoring`, `jury`, `design`, `backgrounds`, `stage`, `audio`) otomatik klasör kontrolü çalışır. Görev alanı dışındaki dosyaları kırmızı uyarıyla gösterir.
- **Öğretmenler** çalışmaları `development` üzerinde birlikte sınar. Onaylanan sürümü `main` dalına alır. Bu bir ekip çalışma kuralıdır. GitHub dal koruması ayrıca yapılandırılır.

| Hafta | Birlikte gösterilecek sonuç |
|---|---|
| 1 | Herkes hazır oylama provasını çalıştırır ve küçük bir ilk teslim yapar. Ortak alanlar yazılıdır. |
| 2 | Kurgusal yarışmacı ve jüri formdan eklenir. QR ile giriş yapılır. İkonlar ve zeminler hazırdır. |
| 3 | Altın Yıldız, sıralama, eşit dereceler, animasyon ve sesler birlikte çalışır. |
| 4 | Yeni özellik eklenmez. Telefonda ve projeksiyonda tam prova yapılır. Yedekten dönüş sınanır. |

## Teknik koordinatör için bulut provası

Yerel prova için bulut hesabı veya anahtar gerekmez. [Vercel ayarları](vercel.json) ve [veritabanı dosyaları](supabase/migrations) depodadır.

1. Kulüp projesinde iki veritabanı betiği de uygulandı. Tekrar çalıştırmayın. Yeni bir test projesinde betikleri dosya sırasıyla bir kez uygulayın. Prova ekranları yalnızca seçili örneğin kimliğini kullanır.
2. Vercel'de GitHub deposunu Vite projesi olarak içe aktarın. Üretim dalı `main`, derleme komutu `npm run build`, çıktı dizini `dist` ve Node.js sürümü 24.x olmalı.
3. Yalnızca **Production** ortamında sunucu için `SUPABASE_URL`, `SUPABASE_SECRET_KEY` ve `PROVA_PAROLASI` tanımlayın. Prova için en az 24 karakterli rastgele bir ASCII parolası üretin. Bu parolayı sadece reji sorumluları kullanır. Yeniden dağıtım yapın.
   Kulübün `sahnesenin.vercel.app` üretim projesinde `SUPABASE_URL` boşsa sunucu doğrulanmış kulüp projesinin açık adresini kullanır. Diğer projelerde bu değişken zorunludur. Anahtar ve parola her zaman Vercel ortamında saklanır.
4. Sunucu işlevleri ([prova](api/prova.js) ve [yarışma](api/yarisma.js)) önizlemelerde veya eksik yapılandırmada yalnızca salt okunur örnek sunar. Kurulum tamamlandığında `/admin` adresinde prova parolasıyla oturum açıp `/juri` ve `/sahne` ekranlarından değişimi kontrol edin.

**Gizlilik** · Bu depo herkese açıktır. Gerçek öğrenci ve jüri bilgilerini, kişisel giriş bağlantılarını, parolaları ve anahtarları dosyalara, hata raporlarına veya yapay zekâ konuşmalarına eklemeyin. Gizli değerler için `VITE_` öneki kullanmayın. Gerçek yarışma öncesi kullanıcı yetkileri ve veri erişimi ayrıca test edilmelidir.
