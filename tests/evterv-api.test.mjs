// /api/evterv: keretek, visszatérítés, zárva kulcs nélkül (a Claude-hívás és az adatbázis utánzott)
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const L = require("../api/_lib.js"), P = require("../api/_plan.js"), H = require("../api/evterv.js"), E = require("../public/js/evterv.js");

const today = new Date().toISOString().slice(0, 10), year = +today.slice(0, 4);
const a = { q1: "Tanfolyam", q4: "Elindul a középhaladó tanfolyam", q4b: "2 csoport", hpw: "6", offers: [] };
let rows, plan, calls, fail;
L.getUser = async () => ({ id: "u1", confirmed: true });
L.serviceReady = () => true;
P.userPlan = async () => ({ plan });
L.sb = async (path, opts) => {
  if (opts && opts.method === "POST") { const r = JSON.parse(opts.body); rows.push(r); return null; }
  const q = new URLSearchParams(path.split("?")[1]);
  if (q.get("actor_id")) return rows.filter((r) => "eq." + r.actor_id === q.get("actor_id"));
  return rows.filter((r) => r.action === "evterv.start").slice(+q.get("offset"), +q.get("offset") + 1);
};
H.askClaude = async (x, y, t) => { calls++; if (fail) throw Object.assign(new Error("x"), { code: "failed" }); return { plan: E.draft(x, y, t), usage: {} }; };
const reset = (p) => { rows = []; plan = p || "ingyenes"; calls = 0; fail = false; process.env.ANTHROPIC_API_KEY = "teszt"; delete process.env.EVTERV_MONTHLY_MAX; };
async function post(b) {
  const res = { statusCode: 0, out: "", setHeader() {}, write(s) { this.out += s; }, end(s) { this.out += s || ""; } };
  await H({ method: "POST", url: "/api/evterv", headers: {}, body: b }, res);
  return { status: res.statusCode, ...JSON.parse(res.out) };
}
const ask = (rid, o) => post({ action: "plan", a, year, today, rid, ...o });

test("kulcs nélkül zárva, és nem hív semmit", async () => {
  reset(); delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await post({ action: "status" })).ready, false); assert.equal((await ask("rid-00001")).error, "not_configured"); assert.equal(calls, 0);
});
test("ingyenes: egy terv jár, a második már nem", async () => {
  reset(); assert.equal((await post({ action: "status" })).left, 1);
  const r = await ask("rid-00001"); assert.equal(r.ok, true); assert.equal(r.left, 0); assert.ok(r.plan.months.length);
  assert.equal((await ask("rid-00002")).error, "limit_free"); assert.equal(calls, 1);
});
test("megszakadt kérés: ugyanaz a rid egyszer újrapróbálható", async () => {
  reset(); await ask("rid-00001"); assert.equal((await ask("rid-00001")).ok, true); assert.equal((await ask("rid-00001")).error, "tries"); assert.equal(calls, 2);
});
test("hiba esetén a terv nem fogy el", async () => {
  reset(); fail = true; assert.equal((await ask("rid-00001")).error, "failed"); fail = false; assert.equal((await ask("rid-00002")).ok, true);
});
test("Pro: havi öt", async () => {
  reset("pro"); for (let i = 1; i <= 5; i++) assert.equal((await ask("rid-0000" + i)).ok, true); assert.equal((await ask("rid-00006")).error, "limit_month");
});
test("közös havi plafon", async () => {
  reset(); process.env.EVTERV_MONTHLY_MAX = "2"; rows.push({ actor_id: "x", action: "evterv.start", target: "a" }); assert.equal((await post({ action: "status" })).ready, true);
  rows.push({ actor_id: "y", action: "evterv.start", target: "b" }); assert.equal((await post({ action: "status" })).ready, false); assert.equal((await ask("rid-00001")).error, "full"); assert.equal(calls, 0);
});
test("hibás bemenet: rossz dátum, hiányzó cél", async () => {
  reset(); assert.equal((await ask("rid-00001", { today: "2001-01-01" })).error, "bad_input"); assert.equal((await ask("rid-00001", { a: {} })).error, "bad_input"); assert.equal((await ask("x")).error, "bad_input"); assert.equal(rows.length, 0);
});
test("a válasz szövege nem kerül a naplóba", async () => {
  reset(); await ask("rid-00001"); assert.ok(!JSON.stringify(rows).includes("középhaladó"));
});
