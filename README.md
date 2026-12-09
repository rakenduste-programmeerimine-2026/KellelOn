# KellelOn

Rakendus noortele, kes laenavad sõpradele tihti asju (mängud, laadijad, riided, raamatud, tööriistad). Avamisel on kohe näha, mis on välja laenatud, kellele ja kui kaua see juba väljas on.

**Avalik URL:** <https://kellelon.vercel.app>

## Probleem

- **Kasutaja:** noor, kes laenab sõpradele asju mitu korda kuus. Ta on meie päris kontakt (nimi ja kontakt on õpetajal eraldi).
- **Probleem:** ununeb, kellele ja millal midagi laenati. Asjad ei tule tagasi ja ilma kindla teadmiseta on ebamugav küsida.
- **Praegune lahendus:** mälu järgi, vanade sõnumite läbiotsimine, sõpradelt küsimine „kas sul on minu …?“.

### Leiud kontaktiga

- Laenab sõpradele asju mitu korda kuus.
- Mõni asi (nt laadija, mäng) pole tagasi tulnud ja ta ei mäleta, kellel see on.
- Märkmeid ei pea, sest see tundub tülikas. **Lisamine peab võtma paar sekundit.**

## Ulatus

Üks põhiline kasutajateekond: lisa laenatud asi → näe tagastamata asjade nimekirja → märgi tagastatuks.

## Põhifunktsioonid

1. Laenatud asja lisamine: mis, kellele, millal (kuupäev vaikimisi täna).
2. Tagastamata asjade nimekiri, kõige kauem väljas olnud eespool.
3. Asja märkimine tagastatuks.

## Edukriteerium

Kontakt lisab kõik praegu välja laenatud asjad ja leiab 10 sekundi jooksul, kellel konkreetne asi on.

## Käivitamine

Vajalik on Node.js 22.18 või uuem.

```bash
npm install
cp .env.example .env.local   # täida väärtused, vt "Supabase"
npm run dev
```

Rakendus avaneb aadressil <http://localhost:3000>.

`.env.local` on `.gitignore`-is. Ära pane võtmeid reposse.

### Supabase

Andmebaasi skeem on migratsioonidena kaustas `supabase/migrations/`. Supabase CLI tuleb `npm install`-iga kaasa (`npx supabase ...`).

Vali üks kahest:

- **Ühine dev-projekt:** URL ja anon/publishable võti on Supabase'i lehel Project Settings → API Keys. Kirjuta need `.env.local`-isse. Võtit küsi tiimi vestlusest, see ei käi reposse.
- **Lokaalne Supabase** (vajab Dockerit): `npm run db:start` käivitab andmebaasi ja rakendab migratsioonid. Käsk näitab lõpus URL-i ja publishable võtit, need lähevad `.env.local`-isse. `npx supabase db reset` loob skeemi nullist uuesti.

Ühises projektis peab olema sisse lülitatud anonüümne sisselogimine (Dashboard → Authentication → Sign In / Providers → Allow anonymous sign-ins). Lokaalselt teeb seda `supabase/config.toml`. Ühise projektiga sidumiseks käivita üks kord `npx supabase login` ja `npx supabase link --project-ref <ref>`.

Uus skeemimuudatus: `npx supabase migration new <nimi>`, kirjuta SQL loodud faili, siis `npx supabase db reset` (lokaalne) ja pärast mergimist `npx supabase db push` (ühine projekt).

**Tabel `loans`:** üks rida on üks välja laenatud asi (`item`, `borrower`, `lent_on`, `returned_at`). `returned_at = null` tähendab, et asi on veel väljas. RLS lubab igal kasutajal näha ja muuta ainult oma ridu. Sisselogimata külastaja ei pääse tabelile üldse ligi. Kuupäev `lent_on` on Eesti aja järgi.

#### Supabase'i advisori kontroll (#28)

Kontrollitud **9.12.2026** ühises projektis (Security Advisor ja Performance Advisor).

