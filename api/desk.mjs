// 동향 API 셋을 함수 하나로 묶는다 — 요금제가 배포 한 번에 함수 12개까지만 받는다.
// 주소는 그대로: /api/party · /api/agenda · /api/startup → vercel.json rewrites 가 /api/desk?of=… 로 잇는다.
import party from "./_party/handler.mjs";
import agenda from "./_agenda/handler.mjs";
import startup from "./_startup/handler.mjs";

export const HANDLERS = { party, agenda, startup };
export default function handler(req, res) {
  const of = String(req.query?.of || "");
  return Object.hasOwn(HANDLERS, of) ? HANDLERS[of](req, res) : res.status(404).json({ error: "없는 자료입니다" });
}
