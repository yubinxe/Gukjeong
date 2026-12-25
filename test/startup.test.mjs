// 스타트업: 피드 해석 · 분류 · 단계 · 금액 · 사건 묶기 · 통계 · 읽는 법 문장 · API
// 시험 자료(test/fixtures/startup)는 가상 회사·가상 기사다 — 실제 보도가 아니다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseFeed, splitOutlet, kindOf, stageOf, amountOf, subjectOf, cluster, stats, quantile, scanSource, SOURCES } from "../api/_startup/lib.mjs";
import { createHandler } from "../api/_startup/handler.mjs";
import { eok, compareCounts, explain } from "../startup/lib.mjs";
import { MODULES } from "../scripts/apply.mjs";
import { MODULE_PAGES } from "../scripts/integrate.mjs";

const fx = (f) => readFile(new URL(`./fixtures/startup/${f}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-07T09:00:00Z");

test("피드 해석: RSS(CDATA) · Atom · 구글 뉴스 '제목 - 매체'", async () => {
  const r = parseFeed(await fx("media.xml"));
  assert.equal(r.length, 21);
  assert.match(r[0].title, /가온랩스, 120억 원 시리즈A/);
  assert.equal(r[0].at, "2026-12-07T06:00:00.000Z");
  assert.equal(r[0].summary, "가상 기사 요약 0");
  const a = parseFeed(await fx("atom.xml"));
  assert.deepEqual([a[0].link, a[0].at], ["https://example.invalid/atom/1", "2026-12-06T10:00:00.000Z"]);
  const g = parseFeed(await fx("gn.xml"))[0];
  assert.deepEqual(splitOutlet(g.title, g.source), { title: "[가상] 가온랩스, 시리즈A 120억 투자 유치", outlet: "가상일보" });
  assert.deepEqual(splitOutlet("A - B - 매체", null), { title: "A - B", outlet: "매체" });
});

test("분류 · 단계: 제목의 낱말로, 위에서 먼저 걸리는 것", () => {
  assert.equal(kindOf("가온랩스, 120억 원 시리즈A 투자 유치"), "deal");
  assert.equal(kindOf("프리IPO 투자 유치 완료"), "deal", "프리IPO 는 상장이 아니라 투자");
  assert.equal(kindOf("다온페이 코스닥 상장 예비심사 청구"), "ipo");
  assert.equal(kindOf("길벗트립, 동종업체 인수"), "mna");
  assert.equal(kindOf("배움터 희망퇴직 단행"), "crisis");
  assert.equal(kindOf("새봄인베스트, 500억 원 규모 펀드 결성"), "fund");
  assert.equal(kindOf("LPG 충전소 스타트업 행사"), "scene", "LP 는 LPG 에 걸리지 않는다");
  assert.equal(kindOf("중기부 예비창업패키지 공고"), "policy");
  assert.equal(kindOf("창업 생태계 송년 행사"), "scene");
  assert.equal(kindOf("기보 벤처캠프 투자 유치율 7.5%"), "scene", "투자 행사·제도는 투자 사건이 아님");
  assert.equal(kindOf("중기부, K-스타트업 투자유치 지원"), "policy");
  assert.equal(kindOf("원프레딕트, 28억 원 매출로 예심 청구"), "ipo");
  assert.equal(kindOf("[스타트업 안테나] 가온 300억원 투자 유치·나래 인수"), "scene", "소식 모음은 다시 세지 않음");
  assert.equal(kindOf("[AI서머리] 어사이드, 80억 규모 시드 투자 유치‧리포트 발간"), "scene");
  assert.equal(kindOf("[단독] 가온, 80억 시드 투자 유치"), "deal", "[단독]은 모음이 아님");
  assert.equal(kindOf("재단, 실리콘밸리서 65억 원 투자 논의"), "global", "논의는 성사된 투자가 아님");
  assert.equal(stageOf("시드 발표 98일 만에 유니콘…시리즈 A 1억 2,500만 달러"), "시리즈A", "여럿이면 가장 뒤 단계");
  const st = (t) => stageOf(t);
  assert.deepEqual(["시드 투자", "엔젤 투자", "프리시리즈A", "프리A 라운드", "시리즈 B", "시리즈C+", "시리즈E", "브릿지 투자", "프리 IPO", "투자 유치"].map(st),
    ["엔젤·시드", "엔젤·시드", "프리A", "프리A", "시리즈B", "시리즈C", "시리즈D 이후", "브릿지", "프리IPO", null]);
});

test("금액: 억 원 단위 · 조/천억 · 달러는 환산하지 않음 · 기업가치·누적 금액은 건너뜀", () => {
  const k = (t) => amountOf(t)?.krw100m ?? null;
  assert.equal(k("120억 원 시리즈A"), 120);
  assert.equal(k("1,200억원 투자 유치"), 1200);
  assert.equal(k("1조2000억 펀드"), 12000);
  assert.equal(k("1조 2천억 규모"), 12000);
  assert.equal(k("3천억 규모"), 3000);
  assert.equal(k("2.5억 원 시드"), 2.5);
  assert.equal(k("기업가치 1조 원 인정받아 300억 투자 유치"), 300);
  assert.equal(k("누적 투자 500억…시리즈B 120억 원 유치"), 120);
  assert.equal(amountOf("누적 투자금 300억 돌파"), null);
  assert.deepEqual(amountOf("1억 달러 투자 유치"), { usd: 1e8, cur: "USD", raw: "1억 달러" });
  assert.equal(amountOf("1500만 달러 규모").usd, 1.5e7);
  assert.equal(amountOf("시리즈B 투자 유치…금액 비공개"), null);
  // 운영 미리보기 실측 제목에서 나온 경우들
  assert.equal(amountOf("테라퍼마, 시리즈 B 2억 9,000만 달러 유치…기업가치 29억 달러").usd, 2.9e8, "복합 달러");
  assert.equal(amountOf("14억 달러 기업가치로 1억 4천만 달러 규모 시리즈 B").usd, 1.4e8, "뒤에 기업가치가 붙은 금액은 건너뜀");
  assert.equal(amountOf("3천만 달러 시드").usd, 3e7);
  assert.equal(amountOf("산은 넥스트라운드, 10년간 12.5조 벤처투자 유치"), null, "여러 해 합계");
  assert.equal(amountOf("50억엔 유치"), null, "엔·위안 등 다른 통화는 싣지 않음");
  assert.equal(amountOf("중기부 예산 18.3조"), null);
  assert.equal(kindOf("[2027 예산] 과기정통부, 29조7290억 확정…3대메가·7대시드 투자 강화"), "policy", "정부 예산은 라운드가 아님");
  assert.equal(amountOf("가온, ARR 500억원 돌파에 300억원 투자 유치").krw100m, 300, "실적 숫자는 건너뜀");
  assert.equal(amountOf("가온, 매출 500억 원을 돌파…300억 원 시리즈B").krw100m, 300);
  assert.equal(amountOf("강남구 육성 스타트업 6곳, 109억원 투자 유치"), null, "여러 회사 합계");
  assert.equal(amountOf("가온, 투자사 3곳서 100억 원 시리즈A").krw100m, 100, "투자사 여럿은 한 라운드");
  assert.equal(kindOf("[단독] 美 방산 스타트업 커버넌트, 7500억원 투자 유치"), "global", "해외 기업 라운드는 해외로");
  assert.equal(kindOf("미국 AI 스타트업 앤트, 시리즈B 투자 유치"), "global");
  assert.equal(kindOf("가온, 미국 투자사서 100억 원 투자 유치"), "deal", "국내 기업이 해외 투자자에게 받은 건 국내 라운드");
  assert.equal(kindOf("김해 스타트업 투자유치 107억 원, 성과공유회서 전략 모색"), "scene", "지역 성과 행사");
  assert.equal(amountOf("산은, 넥스트라운드 출범 10년 … 1106개사 12.5조원 투자 유치"), null, "여러 회사 합계");
  assert.equal(kindOf("산업은행 넥스트라운드 10년…스타트업 12.5조원 투자유치"), "fund", "합계 실적은 자본 시장 흐름");
});

test("사건 묶기: 같은 소식은 한 건(매체 수·기사 수), 72시간 넘게 떨어지면 따로", () => {
  const it = (title, h, outlet, extra = {}) => ({ title, link: `https://x.invalid/${encodeURIComponent(title)}`, at: new Date(NOW - h * 3600e3).toISOString(), outlet, kind: kindOf(title), stage: stageOf(title), amount: amountOf(title), ...extra });
  const ev = cluster([
    it("물류 로봇 스타트업 가온랩스, 120억 원 시리즈A 투자 유치", 3, "플래텀"),
    it("가온랩스, 시리즈A 120억 투자 유치", 4, "가상일보"),
    it("AI 반도체 설계사 누리칩스, 시리즈C 1,200억원 투자 유치…기업가치 1조", 20, "플래텀"),
    it("누리칩스 1200억 시리즈C 투자 유치", 21, "가상신문"),
    it("가온랩스, 시리즈A 120억 투자 유치", 200, "옛매체"),
  ]);
  assert.equal(ev.length, 3);
  const g = ev.find((e) => e.count === 2 && /가온/.test(e.title));
  assert.deepEqual(g.outlets.sort(), ["가상일보", "플래텀"]);
  assert.equal(g.firstAt, new Date(NOW - 4 * 3600e3).toISOString(), "첫 보도 시각");
  assert.ok(ev.some((e) => /누리칩스/.test(e.title) && e.count === 2), "1,200억 = 1200억(표기만 다른 같은 금액)");
  const big = cluster([
    it("전설의 과학자 한결, 새 AI 스타트업으로 시드 투자 1.6조 유치", 5, "가상일보"),
    it("‘업계의 전설’ 한결이 만든 AI 스타트업 1조6000억원 투자 유치… 개발 경쟁 본격화", 6, "가상신문"),
    it("반려동물 헬스케어 다온, 80억 원 시드 투자 유치", 6, "가상신문"),
    it("나래모빌리티 80억 시드…전기 셔틀 실증 착수", 7, "가상일보"),
  ]);
  assert.equal(subjectOf("물류 로봇 스타트업 가온랩스, 120억 원 시리즈A"), "가온랩스");
  assert.equal(subjectOf("[단독] 다온, 80억 유치"), "다온");
  assert.equal(subjectOf("국내외 스타트업 한자리에…창진원"), null, "주어가 아닌 머리말");
  const same = cluster([
    it("채널코퍼레이션, 300억 원 투자 유치∙∙∙마케팅·세일즈로 사업 영역 확대", 3, "가상일보"),
    it("채널코퍼레이션, ARR 500억원 돌파에 300억원 투자 유치…상담 AI에서 비즈니스 AI로", 9, "가상신문"),
  ]);
  assert.equal(same.length, 1, "같은 회사·같은 금액은 문장이 달라도 한 사건");
  assert.equal(big.length, 3, "큰 같은 금액은 표기가 달라도 한 사건 · 흔한 80억은 회사가 다르면 따로");
});

