-- Birinci hafta için yalnızca örnek sahne seçimi.
begin;
create table public.prova_sahnesi (
  id smallint primary key check (id = 1),
  entry_id text not null check (length(entry_id) between 1 and 64)
);
alter table public.prova_sahnesi enable row level security;
revoke all on public.prova_sahnesi from public, anon, authenticated;
grant select, update on public.prova_sahnesi to service_role;
insert into public.prova_sahnesi (id, entry_id) values (1, 'p1');
commit;
