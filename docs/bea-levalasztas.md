# Bea white label tervezőjének leválasztása a Sikermakerről

Átadás Marcsinak. Ez a dokumentum az eddigi megbeszélés összefoglalója: mit kértünk, hol tartunk, mi a terv, mi van még nyitva, és mi a Beának szóló levél szövege.
**Állapot:** csak terv, a kódhoz, az adatbázishoz és a beállításokhoz még senki nem nyúlt.

---

## 1. A kérés

Bea (az egyetlen white label ügyfelünk) tervezőjét teljesen külön kell választani a Sikermakertől: saját arculattal, saját adatokkal és saját adatbázissal működjön, és ne kapcsolódjon a Sikermakerhez.

## 2. Hogyan működik most

- Bea márkája egy sor a közös `sikertervezo_brands` táblában (`plan='whitelabel'`). A felhasználói a közös Supabase-ben vannak. A `sikertervezo_state` a felhasználó és a márka szerint tárolja az adatokat. A belépés közös, így egy fiók mindkét márkában él.
- A kód, a Vercel-projekt és a domain-hozzárendelés (`BRAND_HOSTS`) közös.
- Bea a saját Shopify-boltjában árulja az előfizetést (Appstle). A Shopify-webhook a `sikermaker.hu/api/shopify?brand=<slug>` címre jön, a fizetők a `sikertervezo_brand_members` táblába kerülnek. A márka „Csak előfizetők” módban fut (lásd `docs/white-label-shopify.md`).
- Az arculata a mi platform-arculatunkra (`sikertervezo_platform`) épül rá, nem önálló (`api/_brands.js`).
- Nagyjából 300 helyen szerepel a kódban a Sikermaker, a Polymaind vagy a PolyOS: a felületen (`app.js`, `boot.js`), a levelekben (`auth-email.js`, `_welcomemail.js`, `docs/email-sablonok/*`), a jogi oldalakon és a meta-fájlokban.
- A PolyOS, a CRM-szinkron, a Stripe és a Számlázz.hu, a várólista (Káoszmanager) és a mobilapp mind a közös kódban van.
- Bea márkájának slugja és jelenlegi domainje még nincs ellenőrizve. Ezt az adatbázisban kell megnézni.

## 3. Döntések

| Kérdés | Döntés |
|---|---|
| Ki az adatkezelő? | **Bea** (az ő cége) |
| Ki üzemelteti? | **Mi.** Minden szolgáltatás a **mi fiókjainkban, új, különálló projektként** készül: GitHub, Vercel, Supabase, Brevo (és ha kell, a Google OAuth-alkalmazás) |
| Mi van Beánál? | Csak a **domain** (még el kell kérni tőle, és vagy átadja nekünk a DNS kezelését, vagy ő állítja be a megadott rekordokat) és a **Shopify-boltja** (már az övé) |
| Mobilapp | **Nem kell** |
| Stripe, Számlázz.hu, Pro csomag | **Nem adjuk ki neki**, kikerülnek a kódjából |
| Várólista (Káoszmanager) | **Nem kell**, kikerül |
| PolyOS, CRM | Kikerül (a „ne kapcsolódjon hozzánk” miatt) |

Ebből következik:
- **Adatfeldolgozói szerződés kell.** Bea az adatkezelő, de az adatbázis a mi fiókunkban lesz, így mi leszünk az adatfeldolgozója. Ezt egy rövid szerződéssel kell rendezni, és a mi adatkezelési tájékoztatónkba is be kell írni, hogy a tárhelyet mi adjuk.
- **A díjak minket terhelnek:** a Supabase (kb. 25 USD/hó), a Vercel és a Brevo (kis mennyiségig ingyenes). Meg kell beszélni, hogy ezt tovább számlázzuk-e Beának.
- Mivel a kód nálunk marad, nem kell felhasználási jogról szerződni, és a hibajavítás is a miénk marad.

## 4. A terv

