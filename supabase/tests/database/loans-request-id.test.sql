-- #27: sama lisamise võtmega teist rida ei looda. Käivita: npm run test:db.
begin;
select plan(7);

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.loans (item, borrower, request_id)
     values ('Laadija', 'Karl', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  'A lisab asja võtmega'
);
select throws_ok(
  $$ insert into public.loans (item, borrower, request_id)
     values ('Laadija', 'Karl', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  '23505', null,
  'sama võtmega teist rida ei looda'
);
select lives_ok(
  $$ insert into public.loans (item, borrower) values ('Mäng', 'Karl'), ('Mäng', 'Karl') $$,
  'võtmeta read (null) ei piira üksteist'
);
select is((select count(*) from public.loans), 3::bigint, 'A-l on täpselt kolm rida');

-- Kasutaja B sama võtmega: piirang on omaniku kaupa, võõras võti ei takista lisamist.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.loans (item, borrower, request_id)
     values ('Raamat', 'Mari', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') $$,
  'B saab sama võtmega lisada oma asja'
);
select is((select count(*) from public.loans), 1::bigint, 'B näeb ainult oma ühte rida');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*) from public.loans), 3::bigint, 'B lisamine ei muutnud A ridu');

select * from finish();
rollback;
