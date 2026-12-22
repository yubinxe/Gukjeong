// GET /api/startup            → 최근 30일 창업 생태계 사건(투자·상장·인수·펀드·정책·구조조정·해외·생태계) + 1·7·30일 통계
// GET /api/startup?days=7     → 사건 목록을 7일로 줄여서(통계는 늘 1·7·30일 모두)
// 서울 리전(icn1) — 공식 기관 게시판 일부가 해외 접속을 막는다(vercel.json). 페이지 요청마다 수집하지 않도록 CDN 15분 보관.
import { SOURCES, scanSource, cluster, stats } from "./_startup/lib.mjs";

const MAX_EVENTS = 900; // 30일 사건 전부(통계와 목록이 같은 모집단이어야 한다)
export function createHandler({ sources = SOURCES, scanner = scanSource, now = () => Date.now(), gap = () => new Promise((r) => setTimeout(r, 800)) } = {}) {
  let memo = null, inflight = null;
  const lastGood = new Map(); // 원천이 잠깐 막히면(429 등) 1시간 안의 마지막 성공분으로 메운다 — 화면엔 '이전 수집'으로 표시
  const KEEP = 60 * 60e3;
  async function collect() {
    const t = now();
    if (memo && t - memo.at < 5 * 60e3) return memo.value;
    inflight ??= (async () => {
      // 같은 호스트(구글 뉴스 검색 4건)는 차례로, 호스트끼리는 병렬
      const byHost = new Map();
      for (const s of sources) { const h = new URL(s.url).host; byHost.set(h, [...(byHost.get(h) || []), s]); }
      const done = new Map();
      await Promise.all([...byHost.values()].map(async (list) => { for (const [i, s] of list.entries()) { if (i) await gap(); done.set(s, await scanner(s, { timeout: s.pages ? 12000 : 6000, now: t })); } }));
      const results = sources.map((s) => {
        const r = done.get(s), prev = lastGood.get(s.id);
        if (r.ok) { lastGood.set(s.id, { at: t, r }); return r; }
        return prev && t - prev.at < KEEP ? { ...prev.r, status: r.status, error: r.error, ms: r.ms, stale: new Date(prev.at).toISOString() } : r;
      });
      const cut = t - 30 * 86400e3;
      // 날짜가 없는 글(공식 게시판 일부)은 통계에서 빼고 목록에만 둔다
      const items = results.flatMap((r) => r.items).filter((x) => !x.at || Date.parse(x.at) > cut);
      const seen = new Set(), uniq = [];
      for (const x of items) { const k = x.link.replace(/[?#].*$/, "") + "|" + x.title; if (!seen.has(k)) { seen.add(k); uniq.push(x); } }
      const events = cluster(uniq.filter((x) => x.at)).sort((a, b) => (b.lastAt || "").localeCompare(a.lastAt || ""));
      const undated = uniq.filter((x) => !x.at).slice(0, 30);
      // 가장 짧게 닿는 원천의 범위가 전체 범위(그보다 이른 기간은 일부 원천만 집계됨)
      const hz = results.filter((r) => r.ok && r.horizon).map((r) => r.horizon);
      const coverFrom = hz.length ? Math.max(...hz) : null;
      const value = {
        generatedAt: new Date(t).toISOString(), region: process.env.VERCEL_REGION || null,
        sources: results.map(({ items: list, ...r }) => ({ id: r.id, group: r.group, name: r.name, url: r.url, ok: r.ok, status: r.status, error: r.error || null, ms: r.ms, found: list.length, horizon: r.horizon ? new Date(r.horizon).toISOString() : null, stale: r.stale || null })),
        coverFrom: coverFrom ? new Date(coverFrom).toISOString() : null,
        stats: Object.fromEntries([1, 7, 30].map((d) => [`d${d}`, stats(events, { days: d, now: t, coverFrom })])),
        events: events.slice(0, MAX_EVENTS).map(({ summary, source, group, ...e }) => e), undated,
      };
      memo = { at: t, value };
      return value;
    })().finally(() => { inflight = null; });
    return inflight;
  }
  return async function handler(req, res) {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "읽기 전용" }); }
    const days = Math.min(30, Math.max(1, Number.parseInt(req.query?.days ?? "30", 10) || 30));
    const v = await collect();
    const cut = Date.parse(v.generatedAt) - days * 86400e3;
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
    return res.status(200).json({ ...v, days, events: v.events.filter((e) => Date.parse(e.firstAt) > cut) });
  };
}
export default createHandler();
