// Sikermaker landing: mobil menü, regisztráció nyitva/várólista, várólista-űrlap + köszönjük-állapot,
// funkció-választó, görgetésre beúszás, „élő" mai-nap kártya. Könyvtár nélkül (CSP: csak saját script).
// Csökkentett mozgás beállításnál minden animáció kimarad.
(function () {
  var d = document, root = d.documentElement;
  root.classList.remove("nojs"); root.classList.add("js");
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || d).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || d).querySelectorAll(s)); };
  var CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // évszám + mobil menü
  var y = $("#yr"); if (y) y.textContent = new Date().getFullYear();
  var b = $("#burger"), l = $("#links");
  function closeMenu() { if (!l || !b) return; l.classList.remove("open"); b.setAttribute("aria-expanded", "false"); }
  if (b && l) {
    b.addEventListener("click", function () { var o = l.classList.toggle("open"); b.setAttribute("aria-expanded", o); });
    l.addEventListener("click", function (e) { if (e.target.closest("a")) closeMenu(); });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && l.classList.contains("open")) { closeMenu(); b.focus(); } });
  }
  // fejléc vonal görgetéskor
  var top = $("#top"), onScroll = function () { if (top) top.classList.toggle("scrolled", scrollY > 8); };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // a mai dátum a minta-kártyán
  var td = $("#today-date");
  if (td) try { var now = new Date(); td.textContent = new Intl.DateTimeFormat("hu-HU", { weekday: "long" }).format(now) + " · " + new Intl.DateTimeFormat("hu-HU", { month: "short", day: "numeric" }).format(now); } catch (e) {}

  /* ---- regisztráció nyitva? (különben várólista) — a szerver mondja meg; hiba esetén marad a várólista ---- */
  var launchTxt = "";
  function remember(v) { try { localStorage.setItem("sikermaker:signup", v); } catch (e) {} }
  function openUp() {
    root.classList.add("signup-open");
    $$("[data-open-href]").forEach(function (a) { a.setAttribute("href", a.getAttribute("data-open-href")); if (a.hasAttribute("data-open-text")) a.textContent = a.getAttribute("data-open-text"); });
    root.classList.add("links-ready"); root.classList.remove("cfg-pending"); remember("open");
  }
  // a gombok szövege már az első kirajzolásnál a helyes legyen, ha a mentett állapot „nyitva”
  if (root.classList.contains("signup-open")) openUp();
  function loadConfig() {
    return fetch("/api/config", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* ---- visszaszámláló a nyitásig (az időpontot az Adminban lehet állítani) ---- */
  function countdown(at) {
    var t = Date.parse(at); if (!t) return;
    try { launchTxt = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", month: "long", day: "numeric", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(t)); } catch (e) { launchTxt = ""; }
    $$("[data-cd-fallback]").forEach(function (el) { el.hidden = true; el.style.display = "none"; });
    $$("[data-countdown]").forEach(function (el) { el.hidden = false; });
    $$("[data-cd-when]").forEach(function (el) { el.textContent = launchTxt ? "· " + launchTxt : ""; });
    var last = {};
    function draw() {
      var left = Math.max(0, t - Date.now()), s = Math.floor(left / 1000);
      var v = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
      $$("[data-cd]").forEach(function (el) {
        var k = el.getAttribute("data-cd"), txt = k === "d" ? String(v.d) : String(v[k]).padStart(2, "0");
        if (el.textContent !== txt) { el.textContent = txt; if (last[k] !== undefined && !calm) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); } }
      });
      last = v;
      if (left <= 0) { clearInterval(iv); setTimeout(function () { loadConfig().then(function (c) { if (c && c.signup && c.signup.open) openUp(); }); }, 2500); }
    }
    var iv = setInterval(draw, 1000); draw();
  }
  loadConfig().then(function (c) {
    if (!c || !c.signup) { root.classList.remove("cfg-pending"); return; }
    if (c.signup.open) return openUp();
    // zárva (várólista): ha a mentett állapot „nyitva” volt, visszaváltunk
    if (root.classList.contains("signup-open")) { remember("closed"); location.reload(); return; }
    root.classList.remove("cfg-pending"); remember("closed");
    if (c.signup.launchAt) countdown(c.signup.launchAt);
  });

  /* ---- várólista-űrlapok ---- */
  function escH(t) { return String(t).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]; }); }
  var ERR = { bad_email: "Ez nem tűnik érvényes e-mail-címnek.", rate_limited: "Túl sok próbálkozás. Próbáld újra egy óra múlva." };

  // köszönjük-állapot: a nagy várólista-blokk (varolista-koszonjuk terv) és a hero kompakt változata
  function thanks(already, download) {
    var when = launchTxt ? "Nyitás: " + escH(launchTxt) + ". " : "Hamarosan nyitunk. ";
    var dl = download ? '<a class="btn gold lg" data-dl href="' + escH(download) + '">Letöltöm a Káoszmanagert</a>' : "";
    var head = already ? "Köszönjük. <em>Már a listán vagy.</em>" : "Köszönjük. <em>A Káoszmanager úton van.</em>";
    var txt = already
      ? when + "Elsőként szólunk, addig itt az ajándékod."
      : when + "Elsőként szólunk, addig itt az ajándékod. E-mailben is elküldtük; ha nem látod, nézd meg a Promóciók mappát is.";
    // nagy blokk
    var body = $("#wl-body");
    if (body && !body.getAttribute("data-done")) {
      body.setAttribute("data-done", "1");
      body.innerHTML =
        '<div class="wlok">' +
        '<span class="label">Feliratkoztál a várólistára</span>' +
        '<h2 tabindex="-1">' + head + "</h2>" +
        "<p>" + txt + "</p>" +
        '<ol class="wl-list"><li><span>01</span>Nyomtasd ki, és tedd az íróasztalodra</li><li><span>02</span>Szólunk, amint megnyílik az app</li><li><span>03</span>Addig a bemutatóban körülnézhetsz</li></ol>' +
        '<div class="ctas">' + dl + '<a class="btn ' + (dl ? "ghost-dark" : "gold") + ' lg" href="/app?bemutato">Bemutató megnyitása</a></div>' +
        "</div>";
      var img = $("#wl-img");
      if (img) { img.src = "/img/sm/desk.webp"; img.alt = "Bőrkötéses határidőnapló és kávé egy diófa íróasztalon"; img.width = 1400; img.height = 933; if (img.parentNode) img.parentNode.classList.add("thanks"); }
    }
    // hero kompakt
    var hf = $(".wlform[data-src=hero]");
    if (hf) {
      var box = d.createElement("div"); box.className = "wlok compact";
      box.innerHTML = '<h3 tabindex="-1">' + head + "</h3><p>" + txt + "</p>" +
        '<div class="ctas">' + (download ? '<a class="btn lg" data-dl href="' + escH(download) + '">Letöltöm a Káoszmanagert</a>' : '<a class="btn lg" href="/app?bemutato">Bemutató megnyitása</a>') + "</div>";
      hf.parentNode.replaceChild(box, hf);
    }
  }

  $$(".wlform").forEach(function (f) {
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = $(".wlmsg", f), btn = $("button", f), em = f.elements.email.value.trim();
      msg.className = "wlmsg"; msg.textContent = "";
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(em)) { msg.className = "wlmsg err"; msg.textContent = ERR.bad_email; f.elements.email.focus(); return; }
      if (!f.elements.consent.checked) { msg.className = "wlmsg err"; msg.textContent = "Pipáld be a hozzájárulást, és már küldjük is."; f.elements.consent.focus(); return; }
      var orig = btn.innerHTML; btn.disabled = true; btn.textContent = "Küldés…";
      var src = f.getAttribute("data-src") || "";
      fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, consent: true, website: f.elements.website.value, source: "landing-" + src }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok || !x.j.ok) throw new Error((x.j && x.j.error) || "fail");
          if (!x.j.already && window.smTrack) window.smTrack("generate_lead", { method: "varolista", source: src });
          thanks(!!x.j.already, x.j.download || "");
          var h = src === "hero" ? $(".wlok.compact h3") : $("#wl-body h2");
          if (h) h.focus({ preventScroll: src === "hero" });
        })
        .catch(function (err) {
          btn.disabled = false; btn.innerHTML = orig; msg.className = "wlmsg err";
          msg.textContent = ERR[err.message] || "Most nem sikerült. Próbáld újra pár perc múlva, vagy írj nekünk: hello@polymaind.hu.";
        });
    });
  });

  /* ---- funkció-választó (lista + sötét részletező panel) ---- */
  var fbtns = $$(".feat-btn");
  fbtns.forEach(function (bt) {
    bt.addEventListener("click", function () {
      fbtns.forEach(function (o) {
        var on = o === bt, p = d.getElementById(o.getAttribute("aria-controls"));
        o.setAttribute("aria-pressed", on ? "true" : "false");
        if (p) p.hidden = !on;
      });
      // mobilon a panel a lista alatt van: hozzuk látótérbe
      var p = d.getElementById(bt.getAttribute("aria-controls"));
      if (p && innerWidth < 940) { var r = p.getBoundingClientRect(); if (r.top > innerHeight - 120) p.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" }); }
    });
  });

  if (calm) { root.classList.add("calm"); return; }
  root.classList.add("motion");

  /* ---- görgetésre beúszás (lépcsőzetesen a testvérek között) ---- */
  var groups = [".hero-meta", ".hero .h1", ".hero-foot > *", ".scene-box", ".strike p", ".quote", ".feat-head", ".feat-list li", ".demo-grid > *", ".steps li", ".price-intro > *", ".pcard", ".wl-box", ".faq-intro > *", ".faq details"];
  var items = [];
  groups.forEach(function (sel) { $$(sel).forEach(function (el, i) { if (el.classList.contains("rv")) return; el.classList.add("rv"); el.style.setProperty("--d", (Math.min(i, 8) * 70) + "ms"); items.push(el); }); });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in-view"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else items.forEach(function (el) { el.classList.add("in-view"); });

  /* ---- mai-nap kártya: magától „halad" (körbe-körbe, csak amíg látszik) ---- */
  var mock = $("#mock"), tasks = $$("[data-task]"), gN = $("#goal-n"), gBar = $("#goal-bar");
  function goal(v) { if (gN) gN.textContent = v + "%"; if (gBar) gBar.style.width = v + "%"; }
  var seq = [
    function () { if (tasks[1]) tasks[1].classList.add("done"); goal(84); },
    function () { if (tasks[2]) tasks[2].classList.add("done"); goal(100); },
    function () { tasks.slice(1).forEach(function (t) { t.classList.remove("done"); }); goal(68); },
  ];
  var waits = [2200, 3200, 2600], k = 0, timer = 0, running = false;
  function tick() { seq[k](); timer = setTimeout(tick, waits[k]); k = (k + 1) % seq.length; }
  function run(on) { if (on === running) return; running = on; clearTimeout(timer); if (on) timer = setTimeout(tick, 1600); }
  goal(68);
  if (mock && tasks.length === 3 && "IntersectionObserver" in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.3 }).observe(mock);
  d.addEventListener("visibilitychange", function () { if (d.hidden) run(false); });
})();
