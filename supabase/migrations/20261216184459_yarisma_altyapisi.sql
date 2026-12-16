-- Giriş ve yetki denetimi sunucuda yapılır. Tarayıcılar bu nesnelere erişemez.
create table public.kategoriler (
  kod text primary key,
  ad text not null unique,
  olcutler text[] not null check (cardinality(olcutler) > 0)
);
insert into public.kategoriler values
  ('vocal', 'Karaoke/Vokal', array['Sesin güzelliği ve kullanımı', 'Ses hâkimiyeti (entonasyon)', 'Karaoke altyapısıyla uyum', 'Sahne kullanımı', 'Seyirciyle iletişim']),
  ('instrument', 'Enstrüman', array['Enstrüman kullanımı ve hâkimiyeti', 'Parçaya hâkimiyet', 'Sahne kullanımı', 'Seyirciyle iletişim']),
  ('dance', 'Dans', array['Hareketlerin doğruluğu ve akıcılığı', 'Müzikle uyum', 'Sahne kullanımı', 'Seyirciyle iletişim']);

create table public.yarismalar (
  id uuid primary key default gen_random_uuid(),
  ad text not null check (btrim(ad) <> ''),
  asama text not null default 'hazirlik' check (asama in
    ('hazirlik','performans','son_30','eksik','ek_sure','ara','yildiz','bitti')),
  sahne_id uuid,
  son_an timestamptz,
  olusturma timestamptz not null default now(),
  check ((asama in ('son_30','ek_sure','yildiz')) = (son_an is not null)),
  check ((asama in ('performans','son_30','eksik','ek_sure')) = (sahne_id is not null))
);
create table public.performanslar (
  yarisma_id uuid not null references public.yarismalar,
  id uuid not null default gen_random_uuid(),
  sira integer not null check (sira > 0),
  ad text not null check (btrim(ad) <> ''),
  tur text not null check (tur in ('individual','group')),
  kategori text not null references public.kategoriler,
  primary key (yarisma_id,id),
  unique (yarisma_id,sira)
);
create index performans_kategori on public.performanslar(kategori);
alter table public.yarismalar add foreign key (id,sahne_id)
  references public.performanslar(yarisma_id,id);
create index yarisma_sahne on public.yarismalar (id,sahne_id);
create table public.uyeler (
  yarisma_id uuid not null,
  performans_id uuid not null,
  id uuid not null default gen_random_uuid(),
  ad_soyad text not null check (btrim(ad_soyad) <> ''),
  sinif text not null check (btrim(sinif) <> ''),
  primary key (yarisma_id,performans_id,id),
  foreign key (yarisma_id,performans_id) references public.performanslar
);
create table public.juriler (
  yarisma_id uuid not null references public.yarismalar,
  id uuid not null default gen_random_uuid(),
  ad_soyad text not null check (btrim(ad_soyad) <> ''),
  aktif boolean not null default true,
  primary key (yarisma_id,id)
);
create table public.juri_oturumlari (
  yarisma_id uuid not null,
  juri_id uuid not null,
  anahtar_ozeti text not null unique check (anahtar_ozeti ~ '^[a-f0-9]{64}$'),
  son_gecerlilik timestamptz not null,
  iptal_zamani timestamptz,
  son_baglanti timestamptz,
  primary key (yarisma_id,juri_id),
  foreign key (yarisma_id,juri_id) references public.juriler
);

