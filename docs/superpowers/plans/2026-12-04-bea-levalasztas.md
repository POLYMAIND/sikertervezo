# Bea tervezőjének leválasztása — végrehajtási terv

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bea (`bea-szalon`, `enmarkasikertervezo.hu`) tervezője önálló repóból, önálló Vercel-projektből és önálló Supabase-ből fusson, és ne hivatkozzon a Sikermakerre, a Polymaindre vagy a PolyOS-re.

**Architecture:** A `sikertervezo` kód pillanatképe új, privát repóba kerül (`polymaind/enmarka-sikertervezo`, git-előzmény nélkül). A márkakezelés megmarad, de egyetlen márkával fut (`DEFAULT_BRAND=bea-szalon`). A kikerülő funkciók szerveroldali modulja törlődik, a `/api/config` kikapcsolt állapotot jelez, a kliens pedig ebből tudja, hogy a hozzájuk tartozó felület ne jelenjen meg.

**Tech Stack:** Node 18+ Vercel functions, statikus `public/`, Supabase (Postgres, Auth), Brevo, `node --test`.

**Spec:** `docs/bea-levalasztas.md`

## Global Constraints

- Minden a mi fiókjainkban, új projektként készül: GitHub (`polymaind`), Vercel (POLYMAIND team), Supabase, Brevo.
- A domain marad: `enmarkasikertervezo.hu` (és a `www.` változata).
- Kikerül: Stripe, Számlázz.hu, Pro csomag, várólista és Káoszmanager, PolyOS, CRM-szinkron, mobilapp, Sikermaker-landing.
- Hozzáférés: a Shopify-előfizetők és a márka adminjai. Aki beléphet, az minden funkciót kap.
- Bea az adatkezelő. A jogi oldalakon az ő cégadatai szerepelnek, amíg nem érkeznek meg, `[[CÉGNÉV]]` jellegű helykitöltőkkel.
- Valós ügyfél-arculat (logó, színek) nem kerül a kódba: a márka beállítása az adatbázisban él, a költözéskor jön át.

## Review Focus

- Belépés zárolt (nem előfizető) fiókkal: a zárolt képernyőt és a bolt linkjét kell mutatnia, nem a tervezőt.
- Hibás vagy hiányzó Supabase-kapcsolat: a hozzáférés zárolt maradjon (fail-closed), ne nyíljon meg.
- A kikerült végpontok hívása (régi kliens, könyvjelző): 404, ne 500.
- Kliens a kikapcsolt funkciókkal: nincs hiba a konzolban, és nem marad üres gomb.
- A levelekben és a meta-fájlokban nem marad Sikermaker, Polymaind vagy PolyOS (grep-teszt).

---

### Task 1: Új repó a pillanatképpel

- [ ] Privát repó létrehozása: `polymaind/enmarka-sikertervezo`. *(Még nincs: a kód egyelőre helyi git-repóban van, 6 commit, feltöltésre vár.)*
- [x] A `sikertervezo` fő ágának fájljai (`.git` nélkül) bemásolva, első commit: „Kiindulás: sikertervezo pillanatkép”.
- [x] `npm test` → 57/57 pass (kiindulási állapot). Végállapot: 40/40 pass, a böngészős füstteszt hibátlan.

### Task 2: Fizetés és Pro csomag ki

**Files:** törlés: `api/billing.js`, `api/_stripe.js`, `api/stripe-webhook.js`, `api/_szamlazz.js`, `tests/szamlazz.test.mjs`. Módosítás: `api/_plan.js`, `api/_deleteuser.js`, `api/config.js`, `public/js/app.js` (csomagváltó, előfizetés-kártyák).

