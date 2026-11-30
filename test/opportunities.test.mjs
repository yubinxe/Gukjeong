// 기회 감시 API: 게시판 파서(표·목록) · 모집 신호어 · 날짜 · 기간 · 핸들러
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extract, classify, since, parseDate, text } from "../api/_opportunities/lib.mjs";
import { createHandler } from "../api/opportunities.mjs";

const NOW = Date.parse("2026-11-30T06:00:00Z"); // 한국 시각 15:00

test("날짜 읽기: 2026.11.30 · 2026-11-3 · 2026년 11월 30일 · 26.11.30, 못 읽으면 null", () => {
  assert.equal(parseDate("등록일 2026.11.30"), "2026-11-30");
  assert.equal(parseDate("2026-11-3"), "2026-11-03");
  assert.equal(parseDate("2026년 11월 30일"), "2026-11-30");
  assert.equal(parseDate("26.11.30"), "2026-11-30");
  assert.equal(parseDate("조회 1234"), null);
  assert.equal(text("A&amp;B&nbsp;&#49;&middot;"), "A&B 1·");
});

test("서초구청 공지(실제 저장본): 모집 글만 날짜와 직통 링크로, 합격자·임명 공고는 제외", async () => {
  const h = await readFile(new URL("./fixtures/opportunities/seocho-notice.html", import.meta.url), "utf8");
  const items = since(extract(h, "https://www.seocho.go.kr/site/seocho/ex/bbs/List.do?cbIdx=57").map(classify).filter(Boolean), 7, NOW);
  const t = items.map((x) => x.title);
  assert.ok(t.some((x) => x.startsWith("방배3동 통장 공개모집")), "통장 공개모집");
  assert.ok(!t.some((x) => /합격자|임명사항/.test(x)), "결과·임명 공고 제외");
  const tong = items.find((x) => x.title.startsWith("방배3동 통장"));
  assert.equal(tong.date, "2026-11-26"); assert.equal(tong.priority, "high");
  assert.match(tong.url, /View\.do\?cbIdx=57&bcIdx=\d+/);
});

test("목록(li) 형태와 상대 주소·javascript 링크", () => {
  const h = `<ul><li><a href="view.php?brd=1&amp;post=9">더불어민주당 전국청년위원회 운영위원 공개모집</a><span>2026-11-30</span></li>
    <li><a href="javascript:go(3)">서울시당 청년위원회 정책위원 모집 안내</a> 2026.11.29</li>
    <li><a href="/x">오늘의 브리핑</a> 2026.11.30</li></ul>`;
  const r = extract(h, "https://theminjoo.kr/main/sub/news/list.php?brd=1").map(classify).filter(Boolean);
  assert.equal(r.length, 2);
  assert.equal(r[0].url, "https://theminjoo.kr/main/sub/news/view.php?brd=1&post=9");
  assert.equal(r[0].priority, "high");
  assert.equal(r[1].url, null, "javascript 링크는 주소 없음(목록 주소로 대체는 핸들러에서)");
});

test("기간: 한국 시각 오늘 기준 N일 전까지만", () => {
  const xs = [{ date: "2026-11-30" }, { date: "2026-11-28" }, { date: "2026-11-27" }, { date: null }];
  assert.deepEqual(since(xs, 2, NOW).map((x) => x.date), ["2026-11-30", "2026-11-28"]);
  assert.equal(since(xs, 0, Date.parse("2026-11-29T16:00:00Z")).length, 1, "UTC 29일 16시 = 한국 30일 01시");
});

test("핸들러: 게시판별 성공·실패를 밝히고, 중요 글을 앞에", async () => {
  const sources = [{ id: "a", group: "정당", name: "A", url: "https://a/" }, { id: "b", group: "서초", name: "B", url: "https://b/" }];
  const scanner = async (s) => (s.id === "a"
    ? { ...s, ok: true, status: 200, ms: 5, items: [{ title: "운영위원 모집", date: "2026-11-30", priority: "high", source: "a", url: "u1" }, { title: "강연 수강생 모집", date: "2026-11-30", priority: "normal", source: "a", url: "u2" }] }
    : { ...s, ok: false, status: 0, error: "연결 실패", ms: 9000, items: [] });
  const h = createHandler({ sources, scanner, now: () => NOW });
  let out, code; const res = { setHeader() {}, status(c) { code = c; return this; }, json(b) { out = b; return this; } };
  await h({ method: "GET", query: { days: "2" } }, res);
  assert.equal(code, 200);
  assert.deepEqual(out.sources.map((s) => [s.id, s.ok, s.found]), [["a", true, 2], ["b", false, 0]]);
  assert.equal(out.items[0].priority, "high");
  await h({ method: "GET", query: { days: "99", group: "서초" } }, res);
  assert.equal(out.days, 14); assert.equal(out.sources.length, 1);
});

