-- #27: topeltvajutus või korduskatse ei lisa sama asja kaks korda.
-- Vorm saadab iga lisamisega ühekordse võtme. Sama omaniku sama võtmega teist rida ei looda,
-- server tagastab siis juba olemasoleva rea.
alter table public.loans add column request_id uuid;

comment on column public.loans.request_id is
  'Lisamise võti (#27). null = vana rida või võtmeta lisamine, need ei piira üksteist.';

-- Omaniku kaupa: teise kasutaja võti ei saa minu lisamist takistada.
-- null-väärtused on Postgresis unikaalsuse mõttes erinevad, seega võtmeta read ei põrka.
alter table public.loans
  add constraint loans_owner_request_unique unique (owner_id, request_id);
