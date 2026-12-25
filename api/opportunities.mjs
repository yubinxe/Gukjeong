// GET /api/opportunities?days=2            → 공식 게시판 감시 결과(최근 N일, 기본 2일, 최대 31일)
// GET /api/opportunities?days=7&group=정당  → 묶음만
// GET /api/opportunities?days=30&fresh=<분> → 엣지 보관분을 건너뛰고 지금 게시판을 읽은 결과
// GET /o/<id>            → /api/opportunities?share=<id> : 공고 하나의 공유 미리보기(_opportunities/share.mjs)
// POST /api/ask            → /api/opportunities?ask=1     : 기회 묻기(_opportunities/chat.mjs)
// GET /api/opportunities?days=30&stream=1  → 같은 결과를 게시판 하나 읽을 때마다 한 줄씩(NDJSON). 마지막 줄 t:"done" 이 전체
// 아침 브리핑(예약 작업)이 해외에서 열지 못하는 한국 게시판을 대신 읽는다. 서울 리전(icn1) 배치는 vercel.json.
import { SOURCES, scan, since, decode, text, fetchKo } from "./_opportunities/lib.mjs";
import { buildFeed } from "./_opportunities/feed.mjs";
import { createHandler as shareHandler } from "./_opportunities/share.mjs";
import { createHandler as askHandler } from "./_opportunities/chat.mjs";

export function createHandler({ sources = SOURCES, scanner = scan, now = () => Date.now(), gap = () => new Promise((r) => setTimeout(r, 1500)), probe = process.env.GK_PROBE === "1" } = {}) {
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
    // 같은 사이트는 1.5초 간격으로 차례로(연달아 요청하면 응답이 멈춤 · theminjoo.kr 실측), 사이트끼리는 병렬
    // 응답이 가끔 멈추는 게시판(실측 1~2초, 간헐적 무응답): 5초에 끊고 한 번 더. 함수 제한(30초) 안에서만 재시도
    const t0 = Date.now();
    const scanOnce = async (s) => {
      const r = await scanner(s, { timeout: 5000, deadline: t0 + 24000, now: now() });
      return !r.ok && r.error === "시간 초과" && Date.now() - t0 < 16000 ? scanner(s, { timeout: 5000, deadline: t0 + 24000, now: now() }) : r;
    };
    const byHost = new Map();
    for (const s of pick) { const h = new URL(s.url).host; byHost.set(h, [...(byHost.get(h) || []), s]); }
    const done = new Map();
    // ?stream=1: 게시판 하나를 다 읽을 때마다 그 결과를 한 줄(NDJSON)로 바로 내려보낸다 → 화면이 23곳을 다 기다리지 않고 도착 순으로 채운다.
    //   마지막 줄(t:"done")이 기존 응답과 같은 전체 결과다. 엣지에 보관하지 않는다(사람마다 지금 읽은 결과).
    const stream = req.query?.stream === "1" && typeof res.write === "function";
    const meta = (r) => ({ id: r.id, group: r.group, name: r.name, url: r.url, home: r.home || null, image: r.image || null, ok: r.ok, status: r.status, error: r.error, ms: r.ms, found: r.items.length });
    if (stream) {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Accel-Buffering", "no");
      res.write(`${JSON.stringify({ t: "start", total: pick.length, at: new Date(now()).toISOString() })}\n`);
    }
    await Promise.all([...byHost.values()].map(async (list) => {
      for (const [i, s] of list.entries()) {
        if (i) await gap();
        const r = await scanOnce(s);
        done.set(s, r);
        if (stream) res.write(`${JSON.stringify({ t: "src", n: done.size, total: pick.length, source: meta(r), feed: buildFeed(r.items, { now: now() }) })}\n`);
      }
    }));
    const results = pick.map((s) => done.get(s));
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
    // 기본 주소: 엣지가 60초 동안 보관하고, 그 뒤 요청은 지난 결과를 바로 주면서 뒤에서 새로 읽는다.
    // ?fresh=<분>: 화면이 '지금 읽은 결과'를 원할 때(들어올 때 자료가 90초보다 오래됐으면) — 같은 분에 들어온 사람끼리만 나눠 쓴다
    const body = {
      generatedAt: new Date(now()).toISOString(), days, region: process.env.VERCEL_REGION || null,
      sources: results.map(meta),
      items: recent, undatedHigh: undated, youth, policies, party,
      // 통합 피드: 모집·청년 지원·행사(강남·서초 생활권 포함)를 한 줄로. 순위는 화면(brief/lib.mjs)이 매긴다
      feed: buildFeed(all, { now: now() }),
    };
    if (stream) { res.end(`${JSON.stringify({ t: "done", ...body })}\n`); return; }
    res.setHeader("Cache-Control", req.query?.fresh || req.query?.t ? "public, s-maxage=60" : "public, s-maxage=60, stale-while-revalidate=86400");
    return res.status(200).json(body);
  };
}
// Vercel 함수 수 상한(배포당 12개) 때문에 공유 미리보기·기회 묻기를 이 함수 하나로 받는다
const scanH = createHandler(), shareH = shareHandler(), askH = askHandler();
export default function handler(req, res) {
  if (req.query?.share) return shareH(req, res);
  if (req.query?.ask || req.method === "POST") return askH(req, res);
  return scanH(req, res);
}