-- Her aktif jüri için her performansta bir kart. Sıra kategoriyle aynıdır.
create table public.kartlar (
  yarisma_id uuid not null,
  performans_id uuid not null,
  juri_id uuid not null,
  puanlar integer[] not null,
  durum text not null default 'taslak' check (durum in ('taslak','gonderildi','otomatik')),
  kayit_ani timestamptz,
  primary key (yarisma_id,performans_id,juri_id),
  foreign key (yarisma_id,performans_id) references public.performanslar,
  foreign key (yarisma_id,juri_id) references public.juriler,
  check ((durum='taslak') = (kayit_ani is null)),
  check (array_ndims(puanlar)=1 and array_lower(puanlar,1)=1 and cardinality(puanlar)>0),
  check (1 <= all(puanlar) and 10 >= all(puanlar)),
  check (durum='taslak' or array_position(puanlar,null) is null)
);
create index kart_juri on public.kartlar(yarisma_id,juri_id);
-- NULL, üyenin pas geçtiğini belirtir. Her üyenin tek kararı vardır.
create table public.yildizlar (
  yarisma_id uuid not null,
  juri_id uuid not null,
  performans_id uuid,
  karar_ani timestamptz not null default clock_timestamp(),
  primary key (yarisma_id,juri_id),
  foreign key (yarisma_id,juri_id) references public.juriler,
  foreign key (yarisma_id,performans_id,juri_id) references public.kartlar
);
create index yildiz_kart on public.yildizlar(yarisma_id,performans_id,juri_id);

create function public.kadro_kontrol() returns trigger
language plpgsql set search_path = '' as $$
declare
  y uuid;
begin
  if tg_op='UPDATE' and new.yarisma_id <> old.yarisma_id then
    raise exception 'Kayıt başka yarışmaya taşınamaz';
  end if;
  y := case when tg_op='DELETE' then old.yarisma_id else new.yarisma_id end;
  perform 1 from public.yarismalar where id=y and asama='hazirlik' for update;
  if not found then raise exception 'Kadro ve başvurular kilitli'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger kadro before insert or update or delete on public.juriler
  for each row execute function public.kadro_kontrol();
create trigger kadro before insert or update or delete on public.performanslar
  for each row execute function public.kadro_kontrol();
create trigger kadro before insert or update or delete on public.uyeler
  for each row execute function public.kadro_kontrol();

create function public.kart_kontrol() returns trigger
language plpgsql set search_path = '' as $$
declare
  y public.yarismalar;
  adet int;
begin
  select * into strict y from public.yarismalar where id=new.yarisma_id for update;
  if tg_op='UPDATE' and (old.durum <> 'taslak' or
    (old.yarisma_id,old.performans_id,old.juri_id) <>
    (new.yarisma_id,new.performans_id,new.juri_id)) then
    raise exception 'Kesin kart veya kart sahibi değiştirilemez';
  end if;
  if new.performans_id is distinct from y.sahne_id or
    y.asama not in ('performans','son_30','ek_sure') or not exists (
      select from public.juriler where yarisma_id=y.id and id=new.juri_id and aktif
    ) then raise exception 'Kart için açık tur yok'; end if;
  select cardinality(k.olcutler) into strict adet
    from public.performanslar p join public.kategoriler k on k.kod=p.kategori
    where p.yarisma_id=y.id and p.id=y.sahne_id;
  if cardinality(new.puanlar)<>adet then raise exception 'Ölçüt sayısı hatalı'; end if;
  if new.durum='otomatik' then
    if tg_op<>'UPDATE' or y.son_an is null or clock_timestamp()<y.son_an
      or new.puanlar is distinct from old.puanlar then
      raise exception 'Otomatik kayıt için geçersiz değişiklik';
    end if;
    new.kayit_ani := y.son_an;
  else
    if clock_timestamp()>=y.son_an then raise exception 'Süre doldu'; end if;
    new.kayit_ani := case when new.durum='gonderildi' then clock_timestamp() end;
  end if;
  return new;
end $$;
create trigger kart before insert or update on public.kartlar
  for each row execute function public.kart_kontrol();

create function public.yildiz_kontrol() returns trigger
language plpgsql set search_path = '' as $$
declare
  y public.yarismalar;
begin
  select * into strict y from public.yarismalar where id=new.yarisma_id for update;
  new.karar_ani := clock_timestamp();
  if y.asama<>'yildiz' or new.karar_ani>=y.son_an or not exists (
    select from public.juriler where yarisma_id=y.id and id=new.juri_id and aktif
  ) then raise exception 'Yıldız hakkı açık değil'; end if;
  return new;
