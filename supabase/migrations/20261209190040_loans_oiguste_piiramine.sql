-- #28: vähimate õiguste põhimõte tabelil loans.
-- Supabase annab uuele tabelile rollile "authenticated" kõik õigused (grant all): lisaks
-- select/insert/update/delete ka truncate, references, trigger ja Postgres 17-s maintain.
-- Rakendus vajab ainult select/insert/update/delete ja need on RLS-iga piiratud.
-- TRUNCATE ei arvesta RLS-i. Data API (PostgREST) seda käsku ei paku, seega on see kaitsekiht.
-- "revoke all" + vajalikud tagasi, et tulemus ei sõltuks Postgresi versioonist.
revoke all on public.loans from authenticated;
grant select, insert, update, delete on public.loans to authenticated;
