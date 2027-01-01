import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const E = createRequire(import.meta.url)("../public/js/evterv.js");
const T = "2027-01-01"; let n = 0; const uid = () => "u" + ++n;
const A = { q1: "Korongozó tanfolyam kezdőknek", q3: "A vásárok", q4: "Elindul a középhaladó tanfolyam", q4b: "Lement két csoport, 8 fővel", hpw: "6", need: "350 000", fixm: "90 000", conv: "3", back: "4", reach: "1 800",
  offers: [{ t: "g", n: "Kezdő tanfolyam", p: "24 000", cap: "8", avg: "7", fix: "20 000", v: "3 000", h: "6", ly: "22" }, { t: "e", n: "Egyedi megrendelés", p: "45 000", v: "9 000", h: "10", ly: "14" }],
  off: [{ a: "2027-07-19", b: "2027-08-01", t: "Nyaralás" }], dates: [{ d: "2027-04-17", t: "Nyílt nap" }] };

test("számbeolvasás: ezres tagolás, rövidítés, értelmezhetetlen", () => {
  assert.equal(E.num("24 000 Ft"), 24000); assert.equal(E.num("35e"), 35000); assert.equal(E.num("35 ezer"), 35000); assert.equal(E.num("24.000"), 24000); assert.equal(E.num("1,5 millió"), 1500000);
  assert.equal(E.num("kb. 20"), null); assert.equal(E.num(""), null);
});
test("egy alkalom haszna és megtérülő létszáma", () => {
  const [o, p] = E.offers(A);
  assert.equal(o.keep, 24000 * 7 - 20000 - 3000 * 7); assert.equal(o.be, 1); assert.equal(o.full, 21000 * 8 - 20000); assert.equal(p.keep, 36000); assert.equal(p.hr, 3600);
});
test("a célhoz szükséges vevők és érdeklődők", () => {
  const e = E.econ(A, 2027, T), last = 22 * 127000 + 14 * 36000;
  assert.equal(e.target, 440000 * 12); assert.ok(Math.abs(e.ratio - e.target / last) < 1e-9);
  assert.ok(e.mix.reduce((s, x) => s + x.n * x.o.keep, 0) >= e.target); assert.equal(e.pm, Math.ceil(e.people / 12)); assert.equal(e.leads, Math.ceil(Math.ceil(e.people * 0.6 / 12) / 0.3));
});
test("építő órák: ünnep, szabadság, 70 százalék, évközi kezdés", () => {
  const h = E.hours(A, 2027, T); assert.equal(h.off, 10); assert.equal(h.budget, Math.floor(h.total * 0.7));
  assert.equal(E.holidays(2027)["2027-03-26"], "Nagypéntek"); assert.equal(E.monthsOf(2027, "2027-10-05").length, 3); assert.ok(E.hours(A, 2027, "2027-10-05").total < h.total);
  const w = E.weeks(A, 2027, T); assert.equal(w[0], "2026-12-28"); assert.ok(w.length >= 13);
});
test("visszakérdezés: veszteséges alkalom, ellentmondó létszám, ködös cél", () => {
  const c = E.checks({ ...A, q4: "több pénz", q4b: "", offers: [{ t: "g", n: "A", p: "5 000", cap: "6", avg: "9" }, { t: "g", n: "B", p: "5 000", cap: "6", avg: "3", fix: "40 000" }] }, 2027, T).map((x) => x.id);
  assert.ok(c.includes("cap0")); assert.ok(c.includes("keep1")); assert.ok(c.includes("cel")); assert.ok(c.length <= 4);
});
test("a vázlat belefér a keretbe, az első lépés legfeljebb 30 perc", () => {
  const P = E.draft(A, 2027, T); assert.equal(P.months.length, 12); assert.ok(E.planHours(P) <= E.hours(A, 2027, T).budget); assert.ok(P.weeks[0].min <= 30); assert.ok(P.no.length); assert.equal(P.quarters.length, 4);
});
test("a kitalált összeg kikerül, a sajátja marad; a túlóra lejjebb megy", () => {
  const P = E.normalize({ goal: { t: "Cél", proof: "24 000 Ft-os jegyek" }, months: E.monthsOf(2027, T).map((m) => ({ m, t: "Hozz be 777 000 Ft-ot", hours: 999 })), weeks: [{ w: "2031-01-01", t: "rossz dátum" }] }, A, 2027, T);
  assert.match(P.goal.proof, /24 000 Ft/); assert.match(P.months[0].t, /\[IDE: összeg\]/); assert.ok(E.planHours(P) <= E.hours(A, 2027, T).budget); assert.equal(P.weeks.length, 0);
  assert.equal(E.normalize({ months: "x" }, A, 2027, T), null); assert.equal(E.normalize(null, A, 2027, T), null);
});
test("beírás: a saját célok megmaradnak, az újratervezés csak a sajátját cseréli", () => {
  const S = { plans: { 2027: { y: { goals: [{ id: "k", t: "Kézi cél" }], note: "Kézi jegyzet" } } } }, P = E.draft(A, 2027, T);
  E.apply(S, 2027, P, A, uid); const g1 = S.plans[2027].y.goals.length; S.plans[2027].m01.goals[0].done = true; E.apply(S, 2027, P, A, uid);
  assert.equal(S.plans[2027].y.goals.length, g1); assert.equal(S.plans[2027].y.goals[0].t, "Kézi cél"); assert.match(S.plans[2027].y.note, /^Kézi jegyzet/); assert.equal(S.plans[2027].m01.goals.length, 2);
  assert.equal(S.todos["w:2026-12-28"].length, 1); assert.equal(S.days["2027-04-17"].tasks.length, 1);
  const q = S.plans[2027].q1.goals[0]; assert.ok(S.plans[2027].m02.goals.every((x) => x.pid === q.id)); assert.equal(q.pid, S.plans[2027].y.goals[1].id);
});
test("havi visszanézés: kétszer csúszott cél nem tolható tovább", () => {
  const S = { plans: { 2027: { m01: { goals: [{ id: "a", t: "A" }, { id: "b", t: "B", sl: 2 }, { id: "c", t: "C" }], note: "" } } } };
  E.review(S, 2027, 1, { a: { d: "jovo" }, b: { d: "jovo" }, c: { d: "nem" } }, "Kevesebb idő", uid);
  assert.deepEqual(S.plans[2027].m01.goals.map((g) => g.id), ["b"]); assert.equal(S.plans[2027].m02.goals[0].sl, 1); assert.match(S.plans[2027].y.note, /Nem idén: C/); assert.match(S.plans[2027].m02.note, /Kevesebb idő/);
  E.review(S, 2027, 12, {}, "", uid); assert.ok(S.plans[2028].m01);
});
test("a saját Claude-ból visszahozott terv beolvasható", () => {
  const P = E.draft(A, 2027, T); assert.match(E.carry(A, 2027, T), /JSON-kódblokk/); assert.match(E.carry(A, 2027, T, P), /évi terv/);
  const Q = E.parseBack("Itt a terv:\n```json\n" + JSON.stringify(P) + "\n```\nSok sikert!", A, 2027, T); assert.equal(Q.months.length, 12); assert.equal(E.parseBack("nincs benne", A, 2027, T), null);
});
