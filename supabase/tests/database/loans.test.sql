-- #3: tabeli loans RLS ja piirangud. Käivita: npm run test:db (vajab npx supabase start).
-- Iga fail jookseb transaktsioonis, mis lõpus tagasi keeratakse.
begin;
select plan(22);

-- Kaks kasutajat (nagu kaks anonüümset seadet)
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

-- Kasutaja A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.loans (item, borrower) values ('Laadija', 'Karl') $$,
  'A saab lisada asja, owner_id ja lent_on tulevad vaikimisi'
);
select is(
  (select owner_id from public.loans where item = 'Laadija'),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'owner_id on sisselogitud kasutaja'
);
select is(
  (select lent_on from public.loans where item = 'Laadija'),
  (now() at time zone 'Europe/Tallinn')::date,
  'lent_on vaikimisi täna Eesti aja järgi'
);
select throws_ok(
  $$ insert into public.loans (item, borrower, owner_id)
     values ('Võõras', 'Mari', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null,
  'A ei saa lisada asja B nimele'
);

-- Piirangud
select throws_ok($$ insert into public.loans (item, borrower) values ('', 'Karl') $$,
  '23514', null, 'tühi asi lükatakse tagasi');
select throws_ok($$ insert into public.loans (item, borrower) values (' Mäng ', 'Karl') $$,
  '23514', null, 'trimmimata asi lükatakse tagasi');
select throws_ok($$ insert into public.loans (item, borrower) values (repeat('a', 81), 'Karl') $$,
  '23514', null, 'üle 80 märgi asi lükatakse tagasi');
select throws_ok($$ insert into public.loans (item, borrower) values ('Mäng', repeat('b', 51)) $$,
  '23514', null, 'üle 50 märgi laenaja lükatakse tagasi');
select throws_ok($$ insert into public.loans (item, borrower) values ('Mäng', '') $$,
  '23514', null, 'tühi laenaja lükatakse tagasi');
select throws_ok($$ insert into public.loans (item, borrower) values ('Mäng', ' Karl ') $$,
  '23514', null, 'trimmimata laenaja lükatakse tagasi');
-- Piirid ise on lubatud (kui piirang oleks kogemata 79/49, kukuks see läbi)
select lives_ok($$ insert into public.loans (item, borrower) values (repeat('a', 80), 'Piir') $$,
  '80 märgi asi on lubatud');
select lives_ok($$ insert into public.loans (item, borrower) values ('Piir', repeat('b', 50)) $$,
  '50 märgi laenaja on lubatud');
delete from public.loans where item = repeat('a', 80) or borrower = repeat('b', 50);
select throws_ok(
  $$ insert into public.loans (item, borrower, lent_on)
     values ('Mäng', 'Karl', (now() at time zone 'Europe/Tallinn')::date + 1) $$,
  '23514', null, 'tulevikukuupäev lükatakse tagasi');

-- Eesti ajavöönd: kontrollitakse avaldist, sest kellaajast sõltuv test läbiks
-- päeval ka siis, kui keegi paneks tagasi current_date (UTC, päev vahetuks 02:00).
select matches(
  (select pg_get_expr(d.adbin, d.adrelid) from pg_attrdef d
     join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    where d.adrelid = 'public.loans'::regclass and a.attname = 'lent_on'),
  'Europe/Tallinn',
  'lent_on vaikeväärtus arvestab Eesti aega');
select matches(
  (select pg_get_constraintdef(oid) from pg_constraint
    where conname = 'loans_lent_on_not_future'),
  'Europe/Tallinn',
  'tulevikukuupäeva piirang arvestab Eesti aega');

-- Kasutaja B
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is((select count(*) from public.loans), 0::bigint, 'B ei näe A asju');

update public.loans set returned_at = now() where item = 'Laadija';
delete from public.loans where item = 'Laadija';

select lives_ok($$ insert into public.loans (item, borrower) values ('Raamat', 'Mari') $$,
  'B saab lisada oma asja');

-- Tagasi A-ks: B muudatused ei mõjunud
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select returned_at from public.loans where item = 'Laadija'), null,
  'B ei saanud A asja tagastatuks märkida');
select is((select count(*) from public.loans), 1::bigint,
  'B ei saanud A asja kustutada ja A ei näe B asja');
select throws_ok(
  $$ update public.loans set owner_id = '22222222-2222-2222-2222-222222222222' where item = 'Laadija' $$,
  '42501', null,
  'A ei saa oma asja B-le üle anda');
select lives_ok($$ update public.loans set returned_at = now() where item = 'Laadija' $$,
  'A saab oma asja tagastatuks märkida');

-- Sisselogimata külastaja
reset role;
set local role anon;
select throws_ok($$ select * from public.loans $$, '42501', null,
  'anon ei pääse tabelile ligi');

select * from finish();
rollback;
