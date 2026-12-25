// 기회 묻기 — 질문 읽기, 조건을 풀어 가며 찾기, AI 없이 답하기, 핸들러 흐름
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuery, retrieve, fallbackAnswer, digest } from "../api/_opportunities/ask.mjs";
import { createHandler, questionOf } from "../api/_opportunities/chat.mjs";
import { resetRateLimit } from "../api/briefing/_lib.mjs";

const NOW = Date.parse("2026-12-25T03:00:00Z"); // 12.25(금) 낮, 한국 시각
const F = [
  { id: "a1", source: "syc-alarm", sourceName: "서초청년센터", group: "청년", zone: "서초", fit: "청년", type: "특강·배움", kind: "opportunity", title: "청년 AI 실무 특강 참가자 모집", date: "2026-12-24", period: { start: "2026-12-20", end: "2026-12-27" }, free: true, place: "서초 청년센터" },
  { id: "b2", source: "youth-sprt", sourceName: "서울청년포털", group: "청년", zone: "서울", fit: "청년", type: "지원·혜택", kind: "youth", title: "청년 월세 지원 사업", date: "2026-12-01", period: { start: "2026-12-01", end: "2027-01-20" } },
  { id: "c3", source: "minjoo-notice", sourceName: "더불어민주당 공지", group: "정당", zone: null, type: "참여·위촉", kind: "opportunity", title: "청년 정책 서포터즈 공개 모집", date: "2026-12-23", period: { start: "2026-12-23", end: "2027-01-05" } },
  { id: "d4", source: "minjoo-notice", sourceName: "더불어민주당 공지", group: "정당", type: "기회", kind: "opportunity", title: "가처분신청 보류를 환영합니다", date: "2026-12-24" },
  { id: "e5", source: "coex", sourceName: "코엑스", group: "강남", zone: "강남", type: "문화", kind: "event", title: "겨울 콘서트", date: "2026-12-25", when: { start: "2026-12-25", end: "2026-12-26" } },
];

test("질문 읽기: 분야·생활권·기간·무료·당·새 글", () => {
  const p = parseQuery("이번 주 마감하는 서초 청년 AI 특강 무료로", "2026-12-25");
  assert.deepEqual(p.domains.sort(), ["ai", "youth"]);
  assert.equal(p.zone, "서초");
  assert.deepEqual(p.range, ["2026-12-25", "2026-12-27"]);
  assert.ok(p.deadlineOnly && p.free);
  assert.deepEqual(p.types, ["특강·배움"]);
  assert.ok(!p.words.includes("마감하"));
  assert.ok(parseQuery("민주당에서 모집하는 거", "2026-12-25").party);
  const f = parseQuery("오늘 새로 올라온 기회", "2026-12-25");
  assert.ok(f.fresh && f.freshToday && !f.range);
});

test("찾기: 조건을 풀어 가며, 당 성명은 기회가 아니다, 행사는 '새 글'이 아니다", () => {
  assert.deepEqual(retrieve(F, "이번 주 마감 청년 AI 특강", NOW).items.map((x) => x.id), ["a1"]);
  const party = retrieve(F, "민주당에서 모집하는 거", NOW);
  assert.deepEqual(party.items.map((x) => x.id), ["c3"]);
  const r = retrieve(F, "강남 부동산 청약", NOW);
  assert.ok(r.relaxed);
  const nw = retrieve(F, "새로 올라온 공고", NOW);
  assert.ok(!nw.relaxed && nw.items.length && !nw.items.some((x) => x.id === "e5"));
});

test("AI 없이 답하기: 조건 요약 + D-day 줄 + O번호", () => {
  const dg = digest(F, NOW), by = new Map(dg.rows.map(({ x, n }) => [x.id, n]));
  const t = fallbackAnswer(retrieve(F, "이번 주 마감 청년 특강", NOW), by);
  assert.match(t, /^'청년 · 특강·배움 · 이번 주 마감' 조건으로/);
  assert.match(t, /\[O\d+\]/);
  assert.match(t, /마감이 가장 가까운 것은 청년 AI 실무 특강 참가자 모집\(D-2\)입니다 \[O\d+\]\./);
  assert.match(dg.text, /^\[기준\] 오늘 2026-12-25\(금\)/);
});

test("앞 질문 잇기: '그중 무료만'", () => {
  assert.equal(questionOf([{ role: "user", content: "청년 특강" }, { role: "assistant", content: "…" }, { role: "user", content: "그중 무료만" }]), "청년 특강 그중 무료만");
  assert.equal(questionOf([{ role: "user", content: "부동산" }]), "부동산");
});

test("핸들러: 같은 출처만, AI 꺼짐이면 meta → delta → done", async () => {
  resetRateLimit();
  const h = createHandler({ feedOf: async () => ({ feed: F, generatedAt: "2026-12-25T02:59:00Z" }), cfg: { ai: false, chatPer5Min: 5 }, now: () => NOW });
  const mk = () => { const r = { headers: {}, out: "", statusCode: 0, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.out = JSON.stringify(b); return this; }, write(s) { this.out += s; }, end(s = "") { this.out += s; } }; return r; };
  const bad = mk();
  await h({ method: "POST", headers: { origin: "https://evil.example", host: "gukjeong-hannune.vercel.app" }, body: { messages: [{ role: "user", content: "청년" }] } }, bad);
  assert.equal(bad.statusCode, 403);
  const ok = mk();
  await h({ method: "POST", headers: { origin: "https://gukjeong-hannune.vercel.app", host: "gukjeong-hannune.vercel.app" }, body: { messages: [{ role: "user", content: "청년 특강" }] } }, ok);
  const events = [...ok.out.matchAll(/event: (\w+)\ndata: (.*)\n\n/g)].map((m) => [m[1], JSON.parse(m[2])]);
  assert.deepEqual(events.map((e) => e[0]), ["meta", "delta", "done"]);
  assert.equal(events[0][1].ai, false);
  assert.ok(events[0][1].items.some((i) => i.id === "a1" && i.dday === "D-2"));
  assert.ok(events[2][1].cited.length >= 1);
});

test("마감이 가장 가까운 것: 점수 순서가 아니라 남은 날로 고른다", () => {
  const mk = (id, end, extra = {}) => ({ id, source: "s", sourceName: "서울청년포털", group: "청년", zone: "서울", fit: "청년", type: "특강·배움", kind: "youth", title: `AI 과정 ${id}`, date: "2026-12-20", period: { start: "2026-12-01", end }, ...extra });
  const list = [mk("far", "2027-02-16", { zone: "서초" }), mk("near", "2027-01-13")];
  const by = new Map(digest(list, NOW).rows.map(({ x, n }) => [x.id, n]));
  const r = retrieve(list, "AI 교육", NOW);
  assert.equal(r.items[0].id, "far");
  assert.match(fallbackAnswer(r, by), /지금 열린 공고는 2건입니다\. [\s\S]*가장 가까운 것은 AI 과정 near\(D-19\)/);
});

test("두 분야를 붙여 물으면 둘 다 맞는 것만, '이나'로 물으면 어느 쪽이든", () => {
  assert.deepEqual(retrieve(F, "청년 AI", NOW).items.map((x) => x.id), ["a1"]);
  assert.ok(retrieve(F, "청년이나 AI", NOW).items.length > 1);
});