### 4.1 Új, különálló környezet (a mi fiókjainkban)
- **Új GitHub-repó** a jelenlegi kód kitakarított másolatával. *(Javaslat: külön repó, nem a mostani konfigurálása, mert sok minden kikerül belőle, és így biztosan nem keveredik semmi.)*
- **Új Vercel-projekt,** saját környezeti változókkal és új titkos kulcsokkal (`LINK_ENC_KEY`, `CRON_SECRET`, `SEND_EMAIL_HOOK_SECRET`). A `LINK_ENC_KEY` régi értékére a költözésnél még szükség lehet, ha titkosított adat is átjön.
- **Új Supabase-projekt** EU-régióban, Pro csomaggal a mentések miatt.
- **Brevo** (a mi fiókunkban, külön küldővel): Bea domainjéről küld, ehhez SPF/DKIM rekordok kellenek a domainjén. Ez lesz az auth-levelek küldője.
- **Domain:** Bea DNS-ében a Vercelre irányítjuk.
- **Google-naptár szinkron:** saját Google OAuth-alkalmazás kell hozzá, és a Google hitelesítése akár hetekig is tarthat. Bea dönti el, kell-e az induláskor (benne van a levélben). Ha nem, az elején kimarad.
- **GA és Meta pixel:** a sajátja, vagy kikapcsolva.

### 4.2 Mit veszünk ki a kódból
| Ki | Fájlok |
|---|---|
| Stripe, Számlázz.hu, Pro csomag | `api/billing.js`, `api/_stripe.js`, `api/stripe-webhook.js`, `api/_szamlazz.js`, a számlatábla (`0011`), a csomagváltó a felületen |
| Várólista és Káoszmanager | `api/waitlist.js`, `api/_waitlist.js`, `api/letoltes.js`, `api/_launchmail.js`, az indulási dátum (`0010`), `public/img/km`, a kapcsolódó részek a `boot.js`-ben és az `app.js`-ben |
| PolyOS és CRM | `api/polyos.js`, `api/polyos-callback.js`, `api/_polyos.js`, `public/js/polyos.js`, `api/_crm.js`, `api/crm-sync.js`, a cron a `vercel.json`-ben, a polyos-táblák |
| Mobilapp | `mobile/`, `api/aasa.js`, `public/js/native.js`, az iOS-hez kapcsolódó változók |
| Sikermaker-landing | `public/index.html`, `public/js/start.js`, `public/css/start.css`, `public/img/sm` |
| A hozzájuk tartozó tesztek | `szamlazz`, `crm`, `native` |

**A csomaglogika egyszerűbb lesz:** nála nincs ingyenes és Pro, mindenki mindent kap, aki beléphet. Belépni a Shopify-előfizetők és Bea tudnak. Az `api/_plan.js` erre szűkül. A regisztrációs kapcsolót (`sikertervezo_flags.signup_open`) bekapcsoljuk, mert a hozzáférést úgyis a „csak előfizetők” zár szabályozza.

### 4.3 Mit írunk át
- **Arculat:** az ő színei, logója és betűi lesznek az alapértelmezettek, nem a mi platform-arculatunkra épülnek rá. Ikonok, manifest, favicon, og-kép, `sitemap.xml`, `robots.txt`, `llms.txt`.
- **Szövegek:** a Sikermaker, Polymaind és PolyOS előfordulásai a felületen és minden levélben. Ebből a `hello@polymaind.hu` is kikerül.
- **Jogi oldalak:** ÁSZF, adatkezelés, impresszum Bea cégadataival (`scripts/build-legal.py`). Az adatfeldolgozó (mi) is szerepeljen benne.
- **`vercel.json`:** host-szabály (a sikermaker-es redirect), CSP, cron.
- **Admin:** Bea a superadmin (`SUPERADMIN_EMAILS`). A „Márkák” fül kikerülhet, mert egy márka van. Az előfizetők kezelése megmarad.

### 4.4 Adatbázis és költözés
1. Az új Supabase-en a szükséges migrációk futnak (`0001`–`0012`), a kidobott funkciók táblái nélkül.
2. Auth-beállítások: átirányítási URL-ek, e-mail hook, sablonok.
3. **Átvisszük:**
   - a márkája beállítását (`sikertervezo_brands` sor: arculat, idézetek, könyvek, funkciók, hozzáférés);
   - az adminjait (`sikertervezo_brand_admins`) és az előfizetőit (`sikertervezo_brand_members`);
   - az ő márkájához tartozó tervező-adatokat (`sikertervezo_state`, `brand_slug = <slug>`);
   - a naptár-feedeket és -importokat (`sikertervezo_ical_feeds`, `sikertervezo_cal_imports`);
   - **a felhasználóit** (`auth.users` és az identitások) ugyanazzal az azonosítóval és jelszó-hash-sel. Ezért nem kell új jelszó, csak egyszer újra be kell lépni.
4. Akinek mindkét márkában van fiókja, annak két független fiókja lesz. Nálunk csak a Sikermaker-adata marad meg.
5. **Előbb próbaköltözés,** és a végén ellenőrizzük, hogy minden felhasználó és minden adat megvan-e (sorszámok, mintavétel).