end $$;
create trigger yildiz before insert on public.yildizlar
  for each row execute function public.yildiz_kontrol();

-- Reji komutları tek yarışma satırı üzerinden sıraya girer.
-- Sunucu, süreli aşamalarda düzenli olarak 'kontrol' çağırır.
create function public.yarisma_akisi(
  y_id uuid, komut text, p_id uuid default null, saniye integer default null
) returns text language plpgsql set search_path = '' as $$
declare
  y public.yarismalar;
  adet integer;
  sure_doldu boolean;
begin
  select * into strict y from public.yarismalar where id=y_id for update;
  if komut='baslat' and y.asama in ('hazirlik','ara') then
    if not exists (select from public.juriler where yarisma_id=y.id and aktif) then
      raise exception 'Aktif jüri yok';
    end if;
    if exists (
      select 1 from public.performanslar p left join public.uyeler u
        on u.yarisma_id=p.yarisma_id and u.performans_id=p.id
      where p.yarisma_id=y.id group by p.yarisma_id,p.id
      having (p.tur='individual' and count(u.id)<>1) or
             (p.tur='group' and count(u.id)<2)
    ) then raise exception 'Başvurulardaki üye sayısını kontrol edin'; end if;
    select cardinality(k.olcutler) into strict adet from public.performanslar p
      join public.kategoriler k on k.kod=p.kategori where p.id=p_id and p.yarisma_id=y.id;
    if exists (select from public.kartlar where yarisma_id=y.id and performans_id=p_id)
      then raise exception 'Bu performans puanlandı'; end if;
    update public.yarismalar set asama='performans', sahne_id=p_id where id=y.id;
    insert into public.kartlar(yarisma_id,performans_id,juri_id,puanlar)
      select y.id,p_id,j.id,array_fill(null::integer,array[adet])
      from public.juriler j where j.yarisma_id=y.id and j.aktif;
  elsif komut='bitir' and y.asama='performans' and y.sahne_id=p_id then
    update public.yarismalar set asama='son_30', son_an=clock_timestamp()+interval '30 seconds'
      where id=y.id;
  elsif komut='ek_sure' and y.asama='eksik' and y.sahne_id=p_id and saniye>0 then
    update public.yarismalar set asama='ek_sure',
      son_an=clock_timestamp()+make_interval(secs=>saniye) where id=y.id;
  elsif komut='yildiz_ac' and y.asama='ara' and saniye>0 then
    if exists (select from public.performanslar p cross join public.juriler j
       where p.yarisma_id=y.id and j.yarisma_id=y.id and j.aktif
       and not exists (select from public.kartlar k where k.yarisma_id=y.id
         and k.performans_id=p.id and k.juri_id=j.id and k.durum<>'taslak'))
      then raise exception 'Tüm performansları tamamlayın'; end if;
    update public.yarismalar set asama='yildiz',
      son_an=clock_timestamp()+make_interval(secs=>saniye) where id=y.id;
  elsif komut is distinct from 'kontrol' then
    raise exception 'Geçersiz komut veya aşama';
  end if;

  select * into strict y from public.yarismalar where id=y_id;
  if y.asama in ('son_30','ek_sure') then
    sure_doldu := clock_timestamp()>=y.son_an;
    if sure_doldu then
      update public.kartlar set durum='otomatik'
        where yarisma_id=y.id and performans_id=y.sahne_id
          and durum='taslak' and array_position(puanlar,null) is null;
    end if;
    if not exists (select from public.kartlar where yarisma_id=y.id
      and performans_id=y.sahne_id and durum='taslak') then
      update public.yarismalar set asama='ara',sahne_id=null,son_an=null where id=y.id;
    elsif sure_doldu then
      update public.yarismalar set asama='eksik',son_an=null where id=y.id;
    end if;
  elsif y.asama='yildiz' and (clock_timestamp()>=y.son_an or not exists (
    select from public.juriler j where j.yarisma_id=y.id and aktif and not exists
      (select from public.yildizlar z where z.yarisma_id=y.id and z.juri_id=j.id)
  )) then
    update public.yarismalar set asama='bitti',son_an=null where id=y.id;
  end if;
  return (select asama from public.yarismalar where id=y.id);