test("쿠키를 심고 되돌려 보내는 게시판: 쿠키를 들고 따라가 본문까지", async () => {
  const { fetchKo } = await import("../api/_opportunities/lib.mjs");
  let calls = 0;
  const fake = async (url, opt) => {
    calls++;
    const h = new Headers();
    if (!opt.headers.cookie) { h.append("set-cookie", "sid=abc; Path=/"); h.set("location", url); return new Response(null, { status: 302, headers: h }); }
    assert.equal(opt.headers.cookie, "sid=abc");
    return new Response("<ul><li><a href='v'>청년위원회 운영위원 모집</a> 2026-11-30</li></ul>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  };
  const r = await fetchKo("https://x.kr/list", { fetchImpl: fake });
  assert.equal(r.status, 200); assert.equal(calls, 2); assert.equal(r.finalUrl, "https://x.kr/list");
  let n = 0;
  const flaky = async () => { n++; if (n < 2) { const e = new TypeError("fetch failed"); e.cause = { code: "EBUSY" }; throw e; } return new Response("ok"); };
  assert.equal((await fetchKo("https://y.kr", { fetchImpl: flaky })).status, 200, "주소 조회 일시 실패는 다시 시도");
});

test("div 구조 게시판(민주당 공지 형태): 글 링크 뒤 첫 날짜, 선거·입찰·당선 공고 제외", () => {
  const h = `<div class="list"><div class="row"><span class="cat">일반</span><a href="./view.php?sno=0&amp;brd=1&amp;post=1224446&amp;search=">'1030청년 연설대전' 본선 배심원단 모집</a><span>1,203조회</span><span>2026-11-28</span></div>
    <div class="row"><a href="./view.php?sno=0&amp;brd=1&amp;post=1224633&amp;search=">청년당사「더 블루」인테리어·시공 용역 입찰 공고</a><span>2026-11-29</span></div>
    <div class="row"><a href="./view.php?sno=0&amp;brd=1&amp;post=1224318&amp;search=">더불어민주당 전국위원장선거 당선인 공고</a><span>2026-11-27</span></div>
    <div class="row"><a href="./view.php?sno=0&amp;brd=1&amp;post=1224525&amp;search=">지역위원장 후보자 공모 안내</a><span>2026-11-28</span></div>
    <a href="/main/sub/introduce/team.php">전국청년위원회</a></div>`;
  const r = extract(h, "https://theminjoo.kr/main/sub/news/list.php?brd=1").map(classify).filter(Boolean);
  assert.deepEqual(r.map((x) => x.title), ["'1030청년 연설대전' 본선 배심원단 모집", "지역위원장 후보자 공모 안내"]);
  assert.equal(r[0].date, "2026-11-28"); assert.equal(r[0].priority, "high");
  assert.equal(r[0].url, "https://theminjoo.kr/main/sub/news/view.php?sno=0&brd=1&post=1224446&search=");
});

test("링크 안에 날짜·'새글' 표지가 섞인 제목(권익위 형태)은 정리하고, 날짜는 링크 안의 것을 쓴다", () => {
  const h = `<li><a href="board.es?mid=a1&amp;list_no=1">새글 국민권익위원회 청년정책 자문단 공개모집 New 2026-11-27</a><span>조회 3</span></li><li><a href="board.es?mid=a1&amp;list_no=2">다른 글</a> 2026-11-30</li>`;
  const r = extract(h, "https://www.acrc.go.kr/").map(classify).filter(Boolean);
  assert.equal(r[0].title, "국민권익위원회 청년정책 자문단 공개모집");
  assert.equal(r[0].date, "2026-11-27");
});

test("작은따옴표 링크(그누보드형 서울시당 게시판)와 '더보기' 잡음·최종합격 제외", () => {
  const h = `<tr><td><a href='https://seoul.theminjoo.kr:443/bbs/board.php?bo_table=s2_2&amp;wr_id=1380'>[공고] 서울특별시당 청년위원회 운영위원 공개모집</a></td><td>전체관리자</td><td>2026-11-30</td></tr>
    <tr><td><a href='board.es?list_no=9'>국민권익위원회 과장급 공모직위 선발시험 최.. New 더보기</a></td><td>2026-11-30</td></tr>`;
  const r = extract(h, "https://seoul.theminjoo.kr/bbs/board.php?bo_table=s2_2").map(classify).filter(Boolean);
  assert.equal(r.length, 1);
  assert.equal(r[0].title, "[공고] 서울특별시당 청년위원회 운영위원 공개모집");
  assert.equal(r[0].priority, "high"); assert.equal(r[0].date, "2026-11-30");
  assert.match(r[0].url, /wr_id=1380/);
});
