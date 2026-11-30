// 브리핑(기회 추적): 우선순위 점수·등급·정렬·새 공고 판정
import { test } from "node:test";
import assert from "node:assert/strict";
import { score, rankItems, newSince, keyOf, ageDays, GRADE } from "../brief/lib.mjs";

const NOW = Date.parse("2026-11-30T06:00:00Z"); // 한국 시각 15:00
const it = (title, group, date, priority = "normal") => ({ title, group, date, priority, source: group, sourceName: group, url: "u" });

test("점수 규칙: 핵심 직책 +3 · 정당/서초 +2 · 오늘 +2 · 처음 +1 → 등급", () => {
  const a = it("전국청년위원회 운영위원 공개모집", "정당", "2026-11-30", "high");
  assert.deepEqual(score(a, { now: NOW }).parts, { role: 3, group: 2, fresh: 2, isNew: 0 });
  assert.equal(score(a, { now: NOW }).grade, "top");
  const seen = new Set([keyOf(it("다른 공고", "서울", "2026-11-29"))]);
  assert.equal(score(a, { now: NOW, seen }).total, 8, "처음 보는 공고 +1");
  assert.equal(score(it("강좌 수강생 모집", "청년", "2026-11-25"), { now: NOW }).grade, "normal");
  assert.equal(score(it("서초구 위원회 위원 모집", "서초", "2026-11-29"), { now: NOW }).grade, "watch");
  assert.equal(GRADE.top, "최우선");
});

test("게시일 나이: 한국 시각 기준(자정 직후)", () => {
  assert.equal(ageDays("2026-11-30", Date.parse("2026-11-29T15:30:00Z")), 0, "UTC 29일 15:30 = 한국 30일 00:30");
  assert.equal(ageDays("2026-11-29", NOW), 1);
  assert.equal(ageDays(null, NOW), null);
});

test("정렬: 점수 → 최근 게시 순, '최신' 정렬은 날짜만", () => {
  const xs = [it("수강생 모집", "청년", "2026-11-30"), it("운영위원 모집", "정당", "2026-11-28", "high"), it("통장 공개모집", "서초", "2026-11-30", "high")];
  assert.deepEqual(rankItems(xs, { now: NOW }).map((x) => x.title), ["통장 공개모집", "운영위원 모집", "수강생 모집"]);
  assert.deepEqual(rankItems(xs, { now: NOW, sort: "date" }).map((x) => x.title)[2], "운영위원 모집");
});

test("새 공고: 처음 방문(기준 없음)이면 0, 이후엔 본 적 없는 것만", () => {
  const xs = [it("가 모집", "서울", "2026-11-30"), it("나 모집", "서울", "2026-11-30")];
  assert.equal(newSince(xs, new Set()), 0);
  assert.equal(newSince(xs, new Set([keyOf(xs[0])])), 1);
});
