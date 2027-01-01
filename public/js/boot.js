/* Sikermaker — indítás.
 * 1) /api/config: márka + csomag + Supabase + PolyOS-beállítás (a szerver dönti el, mi jár)
 * 2) arculat felrakása  3) belépés / regisztráció / bemutató mód  4) a terv betöltése  5) a tervező indítása
 */
(function () {
  "use strict";
  const ST = window.ST, TH = ST.theme, store = ST.store, PX = ST.polyos;
  // iOS-app (App Store-mód): nincs vásárlás és vásárlásra utalás, nincs PWA-telepítés (lásd js/native.js)
  const NATIVE = !!(ST.native && ST.native.on), NOBUY = !!(ST.native && ST.native.store);
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DEMO_PLAN_KEY = "sikertervezo:demo-plan", DEMO_BRAND_KEY = "sikertervezo:demo-brand", DEMO_CHOSEN = "sikertervezo:demo";
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };

  // Bemutató white label márka (kitalált minta, NEM valós ügyfél) — csak bemutató módban, a csomagváltóval.
  const DEMO_WL = { slug: "minta-marka", plan: "whitelabel", productName: "Minta Sikerműhely", tagline: "A csapatom napi tervezője", ownerName: "Minta Márta",
    colors: { accent: "#0F766E", highlight: "#F2B84B", sidebar: "accent", background: "#F3F1EC" }, fonts: "elegans",
    founder: { enabled: true, perk: "Minta: örökre a mostani áron használod a tervezőt." }, upsell: true };

  let config, brandRaw, app = null;

  /* ---------- telepítés (PWA) ---------- */
  let installEvt = null;
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isSamsung = () => /SamsungBrowser/i.test(navigator.userAgent);
  const UA = navigator.userAgent;
  const isDesktop = () => !/android|iphone|ipad|ipod|mobile/i.test(UA) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isFirefox = () => /firefox\//i.test(UA);
  const isChromium = () => /chrome\/|edg\//i.test(UA);
  const isMacSafari = () => /macintosh/i.test(UA) && /safari\//i.test(UA) && !isChromium() && !isFirefox();
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (app) app.render(); });
  window.addEventListener("appinstalled", () => { installEvt = null; if (app) app.render(); });
  const install = {
    standalone: isStandalone,
    // Androidon / asztali Chrome-ban a böngésző saját telepítő ablaka; iPhone-on csak útmutatót tudunk adni
    // Samsung Internet: telepíthető leíróból a böngésző saját (régi Android-célú) csomagot gyárt, amit a Play Protect letilt.
    // Ott a leíró böngészős (api/manifest.js) → parancsikon kerül a kezdőképernyőre; útmutatót adunk, Chrome opcionális
    // asztali gépen is: Chrome/Edge saját telepítője, Safari (Mac) „Hozzáadás a Dockhoz”, Firefox és más: parancsikon / útmutató
    mode: () => (NATIVE || isStandalone() ? "" : isSamsung() ? "samsung" : installEvt ? "prompt" : isIOS() ? "ios" : isDesktop() ? (isMacSafari() ? "macsafari" : isFirefox() ? "firefox" : isChromium() ? "chromium" : "desktop") : ""),
    chromeUrl: () => "intent://" + location.host + location.pathname + location.search + "#Intent;scheme=https;package=com.android.chrome;end",
    prompt: async () => { if (!installEvt) return false; installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); installEvt = null; return !!(r && r.outcome === "accepted"); },
  };
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }

  async function getConfig() {
    try {
      const r = await ST.api("/api/config" + location.search, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) {
      // statikus kiszolgálás (pl. helyi előnézet): semleges alap, csak bemutató mód
      return { brand: { slug: "alap", plan: "alap" }, supabase: null, polyos: { enabled: false }, legal: {} };
    }
  }

  function paintChrome(raw) {
    const eb = TH.effectiveBrand(raw);
    const logo = eb.logo ? `<img class="logo" src="${esc(eb.logo)}" alt="${esc(eb.productName)} logó">` : `<span class="logo" aria-hidden="true">${TH.svg(TH.MARK).replace('width="48" height="48"', 'width="72" height="72"')}</span>`;
    $("#brandrow").innerHTML = `${logo}<div class="brand">${esc(eb.productName)}<small>${esc(eb.tagline)}</small></div>`;
    document.title = eb.productName;
    // a böngészőfül ikonja a márka színeit követi (logó nélkül a jel a kiemelőszínnel), szerkesztés közben is élőben
    const fi = document.querySelector('link[rel="icon"]'); if (fi) { fi.setAttribute("type", eb.plan !== "whitelabel" || !eb.logo || /\.svg$|^data:image\/svg/.test(eb.logo) ? "image/svg+xml" : ""); fi.setAttribute("href", eb.plan !== "whitelabel" ? "/favicon.svg" : eb.logo || "data:image/svg+xml;charset=utf-8," + encodeURIComponent(TH.svg(TH.MARK))); }
    const at = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (at) at.setAttribute("content", eb.productName);
    const mf = $("#manifest"); if (mf) mf.setAttribute("href", "/api/manifest" + location.search);
    const ai = $("#appleicon"); if (ai) ai.setAttribute("href", eb.logo && eb.logo !== TH.LOGO ? "/api/icon?size=180" + (location.search ? "&" + location.search.slice(1) : "") : "/icons/apple-touch-icon.png?v=2");
  }
  function setFoot(t) { const f = $("#foot"); if (f) f.innerHTML = t; }

  /* ---------- belépés / regisztráció ---------- */
  let wlDone = "";
  // Zárt regisztrációnál a belépés rejtve van; a meglévő fiókok (Polymaind, tesztelők) a /app?belepes címen lépnek be.
  const LOGIN_KEY = "sikertervezo:login";
  const signupOpenNow = () => !!(config.signup && config.signup.open);
  function loginAllowed() {
    if (new URLSearchParams(location.search).has("belepes")) { try { sessionStorage.setItem(LOGIN_KEY, "1"); } catch (e) {} return true; }
    try { return sessionStorage.getItem(LOGIN_KEY) === "1"; } catch (e) { return false; }
  }
  // „Nyitás: november 7., szombat 10:00 (még 3 nap 18 óra)" — a nyitás időpontját az Adminban lehet állítani
  function launchLine() {
    const at = config.signup && config.signup.launchAt, t = at ? Date.parse(at) : 0;
    if (!t || t <= Date.now()) return "";
    let when = ""; try { when = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", month: "long", day: "numeric", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(t)); } catch (e) { return ""; }
    const h = Math.floor((t - Date.now()) / 36e5), d = Math.floor(h / 24);
    return `Nyitás: ${when} (még ${d ? d + " nap " : ""}${h % 24} óra)!`;
  }
  // „csak előfizetők” white label márka: nincs bemutató mód (az app csak előfizetőknek)
  const membersOnly = () => { const eb = TH.effectiveBrand(brandRaw); return !!(eb.plan === "whitelabel" && eb.access && eb.access.members); };
  function authScreen(tab, msg) {
    tab = tab || "belepes";
    const hideLogin = !signupOpenNow() && !loginAllowed();
    if (hideLogin && tab === "belepes") tab = "regisztracio";
    const eb = TH.effectiveBrand(brandRaw), legal = config.legal || {};
    const link = (u, t) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : t);
    const open = !!(config.signup && config.signup.open);
    const wlBrand = eb.plan === "whitelabel";
    // Pro választás a regisztrációnál: a meglévő „Pro-szándék” útvonalat használja (megerősítés után egyenesen a fizetésre visz)
    const planPick = open && !wlBrand && !NOBUY;
    const proPicked = planPick && !!ls.get(PRO_INTENT);
    const chk = (name, html, req) => `<label class="acheck"><input type="checkbox" name="${name}"${req ? " required" : ""}><span>${html}</span></label>`;
    const fld = (label, input, extra) => `<label class="f">${extra ? `<span class="frow"><span>${label}</span>${extra}</span>` : `<span>${label}</span>`}${input}</label>`;
    let body, eyebrow = "", title, lead = "";
    if (tab === "regisztracio" && !open) {
      if (wlDone) {
        eyebrow = "Feliratkoztál a várólistára"; title = `Köszönjük. <em>A Káoszmanager úton van.</em>`;
        lead = "A linket e-mailben is elküldtük. Ha nem látod, nézd meg a Promóciók mappát is.";
        body = `<ol class="numlist"><li><span>01</span>Nyomtasd ki, és tedd az íróasztalodra</li><li><span>02</span>Szólunk, amint megnyílik az app</li><li><span>03</span>Addig a demóban körülnézhetsz</li></ol>
        <div class="row" style="gap:10px"><a class="btn lg" href="${esc(wlDone)}" data-dl>Letöltöm a Káoszmanagert</a>${membersOnly() ? "" : `<button type="button" class="btn lg ghost" data-auth-act="demo">Demó megnyitása</button>`}</div>`;
      } else {
        eyebrow = "Várólista"; title = `Hamarosan <em>nyitunk.</em>`;
        lead = `<b>${launchLine() || "Hamarosan nyitunk!"}</b> Iratkozz fel, és elsőként szólunk. Ajándékba most letöltheted a <b>Káoszmanagert</b>, a nyomtatható tervező- és matricacsomagunkat.`;
        body = `<form class="stack aform" data-auth="waitlist">
        ${fld("E-mail-cím", `<input type="email" name="email" autocomplete="email" placeholder="nev@vallalkozas.hu" required>`)}
        <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
        ${chk("consent", `Feliratkozom a várólistára: az e-mail-címemet a Polymaind csak az indulásról szóló értesítéshez és az ajándék elküldéséhez használja. Bármikor kérhetem a törlését.${legal.privacy ? " " + link(legal.privacy, "Adatkezelési tájékoztató") : ""}`, true)}
        <button class="btn lg">Feliratkozom és letöltöm</button></form>`;
      }
    } else if (tab === "regisztracio") {
      eyebrow = "Fiók"; title = evIntent() ? `Tervezzük meg <em>az évedet.</em>` : `Kezdjük <em>az elején.</em>`; lead = evIntent() ? "Ingyenes, bankkártya nélkül. Regisztráció után egyből a kérdések jönnek, és a terved a fiókodban marad." : "Egy perc, bankkártya nélkül.";
      body = `<form class="stack aform" data-auth="signup">
        ${fld("Név", `<input type="text" name="name" autocomplete="name" placeholder="Kovács Anna" required maxlength="60">`)}
        ${fld("E-mail-cím", `<input type="email" name="email" autocomplete="email" placeholder="nev@vallalkozas.hu" required>`)}
        ${fld("Jelszó", `<input type="password" name="password" autocomplete="new-password" placeholder="Legalább 8 karakter" minlength="8" required>`)}
        ${planPick ? `<fieldset class="planpick"><legend>Csomag</legend>
          <label class="plopt"><input type="radio" name="plan" value="ingyenes"${proPicked ? "" : " checked"}><span class="grow"><b>Ingyenes</b><small>Örökre, kártya nélkül</small></span><span class="plp">0 Ft</span></label>
          <label class="plopt"><input type="radio" name="plan" value="pro"${proPicked ? " checked" : ""}><span class="grow"><b>Pro</b><small>Ügyfelek, tartalom, naptárszinkron</small></span><span class="plp">1 990 Ft / hó</span></label></fieldset>` : ""}
        ${wlBrand ? chk("brandok", `Tudomásul veszem, hogy a tervező gazdája (${esc(eb.ownerName || eb.productName)}) látja a nevemet, e-mail-címemet, a regisztrációm és az utolsó aktivitásom dátumát. A tervem tartalmát nem látja.`, true) : ""}
        ${chk("terms", `Elfogadom az ${link(legal.terms, "Általános Szerződési Feltételeket")} és az ${link(legal.privacy, "Adatkezelési tájékoztatót")}.`, true)}
        ${wlBrand ? "" : chk("newsletter", "Kérek hírlevelet (nem kötelező): tervezési tippek, újdonságok és ajánlatok a Sikermakertől és a Polymaindtól. Bármikor leiratkozhatok a Beállításokban vagy a levelek alján.")}
        <button class="btn lg" data-signup-btn>${proPicked ? "Tovább a fizetéshez" : "Fiók létrehozása"}</button></form>`;
    } else if (tab === "elfelejtett") {
      eyebrow = "Elfelejtett jelszó"; title = `Új <em>jelszó.</em>`; lead = "Megadod az e-mail-címed, és küldünk egy linket, amivel új jelszót állíthatsz be.";
      body = `<form class="stack aform" data-auth="reset">${fld("E-mail-cím", `<input type="email" name="email" autocomplete="email" placeholder="nev@vallalkozas.hu" required>`)}<button class="btn lg">Link küldése</button>
        <button type="button" class="alink2" data-tab="belepes">Vissza a belépéshez</button></form>`;
    } else if (tab === "ujjelszo") {
      eyebrow = "Új jelszó"; title = `Még egy <em>lépés.</em>`; lead = "Add meg az új jelszavad.";
      body = `<form class="stack aform" data-auth="newpw">${fld("Új jelszó", `<input type="password" name="password" autocomplete="new-password" placeholder="Legalább 8 karakter" minlength="8" required>`)}<button class="btn lg">Jelszó mentése</button></form>`;
    } else {
      title = `Jó újra <em>látni.</em>`; if (evIntent()) lead = "Belépés után egyből az évtervező kérdései jönnek.";
      body = `<form class="stack aform" data-auth="login">
        ${fld("E-mail-cím", `<input type="email" name="email" autocomplete="email" placeholder="nev@vallalkozas.hu" required>`)}
        ${fld("Jelszó", `<input type="password" name="password" autocomplete="current-password">`, `<button type="button" class="alink2" data-tab="elfelejtett">Elfelejtetted?</button>`)}
        <button class="btn lg">Belépés</button>
        <button type="button" class="alink2" data-auth-act="magic" style="align-self:center">Belépő link e-mailben, jelszó nélkül</button></form>`;
    }
    // jobb felső sarok: váltás belépés és regisztráció között (zárt regisztrációnál a belépés rejtve)
    const swap = tab === "ujjelszo" || tab === "elfelejtett" ? "" : tab === "belepes"
      ? `Még nincs fiókod? <button type="button" class="alink2 strong" data-tab="regisztracio">${open ? "Regisztráció" : "Várólista"}</button>`
      : hideLogin ? "" : `Van már fiókod? <button type="button" class="alink2 strong" data-tab="belepes">Belépés</button>`;
    const demoLine = tab === "ujjelszo" || membersOnly() || (tab === "regisztracio" && !open && wlDone) ? "" : `<p class="ademo">vagy nézz körül a <button type="button" class="alink2 strong" data-auth-act="demo">demóban</button>, regisztráció nélkül</p>`;
    const shopLine = membersOnly() && eb.access.shopUrl && tab !== "ujjelszo" && !NOBUY ? `<div class="sep">még nincs előfizetésed?</div><a class="btn lg ghost" href="${esc(eb.access.shopUrl)}" target="_blank" rel="noopener">Előfizetek</a>` : "";
    const mark = wlBrand ? (eb.logo ? `<img class="alogo-img" src="${esc(eb.logo)}" alt="">` : `<span class="alogo-img">${TH.svg(TH.MARK)}</span>`) : `<img class="alogo-img" src="/img/sm/sm-ink.png" alt="" width="32" height="23">`;
    const year = new Date().getFullYear();
    const legalLinks = [legal.terms ? `<a href="${esc(legal.terms)}" target="_blank" rel="noopener">ÁSZF</a>` : "", legal.privacy ? `<a href="${esc(legal.privacy)}" target="_blank" rel="noopener">Adatkezelés</a>` : ""].join("");
    const isReg = tab === "regisztracio";
    // képes oldalpanel: belépésnél fotó idézettel, regisztrációnál sötét panel a három ígérettel
    const aside = wlBrand ? "" : isReg && open
      ? `<aside class="aaside dark" aria-hidden="true"><img class="abig" src="/img/sm/logo-gold.png" alt="" width="110" height="96"><div class="aquote"><p class="aq">Reggel kinyitod, <em>és tudod, mi a dolgod.</em></p><ol class="numlist ondark"><li><span>01</span>A mai legfontosabb lépéseid</li><li><span>02</span>Naptár, célok és szokások egy képernyőn</li><li><span>03</span>Heti áttekintés, ami tényleg előrevisz</li></ol></div><p class="afine">Az adataidat az EU-ban, titkosítva tároljuk. Nem adjuk el, nem hirdetünk belőlük.</p></aside>`
      : `<aside class="aaside photo${isReg ? " desk" : ""}" aria-hidden="true"><div class="aph-top"><span class="eyebrow">Emlékeztető</span><img src="/img/sm/sm-gold.png" alt="" width="34" height="25"></div><p class="aq">${isReg ? `Ha a kifogásaid fizetnének, <em>már milliomos lennél.</em>` : `A siker gyakran unalmas: <em>ugyanazokat a jó dolgokat csinálod, nap mint nap.</em>`}</p></aside>`;
    $("#boot").innerHTML = `<div class="auth${aside ? "" : " noside"}${isReg && open && !wlBrand ? " rev" : ""}${isReg && !open && wlDone ? " done" : ""}">
      ${aside}
      <div class="amain">
        <div class="atop"><a class="alogo" href="${wlBrand ? "/app" : "/"}">${mark}<span>${esc(wlBrand ? eb.productName : "SIKERMAKER")}</span></a><span class="aswap">${swap}</span></div>
        <div class="abody">
          ${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ""}
          <h1 class="atitle">${title}</h1>
          ${lead ? `<p class="sub">${lead}</p>` : ""}
          ${msg ? `<div class="status" role="status">${esc(msg)}</div>` : ""}
          ${body}
          ${shopLine}${demoLine}
        </div>
        <div class="afoot"><span>© ${year} POLYMAIND Kft.</span><span class="row" style="gap:20px">${legalLinks}</span></div>
      </div>
    </div>`;
    $("#boot").hidden = false; $("#appshell").hidden = true;
    // a vásárlási levélből: ?email= → az e-mail-mező előre kitöltve
    const pre = new URLSearchParams(location.search).get("email");
    if (pre && /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(pre)) document.querySelectorAll('#boot input[name="email"]').forEach((i) => { if (!i.value) i.value = pre; });
    const f = pre ? $('#boot input[name="name"]') || $('#boot input[name="password"]') || $("#boot input") : $("#boot input"); if (f) f.focus();
  }
  function lockScreen(me, user) {
    const eb = TH.effectiveBrand(brandRaw), shop = (eb.access && eb.access.shopUrl) || me.shopUrl || "";
    const lapsed = me.until && Date.parse(me.until) < Date.now();
    let when = ""; try { if (lapsed) when = new Intl.DateTimeFormat("hu-HU", { year: "numeric", month: "long", day: "numeric" }).format(new Date(me.until)); } catch (e) {}
    $("#boot").innerHTML = `<div class="sheet" style="width:min(440px,100%)">
      ${eb.logo ? `<img class="logo-lg" src="${esc(eb.logo)}" alt="">` : `<span class="logo-lg">${TH.svg(TH.MARK)}</span>`}
      <div><h1 style="font-size:30px">${esc(eb.productName)}</h1><p class="sub">${esc(eb.tagline)}</p></div>
      <div class="status" role="status">${lapsed ? `Az előfizetésed lejárt (${esc(when)}).${NOBUY ? "" : " Hosszabbítsd meg, és"} ${NOBUY ? "A" : "ott folytathatod, ahol abbahagytad: a"} terved megvan.` : `${esc(eb.productName)}: ez a tervező előfizetéssel használható.`}</div>
      <p class="sub" style="margin:0">Ha már előfizettél, ugyanazzal az e-mail-címmel lépj be, amit a vásárlásnál megadtál. Most ezzel vagy bent: <b>${esc((user && user.email) || "")}</b>.</p>
      ${shop && !NOBUY ? `<a class="btn" href="${esc(shop)}" target="_blank" rel="noopener">${lapsed ? "Megújítom az előfizetést" : "Előfizetek"}</a>` : ""}
      <button type="button" class="btn ghost" data-auth-act="recheck">Már előfizettem, frissítem</button>
      <button type="button" class="chip" data-auth-act="logout" style="align-self:center">Kijelentkezés, másik e-mail-címmel lépek be</button>
      <p class="credit">A fejlesztést a <a href="https://polymaind.hu" target="_blank" rel="noopener">Polymaind Kft.</a> végezte.</p>
    </div>`;
    $("#boot").hidden = false; $("#appshell").hidden = true;
  }
  const HU_ERR = { "Invalid login credentials": "Hibás e-mail-cím vagy jelszó.", "Email not confirmed": "Még nem erősítetted meg az e-mail-címed. Nézd meg a postafiókodat.", "User already registered": "Ezzel az e-mail-címmel már van fiók. Lépj be, vagy kérj új jelszót." };
  const errText = (e) => HU_ERR[e && e.message] || (e && e.message === "wl_email" ? "Ez nem tűnik érvényes e-mail-címnek." : e && e.message === "wl_fail" ? "Most nem sikerült feliratkozni. Próbáld újra pár perc múlva." : e && /signup|saving new user|not allowed/i.test(e.message) ? "Most még nem lehet regisztrálni: iratkozz fel a Várólista fülön, és szólunk, amint nyitunk." : "") || (e && /rate|seconds/i.test(e.message) ? "Túl sok próbálkozás. Várj egy percet, és próbáld újra." : e && /sending|email/i.test(e.message) ? "Most nem sikerült elküldeni a levelet. Próbáld újra néhány perc múlva, vagy írj nekünk: hello@polymaind.hu." : "Valami nem sikerült. Próbáld újra.");

  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-tab]"); if (t && $("#boot") && !$("#boot").hidden) { authScreen(t.dataset.tab); return; }
    const a = e.target.closest("[data-auth-act]"); if (!a) return;
    if (a.dataset.authAct === "demo" && !membersOnly()) { sessionStorage.setItem(DEMO_CHOSEN, "1"); launch(null); }
    if (a.dataset.authAct === "recheck") { location.reload(); return; }
    if (a.dataset.authAct === "logout") { try { await store.signOut(); } catch (err) {} authScreen("belepes"); return; }
    if (a.dataset.authAct === "magic") {
      const em = $('#boot input[name="email"]').value.trim(); if (!em) { authScreen("belepes", "Előbb írd be az e-mail-címed."); return; }
      try { await store.signIn(em); authScreen("belepes", "Elküldtük a belépő linket. Nyisd meg az e-mailt, és kattints a gombra."); } catch (err) { authScreen("belepes", errText(err)); }
    }
  });
  document.addEventListener("change", (e) => {
    const r = e.target.closest('#boot input[name="plan"]'); if (!r) return;
    const b = $("#boot [data-signup-btn]"); if (b) b.textContent = r.value === "pro" ? "Tovább a fizetéshez" : "Fiók létrehozása";
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-auth]"); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries()), btn = f.querySelector(".btn"); if (btn) btn.disabled = true;
    try {
      if (f.dataset.auth === "waitlist") {
        const r = await ST.api("/api/waitlist" + location.search, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: (v.email || "").trim(), consent: !!v.consent, website: v.website || "", source: "app" }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error === "bad_email" ? "wl_email" : j.error === "rate_limited" ? "rate" : "wl_fail");
        if (!j.already && window.smTrack) window.smTrack("generate_lead", { method: "varolista", source: "app" });
        wlDone = j.download || "/"; authScreen("regisztracio"); return;
      }
      if (f.dataset.auth === "login") {
        if (!v.password) { await store.signIn(v.email.trim()); authScreen("belepes", "Elküldtük a belépő linket. Nyisd meg az e-mailt, és kattints a gombra."); return; }
        await store.signInPassword(v.email.trim(), v.password); await launch(store.userInfo());
      } else if (f.dataset.auth === "signup") {
        const eb = TH.effectiveBrand(brandRaw);
        // a Pro választása ugyanaz, mint a landing Pro gombja: a belépés után a fizetési oldalra visz
        if (v.plan === "pro") ls.set(PRO_INTENT, String(Date.now())); else if (v.plan === "ingyenes") ls.del(PRO_INTENT);
        // signup_brand: melyik márkánál regisztrált — ha a megerősítő link mégis az alap oldalra vinné, innen tudjuk visszaterelni
        const extra = eb.plan === "whitelabel" ? Object.assign({ signup_brand: eb.slug }, v.brandok ? { brand_consent: { [eb.slug]: { ok: true, at: new Date().toISOString() } } } : {}) : null;
        // hírlevél: csak ha bejelölte (önkéntes, külön hozzájárulás; white label márkánál nem kérdezzük)
        const nl = eb.plan !== "whitelabel" && v.newsletter ? { newsletter: { ok: true, at: new Date().toISOString() } } : null;
        const r = await store.signUp(v.email.trim(), v.password, v.name.trim(), extra || nl || evIntent() ? Object.assign({}, extra, nl, evIntent() ? { start: "evterv" } : {}) : null);
        if (window.smTrack) window.smTrack("sign_up", { method: "email", brand: eb.slug });
        if (r.needsConfirm) authScreen("belepes", ls.get(PRO_INTENT) ? "Majdnem kész: küldtünk egy megerősítő e-mailt. A linkre kattintva beléptetünk, és egyből a Pro előfizetés fizetési oldalára viszünk." : "Majdnem kész: küldtünk egy megerősítő e-mailt. A linkre kattintva be is léptetünk."); else await launch(store.userInfo());
      } else if (f.dataset.auth === "reset") {
        await store.resetPassword(v.email.trim()); authScreen("belepes", "Ha van fiók ezzel a címmel, elküldtük a linket az új jelszóhoz.");
      } else if (f.dataset.auth === "newpw") {
        await store.updatePassword(v.password); history.replaceState(null, "", location.pathname); await launch(store.userInfo());
      }
    } catch (err) { if (btn) btn.disabled = false; authScreen(f.dataset.auth === "signup" || f.dataset.auth === "waitlist" ? "regisztracio" : f.dataset.auth === "newpw" ? "ujjelszo" : f.dataset.auth === "reset" ? "elfelejtett" : "belepes", errText(err)); }
  });

  /* ---------- márka-jogosultság és PolyOS-állapot (csak belépve) ---------- */
  async function api(path, opts) {
    const tok = store.token();
    const r = await ST.api(path, Object.assign({}, opts, { headers: Object.assign({ "Content-Type": "application/json" }, tok ? { Authorization: "Bearer " + tok } : {}) }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || String(r.status)); e.status = r.status; throw e; }
    return j;
  }

  /* ---------- indítás ---------- */
  async function launch(user) {
    $("#boot").innerHTML = '<div class="spinner" role="status" aria-label="Betöltés"></div>'; $("#boot").hidden = false;
    const demo = !user;
    // white label márkánál regisztrált, de az alap (Sikermaker) felületre érkezett → vissza a saját márkájába
    const sb0 = user && user.signupBrand;
    if (sb0 && /^[a-z0-9-]{1,40}$/.test(sb0) && sb0 !== "alap" && (brandRaw.slug || "alap") === "alap" && !new URLSearchParams(location.search).has("brand")) { location.replace((NATIVE ? "/" : "/app") + "?brand=" + encodeURIComponent(sb0)); return; }
    // bemutató módban a csomag kézzel váltható (csak a kinézet; a szerver semmit nem enged ezzel)
    if (demo && ls.get(DEMO_PLAN_KEY) === "whitelabel" && brandRaw.plan !== "whitelabel") {
      let saved = null; try { saved = JSON.parse(ls.get(DEMO_BRAND_KEY) || "null"); } catch (e) {}
      brandRaw = Object.assign({}, DEMO_WL, saved || {}, { plan: "whitelabel" });
    }
    const loaded = await store.load();
    const st = loaded.state;
    const prefs = (st && st.prefs && st.prefs.bg) || {};
    if (NOBUY) brandRaw = Object.assign({}, brandRaw, { upsell: false });
    TH.apply(brandRaw, prefs); paintChrome(brandRaw);

    let brandAdmin = false, brandSupport = false, px = Object.assign({ enabled: false }, config.polyos || {});
    let superadmin = false;
    // csomag: belépve a szerver mondja meg (/api/me); bemutató módban a csomagváltó (alapból Pro, hogy minden látszódjon)
    let userPlan = demo ? (["ingyenes", "pro", "whitelabel"].includes(ls.get(DEMO_PLAN_KEY)) ? ls.get(DEMO_PLAN_KEY) : "pro") : "ingyenes";
    if (userPlan === "whitelabel") userPlan = "pro";
    let planSource = "", meRes = null;
    if (!demo) { try { meRes = await api("/api/me" + location.search); userPlan = meRes.plan === "pro" ? "pro" : "ingyenes"; planSource = meRes.source || ""; } catch (e) {} }
    // „csak előfizetők” márka: aki nem aktív előfizető (és nem a márka gazdája), az nem jut be az appba
    if (meRes && meRes.locked) { lockScreen(meRes, user); return; }
    const payResult = new URLSearchParams(location.search).get("fizetes");
    if (payResult) { const q = new URLSearchParams(location.search); q.delete("fizetes"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); }
    if (!demo) {
      try { const br = await api("/api/brand" + location.search); brandAdmin = !!br.admin; brandSupport = !!br.support; } catch (e) {}
      try { superadmin = !!(await api("/api/admin", { method: "POST", body: JSON.stringify({ action: "whoami" }) })).superadmin; } catch (e) {}
    }
    // belépve a valódi állapot; bemutató módban csak a fejlesztői mock (élesben a szerver sosem kapcsolja be)
    if (px.enabled && (!demo || px.mock)) { try { Object.assign(px, (await api("/api/polyos", { method: "POST", body: JSON.stringify({ action: "status" }) })).polyos || {}); } catch (e) {} }
    const pr = new URLSearchParams(location.search).get("polyos");
    if (pr) history.replaceState(null, "", location.pathname + location.hash);
    PX.init(px, store.token);

    const ctx = {
      mode: demo ? "demo" : "cloud", cloud: store.cloudAvailable(), user, state: st,
      brand: TH.effectiveBrand(brandRaw), brandRaw, brandAdmin, brandSupport, paintChrome, install, superadmin,
      // superadmin hívás: a jogosultságot a szerver MINDEN kérésnél újra ellenőrzi, ez csak a felület kapuja
      emailReady: !!(config.email && config.email.enabled),
      brandConsent: () => store.brandConsent(TH.effectiveBrand(brandRaw).slug),
      setBrandConsent: (ok) => store.setBrandConsent(TH.effectiveBrand(brandRaw).slug, ok),
      newsletter: () => store.newsletter(),
      // a változást rögtön jelezzük a szervernek is (/api/me → PolyOS CRM); ha az nem sikerül, a napi szinkron pótolja
      setNewsletter: async (ok) => { await store.setNewsletter(ok); api("/api/me" + (location.search ? location.search + "&" : "?") + "nl=1").catch(() => {}); },
      brandMembers: async () => api("/api/brand" + location.search, { method: "POST", body: JSON.stringify({ action: "members" }) }),
      brandCall: async (body) => api("/api/brand" + location.search, { method: "POST", body: JSON.stringify(body) }),
      email: async (payload) => api("/api/email" + location.search, { method: "POST", body: JSON.stringify(payload) }),
      billing: async (action) => api("/api/billing" + location.search, { method: "POST", body: JSON.stringify({ action }) }),
      billingReady: !!(config.billing && config.billing.enabled),
      evterv: async (payload) => api("/api/evterv" + location.search, { method: "POST", body: JSON.stringify(payload) }),
      evtervStart: evtervStart(user), evtervCarry: demo ? null : evCarry(),
      calendar: async (action, payload) => api("/api/calendar", { method: "POST", body: JSON.stringify(Object.assign({ action }, payload || {})) }),
      admin: async (action, payload) => api("/api/admin", { method: "POST", body: JSON.stringify(Object.assign({ action }, payload || {})) }),
      // zárt regisztrációnál a bemutató gombjai a landing várólistájára visznek (nem a belépőképernyőre)
      // ev: a demó évtervezőjéből jön (a válaszaival), ezért regisztráció vagy belépés után is oda érkezik vissza
      showAuth: (tab, ev) => { if (ev) { ls.set(EV_INTENT, String(Date.now())); ls.set(EV_CARRY, JSON.stringify({ at: Date.now(), data: ev })); } cleanUrl(NATIVE ? "" : ev ? "/evterv" : "/app", ""); if (!signupOpenNow() && !loginAllowed()) { if (NATIVE) { authScreen("regisztracio"); return; } location.href = "/#varolista"; return; } sessionStorage.removeItem(DEMO_CHOSEN); authScreen(tab === "belepes" ? "belepes" : "regisztracio"); },
      logout: async () => { await store.signOut(); sessionStorage.removeItem(DEMO_CHOSEN); location.hash = ""; location.reload(); },
      // bemutató módban a csomag kézzel váltható: ingyenes / pro / white label (csak a kinézet és a zárolások; a szerver semmit nem enged ezzel)
      setDemoPlan: (p) => { ls.set(DEMO_PLAN_KEY, ["ingyenes", "pro", "whitelabel"].includes(p) ? p : "pro"); location.reload(); },
      plan: userPlan, planSource, payResult, signupOpen: !!(config.signup && config.signup.open),
      saveBrand: async (draft) => {
        if (demo) { ls.set(DEMO_BRAND_KEY, JSON.stringify(draft)); return; }
        try { await api("/api/brand" + location.search, { method: "PUT", body: JSON.stringify({ brand: draft }) }); }
        catch (e) { throw new Error(e.status === 403 ? "forbidden" : "save_failed"); }
      },
      native: NATIVE, nobuy: NOBUY,
      // saját fiók végleges törlése (App Store 5.1.1(v)): a szerver a beírt e-mail-címmel ellenőrzi
      deleteAccount: async (confirm) => {
        await api("/api/me", { method: "DELETE", body: JSON.stringify({ confirm }) });
        try { Object.keys(localStorage).filter((k) => /^sikertervezo:/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
        await store.signOut().catch(() => {}); sessionStorage.removeItem(DEMO_CHOSEN); location.hash = ""; location.reload();
      },
      polyosConnect: () => PX.connect().catch(() => alert("Nem sikerült elindítani az összekapcsolást. Próbáld újra később.")),
      polyosDisconnect: async () => { await PX.disconnect(); PX.init({ linked: false, modules: [] }); },
    };
    // landingi „Pro-ra váltok” gomb (/app?pro): belépés vagy regisztráció után egyenesen a Stripe-fizetésre
    const proIntent = +(ls.get(PRO_INTENT) || 0);
    if (proIntent && !demo) {
      ls.del(PRO_INTENT);
      if (userPlan !== "pro" && ctx.billingReady && !NOBUY && Date.now() - proIntent < 6 * 3600e3) {
        try { const r = await ctx.billing("checkout"); if (r && r.url) { location.href = r.url; return; } } catch (e) { /* nem sikerült: marad az app, a Pro gomb ott is működik */ }
      }
    }
    if (!demo) ls.set(KNOWN, "1");
    cleanUrl(location.pathname === "/evterv" ? "/app" : "");
    $("#boot").hidden = true; $("#appshell").hidden = false;
    // kilépés a bemutatóból / kijelentkezés: mindig látható helyen (az app kattintás-kezelője fogja meg a data-act-et)
    setFoot(demo
      ? `<div class="stack" style="gap:8px">Bemutató mód: amit beírsz, csak ${NATIVE ? (ST.native.mac ? "ezen a gépen" : "ezen a telefonon") : "ebben a böngészőben"} marad meg.${store.cloudAvailable() ? `<button class="btn small footbtn" data-act="signup">${config.signup && config.signup.open ? "Regisztrálok" : "Feliratkozom a várólistára"}</button>` : ""}</div>`
      : (() => { const nm = (user && (user.name || (user.email || "").split("@")[0])) || ""; return `<div class="stack" style="gap:14px"><div class="ufoot"><span class="uav" aria-hidden="true">${esc((nm.trim()[0] || "S").toUpperCase())}</span><span class="uname"><b>${esc(nm)}</b><small>${userPlan === "pro" ? "Pro" : "Ingyenes"}</small></span></div><span class="footmail">${esc((user && user.email) || "")}</span><div class="row between" style="gap:8px"><span class="syncdot" id="sync">Mentve</span><button class="btn small footbtn ghostside" data-act="logout">Kijelentkezés</button></div></div>`; })());
    app = ST.start(ctx);
  }

  store.onStatus((s, extra) => {
    const el = $("#sync"); if (el) el.textContent = { dirty: "Mentés…", saving: "Mentés…", saved: "Mentve", error: "Nincs kapcsolat, újrapróbálom", conflict: "Frissítve egy másik eszközről" }[s] || "";
    if (s === "conflict" && app && extra) app.replace(extra);
  });

  // a landing Pro gombja ?pro paraméterrel hoz ide: megjegyezzük (a regisztráció megerősítése új betöltés), és a címből eltüntetjük
  const PRO_INTENT = "sikertervezo:pro-intent";
  (function () {
    const q = new URLSearchParams(location.search);
    if (!q.has("pro")) return;
    ls.set(PRO_INTENT, String(Date.now()));
    try { sessionStorage.removeItem(DEMO_CHOSEN); } catch (e) {}
    q.delete("pro");
    history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  })();

  // az évtervező közvetlen linkje (/evterv → /app?regisztracio&evterv): regisztráció vagy belépés után egyenesen a kérdésekhez visz.
  // A szándék a fiókba is bekerül (start: "evterv"), mert a megerősítő levél sokszor másik böngészőben nyílik meg.
  const EV_INTENT = "sikertervezo:evterv-intent";
  // ebben a böngészőben már volt belépve: az évtervező linkje neki a belépést mutatja, nem a regisztrációt
  const KNOWN = "sikertervezo:volt-fiok";
  // a demóban megválaszolt évtervező-kérdések átmennek az új fiókba (csak ebben a böngészőben, két napig)
  const EV_CARRY = "sikertervezo:evterv-atvitel";
  function evCarry() {
    let c = null; try { c = JSON.parse(ls.get(EV_CARRY) || "null"); } catch (e) {}
    ls.del(EV_CARRY);
    return c && Date.now() - c.at < 48 * 3600e3 ? c.data : null;
  }
  function evIntent() { return Date.now() - +(ls.get(EV_INTENT) || 0) < 48 * 3600e3; }
  function evtervStart(user) { const on = evIntent() ? "link" : user && user.start === "evterv" ? "fiok" : ""; ls.del(EV_INTENT); return on; }
  (function () {
    const q = new URLSearchParams(location.search);
    if (!q.has("evterv") && location.pathname !== "/evterv") return;
    ls.set(EV_INTENT, String(Date.now()));
    try { sessionStorage.removeItem(DEMO_CHOSEN); } catch (e) {}
    cleanUrl(NATIVE ? location.pathname : "/evterv");
  })();
  // a belépő- és regisztrációs paraméter csak a képernyőt választja ki: utána ne maradjon a címsorban (másolnák, megosztanák)
  function cleanUrl(path, hash) {
    const q = new URLSearchParams(location.search);
    ["regisztracio", "belepes", "evterv"].forEach((k) => q.delete(k));
    try { history.replaceState(null, "", (path || location.pathname) + (q.toString() ? "?" + q : "") + (hash == null ? location.hash : hash)); } catch (e) {}
  }

  (async function main() {
    config = await getConfig();
    brandRaw = config.brand || { slug: "alap", plan: "alap" };
    TH.apply(brandRaw, {}); paintChrome(brandRaw);
    let init = { cloud: false, user: null };
    try { init = await store.init(config); } catch (e) { /* felhő nélkül: bemutató mód */ }
    if (init.cloud && store.isRecovery()) { authScreen("ujjelszo"); return; }
    const qs = new URLSearchParams(location.search), toReg = qs.has("regisztracio") || (evIntent() && !ls.get(KNOWN));
    if (init.user) return launch(store.userInfo());
    if (qs.has("bemutato")) { sessionStorage.setItem(DEMO_CHOSEN, "1"); history.replaceState(null, "", location.pathname + location.hash); }
    if (membersOnly() && init.cloud) { authScreen(qs.get("regisztracio") != null ? "regisztracio" : "belepes"); return; }
    if (!init.cloud || sessionStorage.getItem(DEMO_CHOSEN)) return launch(null);
    if (init.linkError) { authScreen("belepes", "Ez a link már lejárt, vagy már felhasználták. Kérj egy újat: írd be az e-mail-címed, és nyomd meg a „Belépő link e-mailben” gombot."); return; }
    authScreen(toReg ? "regisztracio" : "belepes");
  })();
})();