end $$;

-- Her yazmada sunucunun oturumdan belirlediği jüri kimliğini kullanın.
create function public.kart_yaz(y_id uuid, p_id uuid, j_id uuid, degerler jsonb, gonder boolean)
returns text language plpgsql set search_path = '' as $$
declare
  puan integer[];
begin
  perform from public.yarismalar where id=y_id for update;
  if jsonb_typeof(degerler) is distinct from 'array' or gonder is null then
    raise exception 'Geçersiz kart';
  end if;
  if exists (select from jsonb_array_elements(degerler) d
    where d <> 'null'::jsonb and (jsonb_typeof(d)<>'number' or d::text !~ '^([1-9]|10)$'))
    then raise exception 'Puan 1 ile 10 arasında tam sayı olmalı'; end if;
  puan := array(select value::integer from jsonb_array_elements_text(degerler));
  update public.kartlar set puanlar=puan,
    durum=case when gonder then 'gonderildi' else 'taslak' end
    where yarisma_id=y_id and performans_id=p_id and juri_id=j_id and durum='taslak';
  if not found then raise exception 'Açık kart bulunamadı'; end if;
  return public.yarisma_akisi(y_id,'kontrol');
end $$;

-- Her performanstaki tüm kartlar aynı sayıda ölçüt içerir.
-- Önce toplam alıp bir kez bölmek, ara yuvarlamayı önler.
create view public.genel_siralama with (security_invoker=true) as
with taban as (
  select k.yarisma_id,k.performans_id,sum(v)::numeric / max(cardinality(k.puanlar)) as puan
  from public.kartlar k cross join lateral unnest(k.puanlar) as v
  join public.yarismalar y on y.id=k.yarisma_id
  where k.durum<>'taslak' and y.asama='bitti'
  group by k.yarisma_id,k.performans_id
), bonus as (
  select yarisma_id,performans_id,count(*) as adet from public.yildizlar
    where performans_id is not null group by yarisma_id,performans_id
), sonuc as (
  select t.*, coalesce(b.adet,0) as yildiz, t.puan+5*coalesce(b.adet,0) as toplam
    from taban t left join bonus b using (yarisma_id,performans_id)
)
select *, dense_rank() over (partition by yarisma_id order by toplam desc) as derece from sonuc;

-- Yalnızca sunucunun kullanacağı nesnelere açık izin ver.
do $$
declare
  ad text;
begin
  foreach ad in array array['prova_sahnesi','kategoriler','yarismalar','performanslar',
    'uyeler','juriler','juri_oturumlari','kartlar','yildizlar'] loop
    execute format('alter table public.%I enable row level security',ad);
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',ad);
    execute format('create policy sunucu on public.%I to service_role using (true) with check (true)',ad);
  end loop;
end $$;
revoke all on public.genel_siralama from public,anon,authenticated,service_role;
grant select on public.genel_siralama,public.kategoriler to service_role;
grant select,update(entry_id) on public.prova_sahnesi to service_role;
grant select,insert,update on public.yarismalar,public.juri_oturumlari to service_role;
grant select,insert,update,delete on public.juriler,public.uyeler,public.performanslar to service_role;
grant select,insert,update(puanlar,durum) on public.kartlar to service_role;
grant select,insert on public.yildizlar to service_role;
revoke all on function public.kadro_kontrol(),public.kart_kontrol(),public.yildiz_kontrol(),
  public.yarisma_akisi(uuid,text,uuid,integer),public.kart_yaz(uuid,uuid,uuid,jsonb,boolean)
  from public,anon,authenticated;
grant execute on function public.yarisma_akisi(uuid,text,uuid,integer),
  public.kart_yaz(uuid,uuid,uuid,jsonb,boolean) to service_role;

