// 브리핑(기회 추적): 지렛대·생활권·대상·마감 점수, 등급·정렬·새 공고 판정
import { test } from "node:test";
import assert from "node:assert/strict";
import { score, rankItems, newSince, keyOf, ageDays, deadlineOf, ddayLabel, reasons, GRADE, domainsOf } from "../brief/lib.mjs";

const NOW = Date.parse("2026-11-30T06:00:00Z"); // 한국 시각 15:00
const it = (title, o = {}) => ({ title, group: "서울", date: "2026-11-28", source: "s", sourceName: "s", url: "u", type: "기회", ...o });

test("점수: 지렛대 + 생활권 + 대상 + 마감 + 최신 + 무료 → 등급", () => {
  const a = it("강남구 청년정책 자문단 공개모집", { type: "참여·위촉", zone: "강남", fit: "청년", date: "2026-11-30", period: { start: "2026-11-25", end: "2026-12-02" }, free: true });
  assert.deepEqual(score(a, { now: NOW }).parts, { focus: 3, lever: 5, zone: 3, fit: 2, urgent: 2, fresh: 1, isNew: 0, free: 1 });
  assert.equal(score(a, { now: NOW }).grade, "top");
  assert.equal(GRADE.top, "최우선");
  // 당 게시판의 모집은 +2
  assert.equal(score(it("지역위원장 후보자 공모", { group: "정당", type: "참여·위촉" }), { now: NOW }).parts.lever, 7);
  // 대상 밖(어르신·학부모)은 생활권이어도 내려간다
  const kid = score(it("서초 학부모 독서 특강", { type: "특강·배움", zone: "서초", fit: "대상 외" }), { now: NOW });
  assert.equal(kid.total, 2); assert.equal(kid.grade, "etc", "관심 분야 밖은 기타");
});

test("생활권 특강이 다른 자치구 같은 특강보다 위, 마감 가까운 것이 먼저", () => {
  const xs = [
    it("종로구 청년 인문학 특강", { type: "특강·배움", zone: "타 자치구", fit: "청년" }),
    it("별마당도서관 명사초청특강", { type: "특강·배움", zone: "강남", fit: "누구나", when: { start: "2026-12-02", end: "2026-12-30" } }),
    it("도곡정보문화도서관 트렌드 특강", { type: "특강·배움", zone: "강남", fit: "누구나", period: { start: "2026-11-20", end: "2026-12-03" } }),
  ];
  assert.deepEqual(rankItems(xs, { now: NOW }).map((x) => x.title), ["도곡정보문화도서관 트렌드 특강", "별마당도서관 명사초청특강", "종로구 청년 인문학 특강"]);
  assert.deepEqual(rankItems(xs, { now: NOW, sort: "deadline" }).map((x) => x.title)[0], "별마당도서관 명사초청특강", "행사 시작(이틀 뒤)이 신청 마감(사흘 뒤)보다 가깝다");
});

test("마감 표기: 신청 마감 → D-n, 행사 → n일 뒤·진행 중, 지난 것은 없음", () => {
  assert.equal(ddayLabel(deadlineOf({ period: { end: "2026-11-30" } }, NOW)), "오늘 마감");
  assert.equal(ddayLabel(deadlineOf({ period: { end: "2026-12-03" } }, NOW)), "D-3");
  assert.equal(ddayLabel(deadlineOf({ when: { start: "2026-12-01", end: "2026-12-01" } }, NOW)), "내일");
  assert.equal(ddayLabel(deadlineOf({ when: { start: "2026-11-20", end: "2026-12-10" } }, NOW)), "진행 중");
  assert.equal(deadlineOf({ period: { end: "2026-11-29" } }, NOW), null);
});

test("이유: 점수에 실제로 더해진 것만", () => {
  const x = it("청년 서포터즈 모집", { type: "참여·위촉", zone: "서초", fit: "청년", free: true, period: { end: "2026-12-01" } });
  assert.deepEqual(reasons(x, score(x, { now: NOW })), ["정책·참여·청년", "참여·위촉", "서초 생활권"]);
});

test("게시일 나이: 한국 시각 기준(자정 직후)", () => {
  assert.equal(ageDays("2026-11-30", Date.parse("2026-11-29T15:30:00Z")), 0, "UTC 29일 15:30 = 한국 30일 00:30");
  assert.equal(ageDays("2026-11-29", NOW), 1);
  assert.equal(ageDays(null, NOW), null);
});

test("새 공고: 처음 방문(기준 없음)이면 0, 이후엔 본 적 없는 것만", () => {
  const xs = [it("가 모집"), it("나 모집")];
  assert.equal(newSince(xs, new Set()), 0);
  assert.equal(newSince(xs, new Set([keyOf(xs[0])])), 1);
});

test("관심 분야: 부동산·AI·정책·청년 — 낱말 경계와 체험 행사 거르기", () => {
  assert.deepEqual(domainsOf(it("마을기업 모집 안내")), [], "'모집'의 '집'은 부동산이 아니다");
  assert.deepEqual(domainsOf(it("청년안심주택 입주자 모집", { fit: "청년" })), ["realty", "youth"]);
  assert.deepEqual(domainsOf(it("채용연계형 SW 풀스택 개발자 교육생 모집", { group: "청년" })), ["ai", "youth"]);
  assert.deepEqual(domainsOf(it("TRAINING 과정 안내")), [], "영문 낱말 속 'AI'는 아니다");
  assert.deepEqual(domainsOf(it("나만의 크리스마스 캔들 만들기", { group: "청년", type: "문화" })), [], "청년 대상 체험 행사는 기타");
  assert.deepEqual(domainsOf(it("대기업 임원 출신이 알려주는 면접꿀팁", { group: "청년", type: "커리어" })), ["youth"]);
  assert.deepEqual(domainsOf(it("재·보궐선거 예비후보자 자격심사 공모", { group: "정당", kind: "opportunity" })), ["policy"]);
  assert.deepEqual(domainsOf(it("국민권익위원회 6급 경력경쟁채용")), [], "기관 이름의 '위원'은 정책 참여가 아니다");
  const a = score(it("부동산 정책 토론회", { type: "네트워킹" }), { now: NOW });
  assert.equal(a.parts.focus, 4, "부동산 3 + 두 분야 1");
});