test("통계: 중앙값·사분위·공개율·직전 기간 · 표본 작음 표시", () => {
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  assert.equal(quantile([], 0.5), null);
  const e = (h, kind, krw, stage = null) => ({ firstAt: new Date(NOW - h * 3600e3).toISOString(), kind, count: 2, stage, amount: krw == null ? null : { cur: "KRW", krw100m: krw } });
  const evs = [e(1, "deal", 10, "시리즈A"), e(2, "deal", 20, "엔젤·시드"), e(3, "deal", 30), e(4, "deal", 1000), e(5, "deal", null), e(6, "fund", 500), e(30, "deal", 50)];
  const s = stats(evs, { days: 1, now: NOW });
  assert.equal(s.events, 6); assert.equal(s.articles, 12);
  assert.equal(s.deals.n, 5); assert.equal(s.deals.disclosed, 4); assert.equal(s.deals.disclosedRate, 0.8);
  assert.equal(s.deals.median, 25); assert.equal(s.deals.max, 1000); assert.equal(s.deals.mean, 265);
  assert.ok(s.deals.skew > 10, "큰 한 건이 평균을 끌어올림");
  assert.equal(s.deals.small, true);
  assert.equal(s.deals.prevN, 1);
  assert.equal(s.stages["시리즈A"], 1); assert.equal(s.stages["엔젤·시드"], 1);
  assert.deepEqual([s.complete, s.comparable], [true, true]);
  const c = stats(evs, { days: 7, now: NOW, coverFrom: NOW - 3 * 86400e3 });
  assert.deepEqual([c.complete, c.comparable], [false, false], "수집 범위 3일이면 7일은 하한, 비교 불가");
  assert.equal(stats(evs, { days: 1, now: NOW, coverFrom: NOW - 3 * 86400e3 }).comparable, true);
});

