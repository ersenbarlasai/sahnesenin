# Altın Yıldız jüri ekranı · alan taslağı

Durum: **Taslak.** Öğrenci 2 (puanlama) ile birlikte kesinleşecek. Kod 2. haftada yazılacak.
Kaynak: `supabase/migrations/20261216184459_yarisma_altyapisi.sql` (`yildizlar` tablosu, `yildiz_kontrol`, `yildiz_ac`).

## Veritabanında hazır olan kurallar

- Aşama `yildiz` iken ve `son_an` dolmadan karar verilir. Sonra hak kapanır.
- Her aktif üyenin **tek kararı** vardır (`primary key (yarisma_id, juri_id)`). Karar değiştirilemez.
- `performans_id = NULL` pas demektir.
- Yıldız yalnızca üyenin kart verdiği performansa verilebilir (`kartlar` yabancı anahtarı).
- Tüm aktif üyeler karar verince ya da süre dolunca aşama `bitti` olur.

## Öneri: jüri görünümüne eklenecek alan (`frontend/contest.ts` · ortak dosya)

`JuryView` içine, yalnızca `stage === 'yildiz'` iken ve sonrasında dolu gelen bir alan:

```ts
star?: {
  // Üyenin kart verdiği performanslar. Puan ve toplam GÖNDERİLMEZ.
  options: { id: string; name: string; type: 'individual' | 'group'; category: string }[];
  // undefined: henüz karar yok · null: pas geçti · string: yıldız verilen performans id
  choice?: string | null;
};
```

Süre mevcut `stage` ve `remaining` alanlarından okunur (`useSeconds`), yeni süre alanı gerekmez.

## Öneri: jüri isteği

```ts
send({ action: 'star', id: '<performans id>' }) // yıldız ver
send({ action: 'star', id: null })              // pas geç
```

- Başarılı yanıttan sonra ekran `view.star.choice` ile kilitlenir. Sayfa yenilenince karar geri gelir (3. hafta denemesi).
- Süre dolmuşsa veya karar zaten verilmişse sunucu 4xx ve Türkçe mesaj döner (ör. `Yıldız hakkı açık değil`). Ekran bu mesajı gösterir, tekrar denemez.

## Ekran durumları (2. hafta, kurgusal veriyle)

1. **Bekleme** · Aşama `ara`: "Altın Yıldız turu birazdan açılıyor."
2. **Seçim** · Performans listesi (tek seçim) + "Pas geç" + sayaç. Seçim yapılmadan "Devam" kapalı.
3. **Onay** · "<Ad> performansına Altın Yıldız verilsin mi? Bu karar değiştirilemez." · Onayla / Geri dön.
   Pas için: "Yıldız vermeden pas geçilsin mi?"
4. **Kilitli** · "Yıldızınızı <Ad> performansına verdiniz." veya "Pas geçtiniz."
5. **Süre doldu** · Karar yoksa: "Yıldız süresi doldu. Hakkınız kapandı."

360 px genişlikte yatay kaydırma olmamalı. Liste dikey, her satır en az 44 px yüksekliğinde.

## Gizlilik

- Jüri ekranına puan, toplam veya başka üyelerin kararı gelmez.
- Sahneye yıldızı **veren üyenin adı** gönderilmez (yarışma kuralı).

## Öğrenci 2 ile karar verilecek sorular

- [ ] Alan ve eylem adları (`star`, `choice`, `action: 'star'`) uygun mu?
- [ ] `options` üyenin kart verdiği tüm performanslar mı olsun? (Veritabanı kuralı bunu zorunlu kılıyor.)
- [ ] Pas için `id: null` mı, ayrı bir `action: 'star_pass'` mı?
- [ ] Bağlanmak oy sayılmaz: yıldız turunda yeni bağlanan üyeye `choice` boş gelmeli. Doğru mu?
