// GET /api/agenda → 여성·청년 현안: 쟁점 8개별 보도(7일) · 국회 입법예고 · 부처 보도자료
// 서울 리전(icn1). 요청마다 수집하지 않도록 CDN 10분 보관.
import { createReader, createMemo, sourceMeta, toEvents, byTime, byWeight, within } from "./_watch/lib.mjs";
import { fetchKo, decode } from "./_opportunities/lib.mjs";
import { TOPICS, NEWS, GOV, BILLS, topicsOf, topicById, lawTopics, isNoise, parseBills } from "./_agenda/lib.mjs";

// 입법예고 목록은 여러 쪽 — 같은 사이트이므로 차례로, 정해진 시간 안에서만
export async function readBills({ fetchImpl = fetch, pages = 12, budget = 14000 } = {}) {
  const t0 = Date.now(), seen = new Set(), items = [];
  let ok = false, status = 0, error = null, read = 0;
  for (let p = 1; p <= pages && Date.now() - t0 < budget - 1500; p++) {
    try {
      const r = await fetchKo(`${BILLS.url}?pageIndex=${p}`, { fetchImpl, timeout: Math.min(7000, budget - (Date.now() - t0)) });
      status = r.status;
      if (!r.ok) break;
      const fresh = parseBills(await decode(r)).filter((x) => !seen.has(x.link));
      ok = true; read = p;
      if (!fresh.length) break;              // 마지막 쪽이거나 쪽 이동이 먹지 않는 경우
      for (const x of fresh) { seen.add(x.link); items.push(x); }
    } catch (e) { error = e.name === "TimeoutError" ? "시간 초과" : "연결 실패"; break; }
  }
  return { ...BILLS, ok, status, error: ok ? null : error, pages: read, items };
}

export function createHandler({ readAll, bills = readBills, now = () => Date.now(), ttl = 5 * 60e3 } = {}) {
  readAll ||= createReader({ now });
  const memo = createMemo(ttl, now);
  async function collect() {
    const t = now();
    const [rs, bl] = await Promise.all([readAll([...NEWS, ...GOV]), bills()]);
    const events = toEvents(rs.filter((r) => r.group === "언론 검색").flatMap((r) => r.items), (x) => {
      if (isNoise(x)) return null;
      const topics = topicsOf(x);
      return topics.length ? { topics, kind: topics[0] } : null;
    });
    const press = rs.filter((r) => r.group === "부처").flatMap((r) => r.items.map((x) => ({ dept: r.name, title: x.title, link: x.link, at: x.at, topics: topicsOf(x.title), all: r.id === "mogef" })))
      .filter((x) => x.at && (x.all || x.topics.length) && Date.parse(x.at) > t - 30 * 86400e3)
      .sort((a, b) => b.at.localeCompare(a.at)).filter((x, i, l) => l.findIndex((y) => y.title === x.title) === i).slice(0, 24).map(({ all, ...x }) => x);
    const law = bl.items.map((x) => ({ ...x, topics: lawTopics(x.title) })).filter((x) => x.topics.length);
    const side = (s) => events.filter((e) => e.topics.some((id) => topicById(id).side === s));
    return {
      generatedAt: new Date(t).toISOString(), region: process.env.VERCEL_REGION || null,
      sources: [...rs.map(sourceMeta), sourceMeta(bl)],
      topics: TOPICS.map(({ id, side: s, label, note }) => {
        const list = events.filter((e) => e.topics.includes(id));
        return { id, side: s, label, note, day: list.filter((e) => within(e, 24, t)).length, n: list.length, bills: law.filter((x) => x.topics.includes(id)).length, top: [...list].sort(byWeight(t)).slice(0, 3) };
      }),
      count: { women: side("women").length, youth: side("youth").length, day: events.filter((e) => within(e, 24, t)).length, all: events.length },
      events: events.sort(byTime).slice(0, 240), press, bills: law.slice(0, 60), billsRead: bl.items.length,
    };
  }
  return async function handler(req, res) {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "읽기 전용" }); }
    const body = await memo("all", collect);
    res.setHeader("Cache-Control", body.sources.some((x) => x.ok) ? "public, s-maxage=600, stale-while-revalidate=3600" : "public, s-maxage=30");
    return res.status(200).json(body);
  };
}
export default createHandler();
