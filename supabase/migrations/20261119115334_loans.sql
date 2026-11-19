-- #3: laenatud asjad. Üks rida = üks välja laenatud asi.
-- Iga kasutaja (ka anonüümne) näeb ja muudab ainult oma ridu (RLS allpool).

create table public.loans (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item        text not null,
  borrower    text not null,
  -- Kuupäev Eesti aja järgi: UTC-s algaks päev alles kell 02:00/03:00.
  lent_on     date not null default (now() at time zone 'Europe/Tallinn')::date,
  returned_at timestamptz,
  created_at  timestamptz not null default now(),

  -- Samad reeglid mis rakenduse valideerimises (#2). Väärtus peab olema juba trimmitud.
  constraint loans_item_length check (item = btrim(item) and char_length(item) between 1 and 80),
  constraint loans_borrower_length check (borrower = btrim(borrower) and char_length(borrower) between 1 and 50),
  -- Mitte tulevikus (Eesti aja järgi) ega ilmselgelt vale aasta.
  constraint loans_lent_on_range check (
    lent_on >= date '2000-01-01'
    and lent_on <= (now() at time zone 'Europe/Tallinn')::date
  )
);

comment on table public.loans is 'Välja laenatud asjad. returned_at null = asi on veel väljas.';

-- Avakuva päring: minu tagastamata asjad, vanim eespool.
create index loans_open_by_owner on public.loans (owner_id, lent_on) where returned_at is null;

-- RLS: ainult omanik. Anonüümsed Supabase'i kasutajad on rollis "authenticated".
alter table public.loans enable row level security;

create policy "loans: omanik näeb oma asju"
  on public.loans for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "loans: omanik lisab ainult enda nimele"
  on public.loans for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- with check takistab owner_id muutmist teise kasutaja omaks.
create policy "loans: omanik muudab oma asju"
  on public.loans for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "loans: omanik kustutab oma asju"
  on public.loans for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Sisselogimata külastaja (anon) ei pääse tabelile üldse ligi, ka mitte RLS-i kaudu.
revoke all on public.loans from anon;
