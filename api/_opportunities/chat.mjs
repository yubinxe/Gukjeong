// POST /api/ask (→ /api/opportunities?ask=1, vercel.json rewrites — Vercel 함수 수 상한 때문에 한 함수에 합침)  { messages: [{role, content}] }  → text/event-stream
//   event: meta   { ai, at, total, items: [{n, id, title, url, image, dday, when, org}] }  답의 [O번호]를 화면 카드와 잇는 표
//   event: delta  { t }                         답 조각
//   event: done   { cited, stop }               답에 나온 O번호
//   event: error  { message }
// 브리핑이 수집한 공고(/api/opportunities 엣지 보관분)만 근거로 답한다. AI 키가 없으면 공고 찾기 결과로 바로 답한다.
import { ASK_SYSTEM, digest, fallbackAnswer, retrieve } from "./ask.mjs";
import { FALLBACK_BETA, clientIp, config, getClaude, normalizeMessages, rateLimit, readJson, sameOrigin } from "../briefing/_lib.mjs";

// 요청 헤더로 원천 주소를 만들지 않는다(위조된 Host 로 다른 서버의 글을 모델에 먹이지 않게)
const SITE = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "gukjeong-hannune.vercel.app"}`;
let memo = null, inflight = null;
export async function getFeed({ fetchImpl = fetch, now = Date.now } = {}) {
  if (memo && now() - memo.at < 90e3) return memo.value;
  inflight ??= (async () => {
    try {
      const r = await fetchImpl(`${SITE}/api/opportunities?days=30`, { signal: AbortSignal.timeout(20000), headers: { accept: "application/json" } });
      if (!r.ok) throw new Error(`원천 응답 ${r.status}`);
      const d = await r.json();
      memo = { at: now(), value: { feed: d.feed || [], generatedAt: d.generatedAt } };
      return memo.value;
    } catch (e) { if (memo) return memo.value; throw e; } finally { inflight = null; }
  })();
  return inflight;
}
export function resetFeed() { memo = inflight = null; }

// '그중 무료만'처럼 앞 질문을 잇는 말이면 앞 질문과 합쳐 찾는다
export function questionOf(messages) {
  const users = messages.filter((m) => m.role === "user").map((m) => m.content);
  const last = users[users.length - 1] || "";
  return /^(그\s*중|그중|거기서|이\s*중|이중|그\s*가운데|그럼|그러면|그거|그것)/.test(last.trim()) && users.length > 1 ? `${users[users.length - 2]} ${last}` : last;
}
const cites = (t) => [...new Set((String(t).match(/\[O\d+\]/g) || []).map((s) => s.slice(1, -1)))];

export function createHandler({ feedOf = getFeed, claude = getClaude, cfg = config(), now = Date.now } = {}) {
  return async function handler(req, res) {
    if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "POST 만 받습니다" }); }
    if (!sameOrigin(req)) return res.status(403).json({ error: "이 사이트 안에서만 쓸 수 있습니다" });
    const rl = rateLimit(`ask:${clientIp(req)}`, cfg.chatPer5Min);
    if (!rl.ok) { res.setHeader("Retry-After", String(rl.retryAfter)); return res.status(429).json({ error: "질문이 너무 잦습니다. 잠시 뒤에 다시 물어봐 주세요.", retryAfter: rl.retryAfter }); }
    let body;
    try { body = await readJson(req); } catch { return res.status(400).json({ error: "요청 형식이 올바르지 않습니다" }); }
    const norm = normalizeMessages(body?.messages);
    if (norm.error) return res.status(400).json({ error: norm.error });
    let src;
    try { src = await feedOf(); } catch { return res.status(502).json({ error: "수집한 공고를 불러오지 못했습니다" }); }

    const t = now(), dg = digest(src.feed, t);
    const byKey = new Map(dg.rows.map(({ x, n }) => [x.id || x.title, n]));
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send("meta", {
      ai: cfg.ai, at: src.generatedAt, total: dg.rows.length,
      items: dg.rows.map(({ x, n }) => ({ n, id: x.id || null, title: x.title, url: x.url, image: x.image || null, dday: x.s?.dl ? (x.s.dl.kind === "apply" ? (x.s.dl.left === 0 ? "오늘 마감" : `D-${x.s.dl.left}`) : x.s.dl.kind === "ongoing" ? "진행 중" : x.s.dl.left === 0 ? "오늘" : `${x.s.dl.left}일 뒤`) : null, when: x.period?.end ? `신청 ~${x.period.end.slice(5).replace("-", ".")}` : x.when?.start ? x.when.start.slice(5).replace("-", ".") : null, org: x.org || x.sourceName, place: x.place || null })),
    });

    const messages = norm.messages;
    if (!cfg.ai) {
      const text = fallbackAnswer(retrieve(src.feed, questionOf(messages), t), byKey);
      send("delta", { t: text });
      send("done", { cited: cites(text), stop: "fallback" });
      return res.end();
    }
    const ac = new AbortController();
    res.on?.("close", () => { if (!res.writableEnded) ac.abort(); });
    let text = "";
    try {
      const stream = (await claude()).beta.messages.stream({
        model: cfg.model,
        max_tokens: 8000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: cfg.chatEffort },
        // 지침(고정) → 수집한 공고(판 단위로 같음, 캐시 지점) → 대화. 질문마다 바뀌는 것은 뒤에 둔다
        system: [
          { type: "text", text: ASK_SYSTEM },
          { type: "text", text: `[수집한 공고]\n${dg.text}`, cache_control: { type: "ephemeral" } },
        ],
        messages,
      }, { signal: ac.signal });
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { text += ev.delta.text; send("delta", { t: ev.delta.text }); }
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === "refusal") { send("error", { message: "이 질문에는 답할 수 없습니다. 공고에 관한 다른 질문을 해 주세요.", refusal: true }); return res.end(); }
      send("done", { cited: cites(text), stop: final.stop_reason });
    } catch {
      if (!ac.signal.aborted) {
        // 모델이 실패하면 공고 찾기 결과로라도 답한다
        const fb = fallbackAnswer(retrieve(src.feed, questionOf(messages), t), byKey);
        send("delta", { t: `${text ? "\n\n" : ""}(AI 답변이 끊겨 공고 찾기 결과로 이어서 답합니다)\n${fb}` });
        send("done", { cited: cites(text + fb), stop: "fallback" });
      }
    }
    res.end();
  };
}