- [x] Teszt (`tests/plan.test.mjs`): a `userPlan` superadminra, márka-adminra és aktív előfizetőre `{plan:"pro"}`-t ad, lejárt előfizetőre `locked:true`-t, Supabase-hiba esetén is `locked:true`-t.
- [x] `_plan.js`: a `sikertervezo_subscriptions` ág és a `subActive` kikerül.
- [x] `config.billing` → `{ enabled:false }`.
- [x] Teszt zöld, commit.

### Task 3: Várólista, Káoszmanager, indulási dátum ki

**Files:** törlés: `api/waitlist.js`, `api/_waitlist.js`, `api/letoltes.js`, `api/_launchmail.js`, `public/img/km`, `public/img/kaoszmanager-*`. Módosítás: `api/config.js` (`signup: { open:true }`), `api/admin.js`, `public/js/boot.js`, `public/js/app.js`.

- [x] A `boot.js` és az `app.js` várólistás ágai kikerülnek.
- [x] Az új adatbázisban a `signup_open` alapból igaz.
- [x] Commit.

### Task 4: PolyOS és CRM ki

**Files:** törlés: `api/polyos.js`, `api/polyos-callback.js`, `api/_polyos.js`, `api/_crm.js`, `api/crm-sync.js`, `public/js/polyos.js`, `tests/crm.test.mjs`. Módosítás: `api/config.js`, `api/health.js`, `api/me.js`, `vercel.json` (cron ki), `public/app.html`, `public/js/boot.js`, `public/js/app.js`.

- [x] Commit.

### Task 5: Mobil és landing ki

**Files:** törlés: `mobile/`, `api/aasa.js`, `public/js/native.js`, `tests/native.test.mjs`, `public/index.html`, `public/js/start.js`, `public/css/start.css`, `public/img/sm`. Módosítás: `vercel.json` (a `/` mindig `/app`-ra irányít, nincs aasa-rewrite).

- [x] Commit.

### Task 6: Egy márka, semleges szövegek

- [x] `DEFAULT_BRAND=bea-szalon`. Az alap-márka (`alap`) és a platform-arculat rétege kikerül, a márka saját beállítása a teljes arculat.
- [x] A „Márkák” admin-fül kikerül. Az előfizetők és a felhasználók kezelése megmarad.
- [x] A Sikermaker, Polymaind és PolyOS előfordulásai a felületen és a levelekben a márka nevére (`productName`) vagy semleges szövegre cserélődnek.
- [x] Teszt (`tests/branding.test.mjs`): a `api/`, `public/` és `docs/email-sablonok/` alatt nincs `sikermaker`, `polymaind` vagy `polyos` (kis- és nagybetűtől függetlenül).
- [x] Jogi oldalak helykitöltőkkel, és bennük adatfeldolgozóként a Polymaind Kft.

  *Megjegyzés:* ez az egyetlen hely, ahol a Polymaind neve szándékosan megmarad, mert jogilag kötelező. A grep-teszt az adatfeldolgozói bekezdést kivételként kezeli.
- [x] Commit.

### Task 7: Adatbázis

- [x] `supabase/migrations/0001_init.sql`: a megmaradó táblák egyben (brands, brand_admins, brand_members, state, superadmins, audit, ical_feeds, cal_imports, email_log, flags), a szükséges függvényekkel és triggerekkel.
- [x] `scripts/migrate/` export és import a régi adatbázisból: `auth.users`, `auth.identities`, és a `bea-szalon`-hoz tartozó sorok. A kapcsolati adatok környezeti változóból jönnek, a kódban nincs titok.
- [x] Ellenőrző lekérdezés: a régi és az új adatbázisban a sorszámok egyeznek.

### Task 8: Infrastruktúra (jóváhagyás után)

- [ ] Supabase-projekt (EU), Vercel-projekt (POLYMAIND team), Brevo-küldő az `enmarkasikertervezo.hu`-ra.
- [ ] Környezeti változók, új titkos kulcsok.
- [ ] Próbaköltözés, átállás, Shopify-webhookok, takarítás a régi oldalon (lásd a spec 4.5–4.6 pontját).