test("읽는 법: 포아송 흔들림 범위 · 화면 숫자로만 문장", () => {
  assert.equal(compareCounts(2, 1).verdict, "small");
  assert.equal(compareCounts(20, 16).verdict, "flat", "±2√36=±12 안");
  assert.equal(compareCounts(30, 10).verdict, "up");
  assert.equal(compareCounts(5, 25).verdict, "down");
  assert.equal(compareCounts(100, 4, { comparable: false }).verdict, "nocover", "수집 범위 밖 기간과는 비교하지 않음");
  assert.equal(eok(12000), "1조 2,000억 원"); assert.equal(eok(3.5), "3.5억 원"); assert.equal(eok(45, { unit: false }), "45억"); assert.equal(eok(null), "—");
  const st = { events: 10, articles: 18, deals: { n: 8, prevN: 3, disclosed: 6, disclosedRate: .75, median: 40, mean: 200, skew: 5, p25: 15, p75: 90, usd: 1, small: false } };
  const out = explain(st);
  assert.deepEqual(out.map((x) => x.k), ["중앙값", "사분위 범위", "결측", "사건 단위", "흔들림"]);
  assert.match(out[0].p, /평균은 200억 원, 가운데 값\(중앙값\)은 40억 원/);
  assert.match(out[2].p, /6건\(75%\)/); assert.match(out[2].p, /달러로만 밝힌 1건/);
  assert.deepEqual(explain(null), []);
  const mon = Date.parse("2026-12-07T09:00:00Z"); // 월요일 18시(한국) — 직전 24시간은 일요일
  assert.ok(explain({ ...st, days: 1, deals: { ...st.deals, n: 15, prevN: 2 } }, { now: mon }).some((x) => x.k === "요일 효과"));
  assert.ok(!explain({ ...st, days: 1, deals: { ...st.deals, n: 15, prevN: 2 } }, { now: Date.parse("2026-12-09T09:00:00Z") }).some((x) => x.k === "요일 효과"), "수요일은 요일 효과 없음");
  assert.ok(explain({ ...st, complete: false, comparable: false, days: 7 }, { cover: 2.5 }).some((x) => x.k === "관측 범위" && /2\.5일/.test(x.p)));
  assert.ok(!explain({ ...st, complete: false, comparable: false, days: 7 }).some((x) => x.k === "흔들림"), "비교 불가면 흔들림 문장 없음");
  assert.ok(!explain({ events: 0, articles: 0, deals: { n: 0, prevN: 0, disclosed: 0 } }).some((x) => x.k === "중앙값"), "숫자가 없으면 문장도 없다");
});

