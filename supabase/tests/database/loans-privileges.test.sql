-- #28: tabeli loans õigused (vähimad õigused). Käivita: npm run test:db.
begin;
select plan(4);

select table_privs_are(
  'public', 'loans', 'authenticated',
  array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'authenticated: ainult select/insert/update/delete (RLS piirab need omaniku ridadele)'
);

-- Postgres 17 õigus, mida table_privs_are ei pruugi kontrollida.
select ok(
  not has_table_privilege('authenticated', 'public.loans', 'MAINTAIN'),
  'authenticated: maintain-õigust pole'
);

select table_privs_are(
  'public', 'loans', 'anon',
  array[]::text[],
  'anon: tabelile pole ühtegi õigust'
);

-- TRUNCATE ei arvesta RLS-i, seega ei tohi kasutaja seda teha.
set local role authenticated;
select throws_ok(
  $$ truncate public.loans $$,
  '42501',
  null,
  'authenticated ei saa tabelit tühjendada'
);

select * from finish();
rollback;
