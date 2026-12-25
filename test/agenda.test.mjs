// 여성·청년 섹션: 쟁점 · 거르기 · 법률 이름 · 입법예고 해석 · API. 기사와 인명은 모두 가상이다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TOPICS, topicsOf, lawTopics, isNoise, parseBills } from "../api/_agenda/lib.mjs";
import { createHandler, readBills } from "../api/_agenda/handler.mjs";

const NOW = Date.parse("2026-12-22T08:00:00Z"), at = (h) => new Date(NOW - h * 3600e3).toISOString();
test("쟁점 8개: 여성 4 · 청년 4, 부처 이름만으로는 성평등 쟁점이 되지 않는다", () => {
  assert.deepEqual([TOPICS.filter((t) => t.side === "women").length, TOPICS.filter((t) => t.side === "youth").length], [4, 4]);
  assert.ok(!topicsOf("성평등가족부, 가족센터 12곳 선정").includes("equal"));
  assert.ok(topicsOf("청년 전세대출 39세까지 확대").includes("house"));
  assert.ok(topicsOf("스토킹 보호조치 위반 증가").includes("safe"));
});
test("거르기: 개인 형사사건·기부·요령 글은 빼고, 제도가 함께 있으면 남긴다", () => {
  for (const t of ["'양육비 미지급' 가나다, 항소심서 집행유예", "가상기업, 한부모가정에 성금 기부", "청년 월세 신청 방법 총정리"]) assert.equal(isNoise(t), true, t);
  for (const t of ["양육비 미지급 처벌 강화 법안 발의", "가정폭력 신고 36% 급증"]) assert.equal(isNoise(t), false, t);
});
test("법률 이름: 연령차별금지법은 성평등이 아니다", () => {
  assert.deepEqual(lawTopics("양성평등기본법 일부개정법률안"), ["equal"]);
  assert.ok(!lawTopics("고용상 연령차별금지 및 고령자고용촉진에 관한 법률 일부개정법률안").includes("equal"));
  assert.deepEqual(lawTopics("항만법 일부개정법률안"), []);
});
test("입법예고 해석과 쪽 넘기기: 새 글이 없으면 멈춘다", async () => {
  const html = await readFile(new URL("./fixtures/agenda/pal.html", import.meta.url), "utf8");
  const b = parseBills(html);
  assert.deepEqual([b.length, b[0].no, b[0].title, b[0].sponsor, b[0].committee], [2, "9900001", "양성평등기본법 일부개정법률안", "가나다의원 등 11인", "성평등가족위원회"]);
  assert.match(b[0].link, /^https:\/\/pal\.assembly\.go\.kr\/.*PRC_1&x=1$/);
  let n = 0;
  const r = await readBills({ fetchImpl: async () => { n++; return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }); } });
  assert.deepEqual([r.items.length, n, r.ok], [2, 2, true]);
});
test("API: 보도·법안·부처 자료가 같은 쟁점으로 이어지고, 입법예고가 막혀도 나머지는 나온다", async () => {
  const readAll = async (src) => src.map((s) => ({ ...s, ok: true, status: 200, items: s.group === "부처" ? [{ title: "청년 주거 지원 대책", link: "https://example.invalid/p", at: at(20) }] : [{ title: "청년 전세대출 가상 확대", link: "https://example.invalid/1", at: at(2), outlet: "가상일보" }] }));
  const run = async (bills) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; } }; await createHandler({ readAll, bills, now: () => NOW })({ method: "GET", query: {} }, r); return r.body; };
  const meta = { id: "pal", name: "국회 입법예고", group: "국회", url: "https://example.invalid" };
  const a = await run(async () => ({ ...meta, ok: true, status: 200, items: [{ title: "청년기본법 일부개정법률안", link: "https://example.invalid/b" }, { title: "항만법 일부개정법률안", link: "https://example.invalid/c" }] }));
  assert.equal(a.count.all, 1); assert.equal(a.count.youth, 1); assert.equal(a.count.women, 0);
  assert.equal(a.topics.find((t) => t.id === "house").n, 1);
  assert.deepEqual([a.bills.length, a.billsRead, a.topics.find((t) => t.id === "life").bills], [1, 2, 1]);
  assert.ok(a.press.length >= 1);
  const b = await run(async () => ({ ...meta, ok: false, status: 0, error: "시간 초과", items: [] }));
  assert.equal(b.count.all, 1); assert.equal(b.sources.find((s) => s.id === "pal").ok, false);
});
