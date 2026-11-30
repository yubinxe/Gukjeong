// GET /api/opportunities?days=2            → 공식 게시판 감시 결과(최근 N일, 기본 2일, 최대 14일)
// GET /api/opportunities?days=7&group=정당  → 묶음만
// 아침 브리핑(예약 작업)이 해외에서 열지 못하는 한국 게시판을 대신 읽는다. 서울 리전(icn1) 배치는 vercel.json.
import { SOURCES, scan, since, decode, text } from "./_opportunities/lib.mjs";

export function createHandler({ sources = SOURCES, scanner = scan, now = () => Date.now() } = {}) {
  return async function handler(req, res) {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "읽기 전용" }); }
    // ?probe=<게시판 id>: 등록된 게시판만, 읽힌 글자와 링크 표본(파서 점검용 — 임의 주소는 받지 않는다)
    if (req.query?.probe) {
      const src = sources.find((s) => s.id === req.query.probe);
      if (!src) return res.status(404).json({ error: "등록되지 않은 게시판" });
      try {
        const r = await fetch(src.url, { headers: { "user-agent": "gukjeong-sanghwangpan-watch/1.0 (+https://gukjeong-hannune.vercel.app/)" }, redirect: "follow", signal: AbortSignal.timeout(9000) });
        const html = await decode(r);
        const links = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => [text(m[2]).slice(0, 60), m[1].slice(0, 120)]).filter(([t]) => t.length > 5).slice(0, 80);
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({ id: src.id, status: r.status, finalUrl: r.url, bytes: html.length, region: process.env.VERCEL_REGION || null, text: text(html).slice(0, 3000), links });
      } catch (e) { return res.status(200).json({ id: src.id, error: e.name, message: String(e.message).slice(0, 200), cause: e.cause ? { code: e.cause.code, message: String(e.cause.message || '').slice(0, 300) } : null, region: process.env.VERCEL_REGION || null }); }
    }
    const days = Math.min(14, Math.max(0, Number.parseInt(req.query?.days ?? "2", 10) || 2));
    const group = typeof req.query?.group === "string" ? req.query.group : null;
    const pick = sources.filter((s) => !group || s.group === group);
    const results = await Promise.all(pick.map((s) => scanner(s)));
    const all = results.flatMap((r) => r.items);
    const recent = since(all, days, now()).sort((a, b) => (b.priority === "high") - (a.priority === "high") || b.date.localeCompare(a.date));
    const undated = all.filter((x) => !x.date && x.priority === "high").slice(0, 20);
    res.setHeader("Cache-Control", "public, s-maxage=1200, stale-while-revalidate=3600");
    return res.status(200).json({
      generatedAt: new Date(now()).toISOString(), days, region: process.env.VERCEL_REGION || null,
      sources: results.map(({ items, ...r }) => ({ id: r.id, group: r.group, name: r.name, url: r.url, ok: r.ok, status: r.status, error: r.error, ms: r.ms, found: items.length })),
      items: recent, undatedHigh: undated,
    });
  };
}
export default createHandler();
