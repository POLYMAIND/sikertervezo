/* Sikermaker — PolyOS-híd (kliens oldal).
 *
 * A böngésző SOSEM beszél közvetlenül a PolyOS API-val, és nem lát PolyOS-tokent: minden hívás a
 * saját /api/polyos végpontunkon megy át, ami szerver-oldalon, a felhasználó SAJÁT összekapcsolt
 * PolyOS-fiókjának tokenjével továbbít (lásd docs/polyos-integracio.md).
 *
 * A modul-kulcsok a PolyOS `api/_modules.js` kulcsai (crm, calendar, bookings, projects, cashflow, campaign),
 * hogy a „megvan-e már neki" ellenőrzés 1:1 egyezzen a PolyOS jogosultságaival.
 */
(function () {
  "use strict";
  const ST = (window.ST = window.ST || {});

  const MODULES = [
    { key: "crm", page: "crm", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="6" r="3"/><path d="M1.8 15.5c0-2.9 2.3-5 5.2-5s5.2 2.1 5.2 5"/><path d="M12 3.3a2.8 2.8 0 010 5.4M14 10.8c1.4.7 2.2 2.4 2.2 4.7"/></svg>', label: "CRM", path: "/crm",
      pitch: "A Kapcsolatok és az Ügyfelek egy valódi CRM-ben: pipeline, e-mail, leadek, egy helyen a csapatoddal.",
      feats: ["Kapcsolatok átküldése egy kattintással", "Pipeline és lead-űrlapok", "E-mail és hírlevél a kontaktjaidnak"],
      views: ["kapcsolatok", "ugyfelek"], push: ["contact", "client"] },
    { key: "calendar", page: "naptar", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="12" rx="1.5"/><path d="M2.5 7h13M6 1.8v3M12 1.8v3"/></svg>', label: "Naptár", path: "/calendar",
      pitch: "Google- és telefonos naptár, határidők és leterheltség egy nézetben.",
      feats: ["Időpontok átküldése a PolyOS Naptárba", "Google és iPhone szinkron", "Terhelés-nézet"],
      views: ["naptar"], push: ["event"] },
    { key: "bookings", page: "foglalas", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="12" rx="1.5"/><path d="M2.5 7h13M6 1.8v3M12 1.8v3M6.5 11l1.8 1.8 3.4-3.6"/></svg>', label: "Foglalás", path: "/bookings",
      pitch: "Megosztható foglalási link: az ügyfeleid maguk foglalnak, a foglalás a naptáradba, a lead a CRM-be kerül.",
      feats: ["Saját foglalási link (Instagram bio, Messenger)", "Emlékeztető mindkét félnek", "A foglaló automatikusan a CRM-be kerül"],
      views: ["naptar", "ma"], push: [] },
    { key: "projects", page: "feladatkezelo", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="13" height="13" rx="2"/><path d="M5.8 9.2l2.2 2.2 4.4-4.8"/></svg>', label: "Feladatkezelő", path: "/task",
      pitch: "Projektek és feladatok határidővel, felelőssel, csapatban.",
      feats: ["Teendők átküldése feladatként", "Projektek, állapotok, határidők", "Csapat-terheltség"],
      views: ["ma", "naptar"], push: ["task"] },
    { key: "cashflow", page: "", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 14l4-4.5 3 2.5 6-7"/><path d="M11.5 5h4v4"/></svg>', label: "Cashflow", path: "/cashflow",
      pitch: "Bevétel, kiadás, előrejelzés: lásd előre, mennyi pénzed lesz a hónap végén.",
      feats: ["Bevétel és kiadás egy helyen", "Runway és előrejelzés", "AI pénzügyi tanácsadó"],
      views: ["ugyfelek", "szamok"], push: ["order"] },
    { key: "campaign", page: "kampanytervezes", icon: '<svg viewBox="0 0 18 18" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 9.5l10-6v11z"/><path d="M12.5 6.5a3 3 0 010 5M5 11l1 4h2l-1-3.6"/></svg>', label: "Kampánytervező", path: "/ads",
      pitch: "A tartalomtervedből kampány: hirdetés, landing oldal, lead-automatizmus.",
      feats: ["Tartalom és ötlet átküldése kampányvázlatnak", "Meta-hirdetések és riportok", "Landing- és lead-automatizmus"],
      views: ["tartalom"], push: ["content", "idea"] },
  ];
  const byKey = (k) => MODULES.find((m) => m.key === k);
  // melyik tervező-elem melyik PolyOS-modulba megy
  const KIND_MODULE = { contact: "crm", client: "crm", event: "calendar", task: "projects", order: "cashflow", content: "campaign", idea: "campaign" };

  let cfg = { connected: false, linked: false, modules: [], baseUrl: "https://www.polyos.hu", mock: false };
  let auth = () => null; // a store adja: () => access token | null

  function init(polyosCfg, tokenFn) {
    cfg = Object.assign(cfg, polyosCfg || {});
    cfg.baseUrl = String(cfg.baseUrl || "https://www.polyos.hu").replace(/\/$/, "");
    if (tokenFn) auth = tokenFn;
  }
  const has = (key) => cfg.linked && Array.isArray(cfg.modules) && cfg.modules.includes(key);
  const openUrl = (key) => cfg.baseUrl + ((byKey(key) || {}).path || "/");
  // „Kipróbálom": a PolyOS modul-oldala (www.polyos.hu/modulok/<oldal>); ahol nincs külön oldal, a modul-áttekintő.
  // A white label csomagról a kapcsolatfelvételi oldalon lehet érdeklődni.
  const upsellUrl = (key, brandSlug) => {
    const ref = "ref=sikermaker" + (brandSlug && brandSlug !== "alap" ? "&partner=" + encodeURIComponent(brandSlug) : "");
    if (key === "whitelabel") return `${cfg.publicUrl || cfg.baseUrl}/kapcsolat?${ref}&tema=whitelabel`;
    const m = byKey(key);
    return `${cfg.publicUrl || cfg.baseUrl}/modulok${m && m.page ? "/" + m.page : ""}?${ref}`;
  };
  const canPush = (kind) => { const m = KIND_MODULE[kind]; return !!m && has(m); };

  async function call(body) {
    const tok = auth();
    const r = await ST.api("/api/polyos", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}),
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { const e = new Error(j.error || "polyos_error"); e.status = r.status; e.detail = j; throw e; }
    return j;
  }
  // Egy tervező-elem átküldése. Visszaad: { id, url? } — az elemre ráírjuk, hogy ne küldjük kétszer.
  async function push(kind, data) { return call({ action: "push", kind, data }); }
  async function status() { return call({ action: "status" }); }
  // összekapcsolás: a szerver ad egy egyszer használatos, a felhasználóhoz kötött PolyOS-engedélykérő címet
  async function connect() { const j = await call({ action: "connect", return_to: ST.native && ST.native.on ? "/app" : location.pathname }); location.href = j.url; }
  async function disconnect() { return call({ action: "disconnect" }); }

  ST.polyos = { MODULES, byKey, KIND_MODULE, init, has, openUrl, upsellUrl, canPush, push, status, connect, disconnect, cfg: () => cfg };
})();
