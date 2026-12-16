-- Kurgusal kayıtlarla çalışır. Tüm değişiklikleri sonunda geri alır.
begin;
set local role service_role;
do $$
declare
  y uuid := gen_random_uuid();
  p uuid[] := array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  j uuid[] := array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  oy jsonb;
  an timestamptz;
  sonuc text;
begin
  insert into public.yarismalar(id,ad) values(y,'Akış testi');
  for i in 1..3 loop
    insert into public.juriler(yarisma_id,id,ad_soyad) values(y,j[i],'Jüri '||i);
  end loop;
  for i in 1..4 loop
    insert into public.performanslar(yarisma_id,id,sira,ad,tur,kategori)
      values(y,p[i],i,'Sahne '||i,case when i=1 then 'group' else 'individual' end,
        (array['dance','vocal','instrument','dance'])[i]);
    insert into public.uyeler(yarisma_id,performans_id,ad_soyad,sinif)
      values(y,p[i],'Üye '||i,'9/A');
  end loop;
  begin
    perform public.yarisma_akisi(y,'baslat',p[1]);
    raise exception sqlstate 'XX000' using message='Eksik grup kabul edildi';
  exception when raise_exception then null; end;
  insert into public.uyeler(yarisma_id,performans_id,ad_soyad,sinif)
    values(y,p[1],'Üye 5','10/B');
  perform public.yarisma_akisi(y,'baslat',p[1]);
  begin
    update public.juriler set aktif=false where yarisma_id=y;
    raise exception sqlstate 'XX000' using message='Kadro kilitlenmedi';
  exception when raise_exception then null; end;
  begin
    insert into public.yildizlar values(y,j[1],p[1]);
    raise exception sqlstate 'XX000' using message='Erken yıldız';
  exception when raise_exception then null; end;
  foreach oy in array array['[8,9,8]'::jsonb,'[0,9,8,9]','[11,9,8,9]','[8.7,9,8,9]','[8,null,8,9]'] loop
    begin
      perform public.kart_yaz(y,p[1],j[1],oy,true);
      raise exception sqlstate 'XX000' using message='Geçersiz oy kabul edildi';
    exception when check_violation or raise_exception then null; end;
  end loop;
  perform public.kart_yaz(y,p[1],j[1],'[8,9,8,9]',true);
  perform public.kart_yaz(y,p[1],j[2],'[9,9,9,9]',false);
  perform public.kart_yaz(y,p[1],j[3],'[8,null,8,8]',false);
  an:=clock_timestamp();
  perform public.yarisma_akisi(y,'bitir',p[1]);
  if not exists(select from public.yarismalar where id=y and asama='son_30'
    and son_an between an+interval '30 seconds' and clock_timestamp()+interval '30 seconds')
    then raise exception '30 saniye hatalı'; end if;
  -- Geri sayımı test içinde ileri sar.
  update public.yarismalar set son_an=clock_timestamp()-interval '1 second' where id=y;
  begin
    perform public.kart_yaz(y,p[1],j[3],'[8,8,8,8]',true);
    raise exception sqlstate 'XX000' using message='Geç oy kabul edildi';
  exception when raise_exception then null; end;
  if public.yarisma_akisi(y,'kontrol')<>'eksik' then raise exception 'Eksik kart'; end if;
  if not exists(select from public.kartlar where yarisma_id=y and juri_id=j[2] and durum='otomatik')
    then raise exception 'Otomatik kayıt'; end if;
  perform public.yarisma_akisi(y,'ek_sure',p[1],15);
  begin
    perform public.kart_yaz(y,p[1],j[2],'[7,7,7,7]',true);
    raise exception sqlstate 'XX000' using message='Otomatik kart değişti';
  exception when raise_exception then null; end;
  perform public.kart_yaz(y,p[1],j[3],'[8,8,8,8]',true);
  begin
    perform public.yarisma_akisi(y,'yildiz_ac',null,30);
    raise exception sqlstate 'XX000' using message='Erken yıldız turu';
  exception when raise_exception then null; end;
  for i in 2..4 loop
    perform public.yarisma_akisi(y,'baslat',p[i]);
    for k in 1..3 loop
      oy:=case i when 2 then '[10,10,10,10,10]'::jsonb
                 when 3 then '[10,10,10,10]'::jsonb else '[6,6,6,6]'::jsonb end;
      perform public.kart_yaz(y,p[i],j[k],oy,true);
    end loop;
    perform public.yarisma_akisi(y,'bitir',p[i]);
  end loop;
  perform public.yarisma_akisi(y,'yildiz_ac',null,60);
  if exists(select from public.genel_siralama where yarisma_id=y) then raise exception 'Erken sonuç'; end if;
  insert into public.yildizlar values(y,j[1],p[1]),(y,j[3],p[1]);
  begin
    insert into public.yildizlar values(y,j[1],p[2]);
    raise exception sqlstate 'XX000' using message='İkinci yıldız';
  exception when unique_violation then null; end;
  insert into public.yildizlar values(y,j[2],null);
  if public.yarisma_akisi(y,'kontrol')<>'bitti' then raise exception 'Kapanış'; end if;
  if not exists(select from public.genel_siralama where yarisma_id=y and performans_id=p[1]
     and toplam=35.5 and yildiz=2 and derece=1) then raise exception '35,5 toplam'; end if;
  select string_agg(derece::text,',' order by derece) into sonuc from public.genel_siralama where yarisma_id=y;
  if sonuc is distinct from '1,2,2,3' then raise exception 'Eşitlik hatası'; end if;
  -- Ayrı bir yarışmada jüri sayısını değiştir ve son yıldız süresini geçir.
  y:=gen_random_uuid();
  insert into public.yarismalar(id,ad) values(y,'Ortak birincilik');
  insert into public.juriler(yarisma_id,id,ad_soyad) values(y,j[1],'Tek jüri');
  for i in 1..4 loop
    insert into public.performanslar(yarisma_id,id,sira,ad,tur,kategori)
      values(y,p[i],i,'Aday '||i,'individual','dance');
    insert into public.uyeler(yarisma_id,performans_id,ad_soyad,sinif) values(y,p[i],'Aday '||i,'9/A');
  end loop;
  for i in 1..4 loop
    perform public.yarisma_akisi(y,'baslat',p[i]);
    perform public.kart_yaz(y,p[i],j[1],to_jsonb(array_fill(11-greatest(2,i),array[4])),true);
    perform public.yarisma_akisi(y,'bitir',p[i]);
  end loop;
  perform public.yarisma_akisi(y,'yildiz_ac',null,60);
  update public.yarismalar set son_an=clock_timestamp()-interval '1 second' where id=y;
  begin
    insert into public.yildizlar values(y,j[1],p[3]);
    raise exception sqlstate 'XX000' using message='Geç yıldız';
  exception when raise_exception then null; end;
  perform public.yarisma_akisi(y,'kontrol');
  select string_agg(derece::text,',' order by derece) into sonuc from public.genel_siralama where yarisma_id=y;
  if sonuc is distinct from '1,1,2,3' then raise exception 'Ortak birincilik'; end if;
end $$;
rollback;
