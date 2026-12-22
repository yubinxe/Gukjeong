// 민주당 섹션: 지역 판정 · 종류 · 해외 민주당 제외 · 사건 묶기 · API · 보고용 글. 기사와 인명은 모두 가상이다.
import test from "node:test";
import assert from "node:assert/strict";
import { SIDO, sidoOf, sidoOfOrg, areaMatcher } from "../party/regions.mjs";
import { isParty, RIVAL, kindOf, CENTRAL, METRO, areaSources } from "../api/_party/lib.mjs";
import { toEvents, isCaption, mergeByWords, createReader, cleanOutlet } from "../api/_watch/lib.mjs";
import { createHandler } from "../api/_party/handler.mjs";
import { memo, dayLabel, ago, safeUrl, topOf, row, shortfall } from "../desk/desk.mjs";

const NOW = Date.parse("2026-12-22T08:00:00Z"), at = (h) => new Date(NOW - h * 3600e3).toISOString();

test("광역 판정: 낱말 속 지역 이름에 속지 않고, 시도당 이름을 우선한다", () => {
  assert.equal(SIDO.length, 16);
  assert.deepEqual(sidoOf("경기 침체에 민주당 대책 촉구"), []);
  assert.deepEqual(sidoOf("민주당, 경기 광주시 현안 간담회"), ["gyeonggi"]);
  assert.deepEqual(sidoOf("민주당 광주시당 개편"), ["jngj"]);
  assert.deepEqual(sidoOfOrg("국책은행 서울 잔류하면...민주당 부산 \"재검토 촉구\""), ["busan"]);
  assert.deepEqual(sidoOfOrg("민주당 인천시당 청년위원회 출범"), ["incheon"]);
});
test("지역 판정: 여러 곳에 있는 이름은 시도 이름이 함께 있어야 한다", () => {
  const seo = areaMatcher("busan", "서구"), gm = areaMatcher("gyeonggi", "수원시");
  assert.equal(seo("부산 서구 주민 간담회"), true);
  assert.equal(seo("대전 서구 주민 간담회"), false);
  assert.equal(gm("수원시의회 정례회 마무리"), true);
  assert.equal(areaMatcher("gyeonggi", "서구"), null);
});
test("당 판정: 해외 민주당은 빼고, 다른 당이 주어인 글은 시도당 소식에서 뺀다", () => {
  assert.equal(isParty("미국 민주당 상원 원내대표 회견"), false);
  assert.equal(isParty("민주당 경기도당 TF 출범"), true);
  assert.equal(RIVAL.test("국힘 경기도당 \"민주당 책임\""), true);
  assert.equal(RIVAL.test("민주당 \"국힘 책임\""), false);
  for (const t of ["가나다 조국혁신당 충남도당위원장 \"완성\"", "진보 전북도당, 이전 몫 보장 촉구", "[속보] 국민의힘 부산시당 논평"]) assert.equal(RIVAL.test(t), true, t);
  for (const t of ["민주당 전북도당, 진보당 전북도당과 정책 협약", "민주당 경남도당 TF 출범", "여성 권익 진보한 한 해, 민주당 경기도당 토론회"]) assert.equal(RIVAL.test(t), false, t);
});
test("종류: 정책은 인용부호만으로 공방이 되지 않는다", () => {
  assert.equal(kindOf("민주당 경기도당 '재정혁신 TF' 가동…지방재정분권 속도 낸다"), "policy");
  assert.equal(kindOf("민주당 가나다 지역위원장 임명"), "org");
  assert.equal(kindOf("민주당 대변인 \"규탄\""), "spar");
  assert.equal(kindOf("민주당 의원 '올해의 의원상' 수상"), "etc");
});
test("사진 설명은 빼고, 표현이 다른 같은 사안은 한 건으로, 꼬리에 붙은 매체 이름은 뗀다", () => {
  for (const t of ["발언하는 가나다 민주당 원내대표", "[포토] 민주당 최고위", "회의 참석 후 기념촬영"]) assert.equal(isCaption(t), true, t);
  assert.deepEqual([cleanOutlet("https://www.example.invalid/"), cleanOutlet("가상일보|나상보")], ["example.invalid", "가상일보"]);
  assert.equal(isCaption("민주당 가나다 원내대표 \"예산 처리\""), false);
  const mk = (title, outlet, h) => ({ title, outlet, link: `https://example.invalid/${encodeURIComponent(outlet)}`, at: at(h) });
  const ev = toEvents([mk("가나다 의원, 철도망 예산 증액 공식 제안:가상일보", "가상일보", 3), mk("철도망 예산 증액 제안한 가나다 의원 왜", "나상신문", 2), mk("도서관 새 단장", "다상뉴스", 2)]);
  assert.equal(ev.length, 2);
  const e = ev.find((x) => x.outlets.length === 2);
  assert.equal(e.count, 2); assert.doesNotMatch(e.title, /가상일보$/);
  assert.equal(mergeByWords([{ title: "예산 심사 시작", count: 1, outlets: ["a"], related: [], firstAt: at(2), lastAt: at(2) }, { title: "예산 심사 종료", count: 1, outlets: ["b"], related: [], firstAt: at(1), lastAt: at(1) }]).length, 2, "두 낱말만 같으면 합치지 않는다");
});

