/* Sikermaker — tárolás és belépés.
 *
 * Két mód:
 *   cloud — Supabase Auth (e-mailes belépő link) + a terv a `sikertervezo_state` táblában, RLS mögött
 *           (mindenki CSAK a saját sorát látja). Minden eszközén ugyanazt látja a felhasználó.
 *   demo  — belépés nélkül, mintaadatokkal; csak ebben a böngészőben marad meg.
 *
 * A Supabase anon kulcs nyilvános kulcs (a böngészőnek szánták); a védelem az RLS. Titkos kulcs
 * (service role, PolyOS-token) SOSEM kerül ide — az csak a szerver-oldali /api függvényekben él.
 */
(function () {
  "use strict";
  const ST = (window.ST = window.ST || {});
  const SB_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";

  let sb = null, session = null, brandSlug = "alap", mode = "demo", recovery = false;
  let version = 0, timer = null, pending = null, listeners = [];
  const emit = (s, extra) => listeners.forEach((f) => { try { f(s, extra); } catch (e) {} });

  const localKey = () => `sikertervezo:${brandSlug}:${mode === "cloud" && session ? session.user.id : "demo"}`;
  function readLocal() { try { const r = localStorage.getItem(localKey()); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function writeLocal(s) { try { localStorage.setItem(localKey(), JSON.stringify(s)); return true; } catch (e) { return false; } }

  function loadScript(src) {
    return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  }

  async function init(config) {
    brandSlug = (config && config.brand && config.brand.slug) || "alap";
    const c = config && config.supabase;
    if (!c || !c.url || !c.anonKey) { mode = "demo"; return { cloud: false, user: null }; }
    if (!window.supabase) await loadScript(ST.native && ST.native.on ? "/vendor/supabase.min.js" : SB_CDN); // appban a csomagolt példány (mobile/scripts/build-www.mjs)
    sb = window.supabase.createClient(c.url, c.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } });
    // levélből érkező link (?token_hash=…&type=…): itt hitelesítjük, így bármelyik böngészőben működik
    let linkError = null;
    const sp = new URLSearchParams(location.search), th = sp.get("token_hash"), ty = sp.get("type");
    if (th && /^(signup|magiclink|recovery|invite|email_change|email)$/.test(ty || "")) {
      sp.delete("token_hash"); sp.delete("type");
      history.replaceState(null, "", location.pathname + (sp.toString() ? "?" + sp.toString() : "") + location.hash);
      const r = await sb.auth.verifyOtp({ token_hash: th, type: ty === "magiclink" || ty === "signup" ? "email" : ty });
      if (r.error) linkError = r.error; else if (ty === "recovery" || ty === "invite") recovery = true; // meghívottnál: jelszó beállítása
    }
    const { data } = await sb.auth.getSession();
    session = data.session || null;
    sb.auth.onAuthStateChange((ev, s) => { session = s; if (ev === "PASSWORD_RECOVERY") recovery = true; });
    mode = session ? "cloud" : "demo";
    return { cloud: true, user: session ? session.user : null, linkError };
  }

  // a ?brand= megmarad, hogy a levélből visszatérve is a márka (és a márkás levél) jöjjön
  const back = () => { const b = new URLSearchParams(location.search).get("brand"); const base = ST.native && ST.native.on ? ST.native.authReturn() : location.origin + (location.pathname === "/evterv" ? "/app" : location.pathname); return base + (b && /^[a-z0-9-]{1,40}$/.test(b) ? "?brand=" + b : ""); };
  const need = () => { if (!sb) throw new Error("not_configured"); };
  // belépő link e-mailben (jelszó nélkül; új e-mail-címnél ez egyben regisztráció is)
  async function signIn(email) {
    need();
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back() } });
    if (error) throw error;
  }
  async function signInPassword(email, password) {
    need();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    session = data.session; mode = "cloud";
    return data.user;
  }
  // regisztráció: a név és az ÁSZF-elfogadás időpontja a user_metadata-ba kerül
  async function signUp(email, password, name, extra) {
    need();
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: back(), data: Object.assign({ full_name: name, terms_accepted_at: new Date().toISOString() }, extra || {}) } });
    if (error) throw error;
    if (data.session) { session = data.session; mode = "cloud"; }
    return { needsConfirm: !data.session };
  }
  async function resetPassword(email) {
    need();
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: back() + "#uj-jelszo" });
    if (error) throw error;
  }
  // hozzájárulás a márka gazdájának (white label): a user_metadata.brand_consent[slug] = { ok, at }
  async function setBrandConsent(slug, ok) {
    need();
    const cur = (session && session.user && session.user.user_metadata && session.user.user_metadata.brand_consent) || {};
    const { data, error } = await sb.auth.updateUser({ data: { brand_consent: Object.assign({}, cur, { [slug]: { ok: !!ok, at: new Date().toISOString() } }) } });
    if (error) throw error;
    if (data && data.user && session) session.user = data.user;
  }
  // hírlevél-feliratkozás (Sikermaker / Polymaind): user_metadata.newsletter = { ok, at }; külön, önkéntes hozzájárulás
  async function setNewsletter(ok) {
    need();
    const { data, error } = await sb.auth.updateUser({ data: { newsletter: { ok: !!ok, at: new Date().toISOString() } } });
    if (error) throw error;
    if (data && data.user && session) session.user = data.user;
  }
  const newsletter = () => { const n = session && session.user && session.user.user_metadata && session.user.user_metadata.newsletter; return n && n.ok ? n : null; };
  const brandConsent = (slug) => { const c = session && session.user && session.user.user_metadata && session.user.user_metadata.brand_consent; return c && c[slug] ? c[slug] : null; };
  async function updatePassword(password) {
    need();
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
  }
  async function signOut() { if (sb) await sb.auth.signOut(); session = null; mode = "demo"; }
  const token = () => (session && session.access_token) || null;
  const user = () => (session ? session.user : null);

  async function load() {
    if (mode !== "cloud") return { state: readLocal(), source: "local" };
    const { data, error } = await sb.from("sikertervezo_state").select("data,version").eq("brand_slug", brandSlug).maybeSingle();
    if (error) { emit("error", error.message); return { state: readLocal(), source: "local-fallback" }; }
    if (!data) return { state: readLocal(), source: "new" }; // első belépés: üres terv (a demó mintaadatait NEM visszük át)
    version = data.version || 0;
    writeLocal(data.data);
    return { state: data.data, source: "cloud" };
  }

  // A tervező minden módosításnál hívja. Helyben azonnal ment, a felhőbe kis késleltetéssel (összevonva).
  function save(state) {
    const ok = writeLocal(state);
    if (mode !== "cloud") return ok;
    pending = state;
    clearTimeout(timer);
    emit("dirty");
    timer = setTimeout(flush, 900);
    return ok;
  }
  async function flush() {
    if (!pending || mode !== "cloud") return;
    const data = pending; pending = null;
    emit("saving");
    const { data: res, error } = await sb.rpc("sikertervezo_save", { p_brand: brandSlug, p_data: data, p_version: version });
    if (error) { emit("error", error.message); pending = pending || data; timer = setTimeout(flush, 5000); return; }
    const row = Array.isArray(res) ? res[0] : res;
    if (row && row.conflict) {
      // Egy másik eszköz közben mentett. Nem írjuk felül csendben: a frissebbet töltjük be.
      version = row.version;
      const fresh = await load();
      emit("conflict", fresh.state);
      return;
    }
    version = row ? row.version : version + 1;
    emit("saved");
  }
  window.addEventListener("beforeunload", () => { if (pending) flush(); });

  function onStatus(fn) { listeners.push(fn); }

  const userInfo = () => (session ? { id: session.user.id, email: session.user.email, name: (session.user.user_metadata || {}).full_name || "", signupBrand: (session.user.user_metadata || {}).signup_brand || "", start: (session.user.user_metadata || {}).start || "" } : null);
  ST.store = { init, signIn, signInPassword, signUp, setBrandConsent, brandConsent, setNewsletter, newsletter, resetPassword, updatePassword, isRecovery: () => recovery || /uj-jelszo/.test(location.hash), userInfo, signOut, token, user, load, save, flush, onStatus, mode: () => mode, cloudAvailable: () => !!sb, readLocal };
})();
