// GET /api/party                                   → 중앙(당 공식 게시판 · 지도부 · 정책 · 여성·청년위원회) + 광역 16곳 한눈에
// GET /api/party?sido=gyeonggi                      → 한 시도당 자세히(누리집 최근 글 · 시도당 보도 30일)
// GET /api/party?sido=gyeonggi&area=수원시&member=홍길동 → 한 지역(시군구) + 의원 이름(선택) 보도 30일
// 서울 리전(icn1) — 당 누리집이 해외 접속을 막는다(vercel.json). 요청마다 수집하지 않도록 CDN 10분 보관.
import { createReader, createMemo, sourceMeta, toEvents, byTime, byWeight, within } from "./_watch/lib.mjs";
import { CENTRAL, METRO, SIDO, sidoById, sidoOf, sidoOfOrg, sidoSources, areaSources, areaMatcher, isParty, kindOf, isWomenYouth, RIVAL } from "./_party/lib.mjs";

const NAME = /^[가-힣]{2,5}$/; // 의원 이름: 한글 2–5자만(검색어로 그대로 들어가므로)
const official = (rs, n = 12) => rs.filter((r) => r.group === "당 공식").flatMap((r) => r.items.map((x) => ({ board: r.id, boardName: r.name, title: x.title, link: x.link, at: x.at })))
  .filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at)).filter((x, i, l) => l.findIndex((y) => y.title === x.title) === i).filter((x, i, l) => l.filter((y, j) => j < i && y.board === x.board).length < n);
const label = (t) => (isParty(t) ? { kind: kindOf(t), wy: isWomenYouth(t) } : null);

export function createHandler({ readAll, now = () => Date.now(), ttl = 5 * 60e3 } = {}) {
  readAll ||= createReader({ now });
  const memo = createMemo(ttl, now);
  const news = (rs) => rs.filter((r) => r.group !== "당 공식").flatMap((r) => r.items);

  async function overview() {
    const t = now(), rs = await readAll([...CENTRAL, ...METRO]);
    const c = rs.slice(0, CENTRAL.length), m = rs.slice(CENTRAL.length);
    // 여성·청년위원회 검색은 14일치라 '지금' 목록에 섞지 않고 따로
    const cn = toEvents(news(c.filter((r) => r.id !== "gn-wy")), label);
    const wy = toEvents(news(c), (x) => (isParty(x) && isWomenYouth(x) ? { kind: kindOf(x) } : null)).sort(byTime).slice(0, 12);
    const me = toEvents(news(m), (x) => { const s = sidoOfOrg(x); return isParty(x) && !RIVAL.test(x) && s.length ? { kind: kindOf(x), sido: s } : null; });
    // 그 지역 검색이 막혔으면 건수를 믿을 수 없다 — 0건과 구별해 알린다
    const shut = new Set(METRO.flatMap((x, i) => (m[i].ok || m[i].stale ? [] : x.sidos)));
    const metro = SIDO.map((s) => {
      const list = me.filter((e) => e.sido.includes(s.id));
      return { id: s.id, name: s.name, org: s.org, site: s.site, week: list.filter((e) => within(e, 168, t)).length, n: list.length, missed: shut.has(s.id), top: [...list].sort(byWeight(t))[0] || null };
    });
    return {
      level: "overview", generatedAt: new Date(t).toISOString(), region: process.env.VERCEL_REGION || null,
      sources: rs.map(sourceMeta),
      central: {
        day: cn.filter((e) => within(e, 24, t)).length, total: cn.length,
        top: [...cn].filter((e) => within(e, 48, t)).sort(byWeight(t)).slice(0, 5),
        events: [...cn].sort(byTime).slice(0, 150), official: official(c, 10), wy,
      },
      metro,
    };
  }
  async function one(s, area, member) {
    const t = now(), rs = await readAll(area ? areaSources(s.id, area, member) : sidoSources(s.id));
    let events;
    if (area) {
      const hit = areaMatcher(s.id, area);
      // 의원 이름이 제목에 있으면 지역 이름이 없어도 그 지역 소식으로. 정당 표기가 없는 지역 현안은 local 로 구분
      events = toEvents(news(rs), (x) => {
        const me = !!member && x.includes(member), here = hit(x);
        return me || here ? { kind: kindOf(x), member: me, party: me || (isParty(x) && !RIVAL.test(x)) } : null;
      }, { common: [area.replace(/(시|군|구)$/, ""), area, ...(member ? [member] : [])] });
    } else events = toEvents(news(rs), (x) => (isParty(x) && !RIVAL.test(x) && sidoOf(x).includes(s.id) ? { kind: kindOf(x), wy: isWomenYouth(x) } : null));
    return {
      level: area ? "local" : "metro", generatedAt: new Date(t).toISOString(), region: process.env.VERCEL_REGION || null,
      sido: { id: s.id, name: s.name, org: s.org, site: s.site }, area: area || null, member: member || null,
      sources: rs.map(sourceMeta), official: official(rs, 10),
      day: events.filter((e) => within(e, 24, t)).length, week: events.filter((e) => within(e, 168, t)).length, total: events.length,
      top: [...events].filter((e) => within(e, 168, t) && (!area || e.party)).sort(byWeight(t)).slice(0, 3),
      events: events.sort(byTime).slice(0, 120),
    };
  }
  return async function handler(req, res) {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "읽기 전용" }); }
    const q = req.query || {};
    let body;
    if (q.sido) {
      const s = sidoById(String(q.sido));
      const area = q.area ? String(q.area) : null, member = area && q.member ? String(q.member) : null;
      if (!s || (area && !s.areas.includes(area)) || (member && !NAME.test(member))) return res.status(400).json({ error: "지역을 확인해 주세요" });
      body = await memo(`${s.id}|${area || ""}|${member || ""}`, () => one(s, area, member));
    } else body = await memo("overview", overview);
    // 일부라도 막힌 결과는 오래 보관하지 않는다
    res.setHeader("Cache-Control", body.sources.every((x) => x.ok) ? "public, s-maxage=600, stale-while-revalidate=3600" : body.sources.some((x) => x.ok) ? "public, s-maxage=120" : "public, s-maxage=30");
    return res.status(200).json(body);
  };
}
export default createHandler();
