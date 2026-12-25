// GET /o/<id>  (→ /api/opportunities?share=<id>, vercel.json rewrites — 함수 수 상한 때문에 한 함수에 합침) — 공고 하나의 공유 주소
// 카카오톡·메시지·슬랙에 링크를 붙이면 미리보기가 그 공고의 포스터·제목·마감·요지로 뜬다.
// 사람이 열면 브리핑 화면으로 넘어가 그 공고의 상세 시트가 열린다(/brief/#o=<id>).
// 자료는 브리핑과 같은 /api/opportunities(엣지 보관분)에서 찾는다 — 게시판을 새로 읽지 않으므로 빠르다.
const SITE = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "gukjeong-hannune.vercel.app"}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}(${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;
const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const left = (d, today) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);

// 미리보기 문장: 마감 · 일시 · 장소 · 요지(공고문에 적힌 것만)
export function describe(x, now = Date.now()) {
  const today = kst(now), bits = [];
  if (x.period?.end) { const n = left(x.period.end, today); bits.push(`${n <= 0 ? "오늘 마감" : `D-${n}`} · 신청 ~${md(x.period.end)}`); }
  else if (x.when?.start) bits.push(x.when.end && x.when.end !== x.when.start ? `${md(x.when.start)}–${md(x.when.end)}` : md(x.when.start));
  if (x.place) bits.push(x.place);
  const what = x.points?.find?.(([k]) => k === "무엇")?.[1] || (x.gist ? String(x.gist).replace(x.title, "").trim() : "") || x.target || "";
  const head = bits.join(" · ");
  return [head, what].filter(Boolean).join(" — ").slice(0, 150) || `${x.org || x.sourceName || ""} 공고`;
}

export function page(x, id, now = Date.now()) {
  const url = `${SITE}/o/${encodeURIComponent(id)}`;
  const to = x ? `/brief/#o=${encodeURIComponent(id)}` : "/brief/";
  const title = x ? `${x.title}` : "브리핑 — 지금 잡을 기회";
  const desc = x ? describe(x, now) : "부동산 · AI·디지털 · 정책·참여 · 청년 — 공식 게시판 23곳에서 지금 열린 기회를 마감 순으로.";
  const img = x?.image && /^https?:\/\//.test(x.image) ? x.image : `${SITE}/og/brief.png`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · 국정 상황판</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="국정 상황판 · 브리핑">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
${img.endsWith("/og/brief.png") ? '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' : ""}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#efe9dc;color:#1d241f;font:16px/1.6 "Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif}main{max-width:520px;padding:32px 24px}a{color:#1f3a2e;font-weight:600}</style>
<script>location.replace(${JSON.stringify(to)})</script>
</head><body><main><p>${esc(title)}</p><p><a href="${esc(to)}">브리핑에서 보기 →</a>${x?.url ? ` · <a href="${esc(x.url)}" rel="noopener noreferrer">원문</a>` : ""}</p></main></body></html>`;
}

export function createHandler({ fetchImpl = fetch, now = () => Date.now() } = {}) {
  return async function handler(req, res) {
    const id = String(req.query?.share || req.query?.id || "").toLowerCase();
    let x = null;
    if (/^[0-9a-z]{1,8}$/.test(id)) {
      try {
        const r = await fetchImpl(`${SITE}/api/opportunities?days=30`, { signal: AbortSignal.timeout(8000) });
        if (r.ok) x = ((await r.json()).feed || []).find((f) => f.id === id) || null;
      } catch { /* 자료를 못 받으면 브리핑 일반 미리보기로 */ }
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    // 미리보기 수집기가 여러 번 와도 빠르게: 5분 보관, 그 뒤엔 지난 것을 주며 뒤에서 새로
    res.setHeader("Cache-Control", x ? "public, s-maxage=300, stale-while-revalidate=86400" : "public, s-maxage=60");
    res.statusCode = 200;
    res.end(page(x, id, now()));
  };
}