| Leid | Tase | Otsus |
|---|---|---|
| Anonymous Access Policies (`public.loans`) | WARN | **Jääb, teadlik otsus (#4).** Kõik kasutajad on anonüümsed, kontosid pole. Iga reegel kontrollib `owner_id = auth.uid()`, nii et anonüümne kasutaja näeb ja muudab ainult oma ridu. Seda kontrollib `supabase/tests/database/loans.test.sql`, päris keskkonnas kontrollitakse #29-s (teine brauser). |
| Leaked Password Protection Disabled | WARN | **Jääb.** Rakendus paroole ei kasuta (ainult anonüümne sisselogimine). Supabase'i Email-provider võib olla vaikimisi sees, nii et avaliku võtmega saaks Auth API kaudu teha ka parooliga konto. Selline konto näeb RLS-i tõttu ainult oma ridu. Soovitus: Dashboard → Authentication → Sign In / Providers → Email välja (anonüümne sisselogimine jääb sisse). |
| Unused Index `loans_open_by_owner` | INFO | **Jääb.** Indeks on avakuva päringu (`listOpenLoans`) jaoks, kui ridu tuleb juurde. Tootmine kasutab andmebaasi alles pärast #5 mergimist. Väikese tabeli puhul võib Postgres ka edaspidi indeksi asemel kogu tabeli läbi lugeda, seega võib see INFO-leid jääda. |
| *Lisaks käsitsi:* rollil `authenticated` olid ka `TRUNCATE`, `REFERENCES`, `TRIGGER` ja `MAINTAIN` õigused (Supabase'i vaikimisi `grant all`) | – | **Parandatud** migratsiooniga `20261209190040_loans_oiguste_piiramine`: alles on ainult select/insert/update/delete. `TRUNCATE` ei arvesta RLS-i. Data API seda käsku ei paku, seega on see kaitsekiht, mitte avatud auk. Test: `supabase/tests/database/loans-privileges.test.sql`. Ühises projektis kehtib see pärast mergimist ja `npx supabase db push`-i. |

Ühine projekt oli Supabase'i tasuta paketis mitteaktiivsuse tõttu pausile läinud ja taastati 9.12. Enne demo kontrolli, et projekt on aktiivne (Dashboard), muidu ei tööta avalik URL.

### Käsud

```bash
npm test          # testid (node:test, kaust test/)
npm run test:db   # andmebaasi testid (pgTAP, supabase/tests/), vajab npm run db:start
npm run lint
npm run build
```

## Testid

### Automaattestid

CI käivitab need igal PR-il. Arvud on seisuga 10.12.2026 (`main` @ `3544e38`).

| Mida | Kus | Mida kontrollib |
|---|---|---|
| Valideerimine | `test/validate.test.ts` | asi 1–80 ja laenaja 1–50 märki, tühikud trimmitud, kuupäev mitte tulevikus (sama fail kasutab vorm ja server) |
| Vaate loogika | `test/loan-view.test.ts` | "kui kaua väljas" Eesti aja järgi (südaöö, suveaeg), otsing asja ja inimese järgi, "Võta tagasi" vea korral |
| Actionid andmebaasiga | `test/db-store.test.ts` | `owner_id` sessioonist, võõra asja tagastamine annab vea, ajutine sessiooniviga ei loo uut kasutajat |
| Andmehoidla valik | `test/run-action.test.ts`, `test/actions-backend.test.ts` | tootmises ei kasutata kunagi mocki (#26), vead kasutajale eesti keeles |
| Sessioon | `test/supabase-session.test.ts` | anonüümne kasutaja luuakse alles esimesel lisamisel, ajutine viga ei kustuta sessiooni |
| Topeltvajutus (#27) | `test/request-id.test.ts` | lisamise võti: korduskatse saadab sama võtme, muudetud sisu või õnnestumine annab uue |
| Mock ja saladused | `test/mock-store.test.ts`, `test/secrets.test.ts` | mock töötab lepingu järgi, `.env*` failid pole gitis |
| **Kokku `npm test`** | | **111 testi** |
| RLS ja piirangud | `supabase/tests/database/loans.test.sql` | igaüks näeb ja muudab ainult oma ridu, `anon` ei pääse ligi, check-piirangud (22 kontrolli) |
| Õigused | `supabase/tests/database/loans-privileges.test.sql` | ainult select/insert/update/delete, `TRUNCATE` keelatud (4 kontrolli) |
| Topeltvajutus (#27) | `supabase/tests/database/loans-request-id.test.sql` | sama omaniku sama võtmega teist rida ei teki, teise kasutaja võti ei sega (7 kontrolli) |

### Kontroll pärast avaldamist (#29)

Avaldamine on käsitsi, seega tee pärast iga `vercel deploy --prod`-i avalikul URL-il <https://kellelon.vercel.app> läbi:

1. **Lisa** asi: see tuleb kohe nimekirja ja tuleb teade "Lisatud: …".
2. Lisa teine asi varasema kuupäevaga: see tuleb **ettepoole** ja näitab õiget päevade arvu.
3. **Otsi** inimese järgi (suurtähtedega) ja asja järgi: leiab õige asja.
4. **Tagastatud**: rida kaob ja tuleb "Võta tagasi".
5. **Võta tagasi**: rida tuleb tagasi ja jääb alles ka pärast lehe värskendamist.
6. **Teine brauser** (või privaatne aken, ilma küpsisteta): esimese brauseri asju pole näha. See kontrollib, et teisel brauseril on oma sessioon. Ilma küpsiseta ei tehta andmebaasi päringut üldse, RLS-i ennast kontrollivad pgTAP-testid.
7. Brauseri konsoolis pole vigu.
8. Märgi testasjad tagastatuks.

| Kuupäev | Versioon | Kes | Seade | Tulemus |
|---|---|---|---|---|
| 9.12.2026 | `7c76f2d` | Mirko | arvuti brauser | ✅ kõik sammud 1–8 läbitud |
| | | | telefon, "Lisa avakuvale" (#24) | ⏳ tehakse 10.12 enne esitlust |

Pärast 9.12 kontrolli avaldati veel `0d43557` (#39, "Võta tagasi" aegunud sessiooni korral) ja 10.12 öösel `3544e38` (#41, topeltvajutus). Enne viimast avaldamist rakendati ühises projektis migratsioon `20261209214138_loans_request_id`. Andmebaasis kontrolliti tagasikeeratavas transaktsioonis, et sama võtmega teist rida ei teki. Avaleht vastas pärast avaldamist 200 ja seadistusviga polnud. Sammud 1–8 tuleb selle versiooniga uuesti teha.

## Avaldamine (Vercel)

Rakendus on Verceli projektis `kellelon`, avalik URL on <https://kellelon.vercel.app>.

- Keskkonnamuutujad `NEXT_PUBLIC_SUPABASE_URL` ja `NEXT_PUBLIC_SUPABASE_ANON_KEY` on Vercelis seatud nii Production kui ka Preview jaoks. Kasutusel on ainult publishable võti. `service_role` võtit rakendus ei kasuta ja see ei ole Vercelis.
- Vercel pole GitHubiga ühendatud: kursuse organisatsioonis pole Verceli GitHubi rakendust ja selle lubamiseks on vaja admin-õigust. Seepärast avaldatakse käsitsi.
- **Uus migratsioon enne avaldamist:** kui `main`-is on uus fail `supabase/migrations/`-is, rakenda see enne avaldamist ühises projektis (`npx supabase db push`). Muidu kasutab uus kood veergu, mida andmebaasis veel pole, ja nt lisamine ebaõnnestub. Kontroll: `npx supabase migration list`.
- Tootmises ei kasutata kunagi mocki (#26). Kui Supabase'i muutujad build'i ajal puuduvad, näitab rakendus viga.
- Avaldab projekti omanik (Maiko), sest `vercel deploy` töötab ainult masinas, mis on Verceli projektiga lingitud. Teises masinas tuleb enne käivitada `npx vercel link --project kellelon` (vaja on ligipääsu Verceli projektile).
- Avaldamise sammud:
  ```bash
  git checkout main && git pull
  git status            # peab olema puhas: ilma kohalike muudatuste ja jälgimata failideta
  npx supabase migration list   # kas kõik migratsioonid on ühises projektis rakendatud
  npx vercel deploy --prod
  ```
  Pärast avaldamist tee läbi "Kontroll pärast avaldamist" (jaotises "Testid").

## Töövoog

1. Vaata tööjärjekorda (#14) ja võta issue, mille kõik blokeerijad on suletud.
2. Võta värske `main` ja tee haru: `git checkout main && git pull && git checkout -b <nr>-<lühike-nimi>`.
3. Commiti väikeste tükkidena, sõnum eesti keeles ja viitega issuele (`Refs #3`).
4. Ava PR `main`-i vastu, kirjelduses `Closes #<nr>`.
5. **CI** (`.github/workflows/ci.yml`) käivitab igal PR-il `npm ci`, `lint`, `test` ja `build`.
6. Teine tiimiliige vaatab PR-i üle. **Otse `main`-i ei pushi keegi** (kokkulepe). Tehniline kaitse (roheline CI ja heakskiit kohustuslikud) lisandub, kui õpetaja selle seadistab (#16).

Täpsemad reeglid on failis [AGENTS.md](AGENTS.md).

## Sisselogimine ja piirangud

Kontosid ja registreerimist pole, sest lisamine peab võtma paar sekundit (#4). Esimesel lisamisel saab seade **anonüümse Supabase'i kasutaja**, mille sessioon hoitakse brauseri küpsistes. Iga brauser on eraldi kasutaja ja näeb ainult oma asju (RLS).

- **Piirang:** kui brauser kustutab küpsised (või avad rakenduse teises brauseris või seadmes), pole varem lisatud asjad enam nähtavad. Avalehe lõpus on kasutajale selle kohta märge (#30).
  - iPhone'is võib avakuvale lisatud rakendusel (manifest, #24) olla Safarist eraldi küpsised. Lisa rakendus avakuvale **enne** esimest kasutamist ja kasuta seda sealt.
  - **Järgmine samm (pole tehtud):** konto või muu viis anonüümne kasutaja püsivaks teha, et asjad oleks näha ka teises seadmes. Praegu jäi see välja, sest see oleks suur uus funktsioon (SPEC p 9) ja registreerimine teeks esimese lisamise aeglasemaks.
- Anonüümseid sisselogimisi on Supabase'is vaikimisi kuni 30 tunnis ühe IP kohta. Kui palju inimesi proovib korraga sama võrgu (nt kooli Wi-Fi) kaudu, võib piir täis saada. Vajadusel tõsta seda Dashboardis (Authentication → Rate Limits).
- Arenduses ilma `.env.local`-ita (Supabase seadistamata) töötab rakendus mälus hoitava mockiga. Andmed on kõigile ühised ja kaovad serveri taaskäivitamisel. Tootmises (`next start`, Vercel) mocki ei kasutata, seal peavad muutujad olemas olema.

## Projekti seis (Projekt 2)

Kursuse nõuded on failis [SPEC.md](SPEC.md). Tiimi tööreeglid on failis [AGENTS.md](AGENTS.md).
