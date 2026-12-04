// GET /api/opportunities?days=2            → 공식 게시판 감시 결과(최근 N일, 기본 2일, 최대 31일)
// GET /api/opportunities?days=7&group=정당  → 묶음만
// 아침 브리핑(예약 작업)이 해외에서 열지 못하는 한국 게시판을 대신 읽는다. 서울 리전(icn1) 배치는 vercel.json.
import { SOURCES, scan, since, decode, text, fetchKo } from "./_opportunities/lib.mjs";

export function createHandler({ sources = SOURCES, scanner = scan, now = () => Date.now(), probe = process.env.GK_PROBE === "1" } = {}) {
  return async function handler(req, res) {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "읽기 전용" }); }
    // ?probe=<게시판 id>: 파서 점검용 진단(등록된 게시판만). 운영에서는 꺼 둔다 — 환경 변수 GK_PROBE=1 일 때만
    if (probe && req.query?.probe) {
      const src = sources.find((s) => s.id === req.query.probe);
      if (!src) return res.status(404).json({ error: "등록되지 않은 게시판" });
      try {
        const r = await fetchKo(src.url);
        const html = await decode(r);
        const links = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => [text(m[2]).slice(0, 60), m[1].slice(0, 120)]).filter(([t]) => (req.query.q ? t.includes(String(req.query.q)) : t.length > 5)).slice(0, 80);
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({ v: 3, id: src.id, status: r.status, finalUrl: r.finalUrl || r.url, bytes: html.length, region: process.env.VERCEL_REGION || null, text: text(html).slice(0, 3000), links });
      } catch (e) { return res.status(200).json({ v: 3, id: src.id, error: e.name, message: String(e.message).slice(0, 200), cause: e.cause ? { code: e.cause.code, message: String(e.cause.message || '').slice(0, 300) } : null, region: process.env.VERCEL_REGION || null }); }
    }
    const days = Math.min(31, Math.max(0, Number.parseInt(req.query?.days ?? "2", 10) || 2));
    const group = typeof req.query?.group === "string" ? req.query.group : null;
    const pick = sources.filter((s) => !group || s.group === group);
    const results = await Promise.all(pick.map((s) => scanner(s)));
    const all = results.flatMap((r) => r.items);
    // 모집 공고(기존 목록): 청년 지원사업·정책·당 소식은 각자 섹션으로 따로 준다
    const board = all.filter((x) => !x.kind || x.kind === "opportunity");
    const recent = since(board, days, now()).sort((a, b) => (b.priority === "high") - (a.priority === "high") || b.date.localeCompare(a.date));
    const undated = board.filter((x) => !x.date && x.priority === "high").slice(0, 20);
    const today = new Date(now() + 9 * 3600e3).toISOString().slice(0, 10);
    // 청년 지원사업: 신청 마감이 지나지 않은 것만, 마감 가까운 순(기간을 못 읽은 것은 뒤로)
    const youth = all.filter((x) => x.kind === "youth" && !(x.period?.end && x.period.end < today))
      .sort((a, b) => (a.period?.end || "9999").localeCompare(b.period?.end || "9999"));
    const policies = all.filter((x) => x.kind === "policy");
    const party = since(all.filter((x) => x.group === "정당" && x.date), Math.max(days, 14), now()).sort((a, b) => b.date.localeCompare(a.date));
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    return res.status(200).json({
      generatedAt: new Date(now()).toISOString(), days, region: process.env.VERCEL_REGION || null,
      sources: results.map(({ items, ...r }) => ({ id: r.id, group: r.group, name: r.name, url: r.url, image: r.image || null, ok: r.ok, status: r.status, error: r.error, ms: r.ms, found: items.length })),
      items: recent, undatedHigh: undated, youth, policies, party,
    });
  };
}
export default createHandler();