const res = () => ({ h: {}, code: 200, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const reader = (items) => async (src) => src.map((s) => ({ ...s, ok: true, status: 200, items: items(s) }));
test("API: 중앙+광역 한눈에 · 시도당 · 지역(의원 이름) · 잘못된 요청", async () => {
  const items = (s) => s.group === "당 공식" ? [{ title: `${s.name} 가상 글`, link: "https://example.invalid/o", at: at(5) }]
    : [{ title: "민주당 경기도당 가상 정책 발표", link: "https://example.invalid/1", at: at(2), outlet: "가상일보" }, { title: "국힘 경기도당 가상 논평", link: "https://example.invalid/2", at: at(2), outlet: "가상일보" }, { title: "수원시 가상 예산 확정", link: "https://example.invalid/3", at: at(3), outlet: "가상일보" }, { title: "홍길동 의원 가상 법안 발의", link: "https://example.invalid/4", at: at(4), outlet: "나상신문" }];
  const h = createHandler({ readAll: reader(items), now: () => NOW });
  const get = async (query) => { const r = res(); await h({ method: "GET", query }, r); return r; };
  const o = (await get({})).body;
  assert.equal(o.sources.length, CENTRAL.length + METRO.length);
  assert.equal(o.metro.length, 16);
  assert.equal(o.metro.find((m) => m.id === "gyeonggi").week, 1);
  assert.equal(o.metro.find((m) => m.id === "jeju").top, null);
  const m = (await get({ sido: "gyeonggi" })).body;
  assert.deepEqual(m.events.map((e) => e.title), ["민주당 경기도당 가상 정책 발표"]);
  const l = (await get({ sido: "gyeonggi", area: "수원시", member: "홍길동" })).body;
  assert.equal(l.events.find((e) => e.member).title, "홍길동 의원 가상 법안 발의");
  assert.equal(l.events.find((e) => /수원시/.test(e.title)).party, false);
  for (const q of [{ sido: "없음" }, { sido: "gyeonggi", area: "서구" }, { sido: "gyeonggi", area: "수원시", member: "a\" OR b" }]) assert.equal((await get(q)).code, 400);
  const p = res(); await h({ method: "POST" }, p); assert.equal(p.code, 405);
});
test("API: 원천이 모두 막히면 짧게만 보관한다", async () => {
  const h = createHandler({ readAll: async (s) => s.map((x) => ({ ...x, ok: false, status: 503, error: "응답 503", items: [] })), now: () => NOW }), r = res();
  await h({ method: "GET", query: {} }, r);
  assert.equal(r.h["Cache-Control"], "public, s-maxage=30");
  assert.equal(r.body.central.total, 0);
});
test("지역 검색어에 의원 이름이 들어간다", () => {
  const u = areaSources("gyeonggi", "수원시", "홍길동");
  assert.equal(u.length, 3); assert.ok(decodeURIComponent(u[0].url).includes('"홍길동"'));
});
test("보고용 글: 제목·매체·시각만 옮기고 묶음별로 번호를 매긴다", () => {
  const t = memo([{ title: "가상 제목", src: "가상일보 외 2곳", at: at(1), group: "주요 보도", link: "https://example.invalid/1" }, { title: "가상 논평", src: "논평", at: at(30), day: true, group: "당 공식 발표", link: "https://example.invalid/2" }], { title: "가상 동향", at: NOW });
  assert.equal(t.split("\n")[0], "[가상 동향] 2026. 12. 22. 17:00 기준");
  assert.match(t, /■ 주요 보도\n1\. 가상 제목\n {3}- 가상일보 외 2곳 · 12\.22 16:00/);
  assert.match(t, /■ 당 공식 발표\n1\. 가상 논평\n {3}- 논평 · 12\.21\n/);
  assert.doesNotMatch(t, /https/);
  assert.match(memo([{ title: "x", src: "y", link: "https://example.invalid/1" }], { links: true }), /example\.invalid/);
});
test("화면 부품: 날짜 이름표 · 주소 거르기 · 따옴표가 든 제목", () => {
  assert.equal(dayLabel(at(1), NOW), "오늘"); assert.equal(dayLabel(at(20), NOW), "어제"); assert.equal(ago(at(2), NOW), "2시간 전");
  assert.equal(safeUrl("javascript:alert(1)"), "#");
  const e = { title: `"가" <b>'나'`, link: "https://example.invalid/", outlet: "가상일보", outlets: ["가상일보"], lastAt: at(1), count: 1, related: [] };
  const h = row(e, { now: NOW }); assert.doesNotMatch(h, /<b>'나'/); assert.match(h, /data-pick="\{&quot;title/);
  assert.equal(topOf([{ ...e, title: "하나" }, { ...e, title: "셋", outlets: ["a", "b", "c"] }], 1, NOW)[0].title, "셋");
});
test("수집: 같은 곳에는 차례로 묻는다", async () => {
  let now = 0, peak = 0;
  const readAll = createReader({ gap: async () => {}, reader: async (s) => { now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r, 5)); now--; return { ...s, ok: true, status: 200, items: [] }; } });
  await readAll([1, 2, 3].map((i) => ({ id: `x${i}`, url: `https://example.invalid/${i}` })));
  assert.equal(peak, 1);
});
test("수집: 몰려서 막힌 곳(429)은 쉬었다가 한 번 더 묻는다", async () => {
  const n = {}, readAll = createReader({ gap: async () => {}, cool: async () => {}, reader: async (s) => { n[s.id] = (n[s.id] || 0) + 1; const ok = s.id !== "b" || n.b > 1; return { ...s, ok, status: ok ? 200 : 429, items: [] }; } });
  const r = await readAll(["a", "b"].map((id) => ({ id, url: `https://example.invalid/${id}` })));
  assert.deepEqual([r.map((x) => x.ok), n], [[true, true], { a: 1, b: 2 }]);
});
test("광역: 검색이 막힌 지역은 0건이 아니라 확인하지 못함으로, 짧게만 보관하고 알린다", async () => {
  const readAll = async (src) => src.map((s) => { const ok = !s.sidos?.includes("busan"); return { ...s, ok, status: ok ? 200 : 429, items: [] }; });
  const r = res(); await createHandler({ readAll, now: () => NOW })({ method: "GET", query: {} }, r);
  assert.deepEqual(r.body.metro.filter((m) => m.missed).map((m) => m.id).sort(), ["busan", "gyeongnam", "ulsan"]);
  assert.equal(r.h["Cache-Control"], "public, s-maxage=120");
  assert.match(shortfall(r.body), /1곳이 막혀/); assert.equal(shortfall({ sources: [{ ok: true }] }), "");
});
