// 통합 피드 — 지금 '행동할 수 있는' 기회만 남기고, 같은 공고가 여러 게시판에 실리면 하나로 합친다 (의존성 0)
import { kstToday } from "./life.mjs";

// 「기관 <사업명> 모집 안내」와 「사업명」이 같은 공고 — 꺾쇠 안 사업명이 있으면 그것으로 비교
const norm = (t) => (String(t).match(/<([^>]{4,})>/)?.[1] ?? String(t)).replace(/\[[^\]]*\]|「|」|『|』|\(.*?\)|\s*((모집|신청|접수|참여)\s*)?안내$/g, "").replace(/[^0-9a-z가-힣]/gi, "").toLowerCase().slice(0, 40);
const shift = (ymd, d) => new Date(Date.parse(`${ymd}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
const richness = (x) => (x.image ? 2 : 0) + (x.period?.end ? 2 : 0) + (x.when ? 1 : 0) + (x.place ? 1 : 0) + (x.target ? 1 : 0);

// 지원기간·행사일이 지난 것은 내보내지 않는다(서버와 화면이 같은 규칙: expired)
export function expired(x, today) {
  if (x.period?.end) return x.period.end < today;                   // 신청 마감이 지났으면
  const last = x.when?.end || x.when?.start;
  return !!last && last < today;                                    // 행사가 끝났으면(하루 행사는 그날)
}

// 공유 주소용 짧은 고정 번호(/o/<id>): 출처·제목·게시일이 같으면 같은 번호 — FNV-1a 32비트, 36진수
export function shareId(x) {
  let h = 0x811c9dc5;
  for (const c of `${x.source}|${x.title}|${x.date || ""}`) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

export function buildFeed(all, { now = Date.now(), lookback = 21 } = {}) {
  const today = kstToday(now), floor = shift(today, -lookback);
  const live = all.filter((x) => {
    if (!["opportunity", "youth", "event"].includes(x.kind || "opportunity") || x.closed || expired(x, today)) return false;
    if (x.period?.end || x.when?.start) return true;
    return !!x.date && x.date >= floor;                            // 기간을 못 읽은 글은 최근 3주 게시분만
  });
  const by = new Map();
  for (const x of live) {
    const k = norm(x.title), prev = by.get(k);
    if (!prev) by.set(k, { ...x, also: [] });
    else {
      const [keep, drop] = richness(x) > richness(prev) ? [{ ...x, also: prev.also }, prev] : [prev, x];
      keep.also = [...new Set([...keep.also, drop.sourceName])];
      by.set(k, keep);
    }
  }
  return [...by.values()].map(({ priority, state, ...x }) => ({ id: shareId(x), ...x, priority }));
}