### 4.5 Átállás
1. A felhasználók tájékoztatása előre (Bea mint adatkezelő küldi, mi írjuk a szöveget).
2. Rövid leállás egy csendes időpontban, végső adatmásolás, DNS-átállítás.
3. A 3 Shopify-webhook (Rendelés kifizetése, létrehozása, törlése) átirányítása az új címre, az új aláíró kulcs beállítása a Vercelben.
4. Ellenőrzés: belépés, mentés, előfizetői zár, próbavásárlás (100%-os kuponnal).
5. **Ha a domain változik,** a naptár-feliratkozási linkek eltörnek. A felhasználóknak újra fel kell iratkozniuk, és a régi címről érdemes átirányítást tenni.

### 4.6 Nálunk utána (1–2 hét türelmi idő után)
- Bea adatainak és felhasználóinak törlése a Sikermaker-adatbázisból. Aki nálunk is használja a Sikermakert, annak csak az ottani adatai maradnak meg.
- A `BRAND_HOSTS` és a `SHOPIFY_WEBHOOK_SECRETS` bejegyzéseinek törlése.
- A `docs/white-label-shopify.md` takarítása, mert név szerint szerepel benne Bea.
- Döntés arról, hogy marad-e white label ajánlatunk.

### 4.7 Munka
Mobilapp és fizetés nélkül körülbelül **3–4 munkanap**, plusz a domain (DNS) beállítása Beával. Ebben nincs benne a Google hitelesítésének várakozási ideje, ha a naptár-szinkron kell.

## 5. Nyitott kérdések

| Kérdés | Kitől |
|---|---|
| Domain | Beától (a levélben kérjük) |
| Céges adatok a jogi oldalakhoz | Beától (a levélben kérjük) |
| Google-naptár szinkron kell-e az induláskor? | Beától (a levélben kérjük) |
| Adatfeldolgozói szerződés | Nálunk: el kell készíteni, jogászi átnézéssel |
| Továbbszámlázzuk-e a Supabase és a Vercel díját? | Nálunk |
| Bea márkájának slugja, jelenlegi domainje, a felhasználók száma | Az adatbázisból kell kinézni a kezdéskor |

## 6. A Beának szóló levél (végleges szöveg)

Még nincs elküldve. A `[a neved]` helyére a küldő neve kerül.

---

**Tárgy:** Költözik a tervező a saját házadba 🏡

Szia Bea!

Jó hírem van: szétszedjük a terveződet a Sikermakertől, és teljesen önálló lesz. Saját címen, saját arculattal, a felhasználóid adatai pedig külön adatbázisban lesznek, semmi nem keveredik a mieinkkel. A felhasználóidnak szinte semmi nem változik: ugyanazzal a jelszóval lépnek be, és minden tervük megmarad.

A technikai részt (a kódot, a tárhelyet, az adatbázist és a levélküldést) mi intézzük, neked ezzel nem lesz dolgod. Pár dolog kellene csak tőled:

1. **Domain.** Milyen címen fusson? Ha már van ötleted vagy megvett címed, írd meg. Ha nincs, segítünk kitalálni.
2. **Hozzáférés a domain beállításaihoz.** A levelek (regisztráció, jelszócsere stb.) a te címedről mennek majd ki a felhasználóidnak, ehhez és az oldal bekötéséhez pár beállítást kell tenni a domainnél. Vagy adj hozzáférést, és megcsináljuk mi, vagy küldjük a pontos listát, és beírod te (vagy akinél a domain van).
3. **Céges adatok.** Mivel ezentúl te kezeled a felhasználóid adatait, az ÁSZF-be és az adatkezelési tájékoztatóba a te céged kerül. Küldd át a cégnevet, a címet, az adószámot és egy kapcsolattartó e-mail-címet.
4. **Google-naptár összekötés.** Kell az induláskor? Ehhez a Google-nek is jóvá kell hagynia az appodat, és ez akár pár hétig is eltarthat. Ha nem sürgős, később is ráérünk.

Amire még számíts:
- A költözés előtt a felhasználóidnak küldünk egy rövid levelet, hogy tudják, mi történik. A szövegét megírjuk, te csak rábólintasz.
- Maga az átköltözés egy rövid leállással jár, ezt egy csendes időpontra tesszük.
- A Shopify-boltodban pár beállítást át kell majd írni. Ebben végigvezetünk.

Ha bármi kérdésed van, írj vagy hívj nyugodtan!

Puszi,
[a neved]