test("원천 읽기: RSS·게시판, 실패는 상태만 남긴다", async () => {
  const media = await fx("media.xml");
  const ok = await scanSource({ ...SOURCES[0], pages: 1 }, { fetchImpl: async () => new Response(media, { headers: { "content-type": "application/rss+xml" } }), now: NOW });
  assert.equal(ok.ok, true); assert.equal(ok.items.length, 21);
  assert.equal(ok.items[0].outlet, "플래텀");
  const board = SOURCES.find((s) => s.id === "kstartup");
  const html = `<ul><li><a href="javascript:go_view(176543)">2027년 초기창업패키지 창업기업 모집 공고</a><span>2026-12-05</span></li><li><a href="/web/main.do">사이트맵 바로가기 안내</a></li></ul>`;
  const b = await scanSource(board, { fetchImpl: async () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }), now: NOW });
  assert.equal(b.items.length, 1); assert.equal(b.items[0].kind, "policy"); assert.equal(b.items[0].link, board.url);
  const seen = [];
  const paged = await scanSource({ ...SOURCES[0], pages: 3 }, { fetchImpl: async (u) => { seen.push(u); return u.endsWith("paged=3") ? new Response("<rss><channel></channel></rss>") : new Response(media); }, now: NOW });
  assert.deepEqual(seen, ["https://platum.kr/feed", "https://platum.kr/feed?paged=2", "https://platum.kr/feed?paged=3"]);
  assert.equal(paged.items.length, 42, "빈 쪽에서 멈춤");
  const bad = await scanSource(SOURCES[1], { fetchImpl: async () => { throw new TypeError("fetch failed"); }, now: NOW });
  assert.deepEqual([bad.ok, bad.error, bad.items.length], [false, "연결 실패", 0]);
  let tries = 0;
  const rl = await scanSource({ ...SOURCES[0], pages: 1 }, { fetchImpl: async () => (++tries === 1 ? new Response("", { status: 429 }) : new Response(media)), now: NOW, retryWait: 0 });
  assert.deepEqual([tries, rl.ok, rl.items.length], [2, true, 21], "429 는 한 번 쉬고 다시");
});

test("API: 읽기 전용 · 1·7·30일 통계 · 일부 원천 실패에도 응답 · 캐시 15분", async () => {
  const media = await fx("media.xml");
  let calls = 0;
  const scanner = async (s) => { calls++; return s.id === "platum" ? scanSource(s, { fetchImpl: async () => new Response(media), now: NOW }) : { ...s, ok: false, status: 0, error: "시간 초과", items: [] }; };
  const h = createHandler({ scanner, now: () => NOW, gap: async () => {} });
  const res = () => { const r = { headers: {}, code: 0 }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (c) => { r.code = c; return r; }; r.json = (o) => { r.body = o; return r; }; return r; };
  const p = res(); await h({ method: "POST", query: {} }, p); assert.equal(p.code, 405);
  const r = res(); await h({ method: "GET", query: { days: "7" } }, r);
  assert.equal(r.code, 200);
  assert.match(r.headers["Cache-Control"], /s-maxage=900/);
  assert.deepEqual(Object.keys(r.body.stats), ["d1", "d7", "d30"]);
  assert.equal(r.body.sources.filter((s) => s.ok).length, 1);
  assert.ok(r.body.events.every((e) => Date.parse(e.firstAt) > NOW - 7 * 86400e3));
  assert.ok(r.body.stats.d30.events >= r.body.stats.d7.events);
  assert.ok(r.body.coverFrom && r.body.sources.find((x) => x.id === "platum").horizon, "수집 범위 공개");
  const n = calls; await h({ method: "GET", query: {} }, res()); assert.equal(calls, n, "5분 안에는 다시 수집하지 않는다");
  // 직전 성공분 재사용: 두 번째 수집에서 platum 이 막혀도 1시간 안이면 이전 글로 메운다
  let t = NOW, down = false;
  const h2 = createHandler({ scanner: async (s) => (s.id === "platum" && !down ? scanSource(s, { fetchImpl: async () => new Response(media), now: t }) : { ...s, ok: false, status: 429, items: [] }), now: () => t, gap: async () => {} });
  await h2({ method: "GET", query: {} }, res());
  down = true; t += 10 * 60e3;
  const r2 = res(); await h2({ method: "GET", query: {} }, r2);
  const pl = r2.body.sources.find((x) => x.id === "platum");
  assert.ok(pl.ok && pl.stale && pl.found > 0, "이전 수집분 표시");
  t += 61 * 60e3;
  const r3 = res(); await h2({ method: "GET", query: {} }, r3);
  assert.equal(r3.body.sources.find((x) => x.id === "platum").ok, false, "1시간이 지나면 실패 그대로");
});

test("배포 묶음·모듈 페이지에 스타트업·탐색 계층 포함", () => {
  for (const m of ["startup", "shell", "api/_startup", "api/_startup"]) assert.ok(MODULES.includes(m), m);
  assert.equal(MODULE_PAGES["startup/index.html"], "/startup/");
});
