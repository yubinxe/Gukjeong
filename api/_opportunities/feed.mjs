// 통합 피드 — 지금 '행동할 수 있는' 기회만 남기고, 같은 공고가 여러 게시판에 실리면 하나로 합친다 (의존성 0)
import { kstToday } from "./life.mjs";

// 「기관 <사업명> 모집 안내」와 「사업명」이 같은 공고 — 꺾쇠 안 사업명이 있으면 그것으로 비교
const norm = (t) => (String(t).match(/<([^>]{4,})>/)?.[1] ?? String(t)).replace(/\[[^\]]*\]|「|」|『|』|\(.*?\)|\s*(모집\s*)?안내$/g, "").replace(/[^0-9a-z가-힣]/gi, "").toLowerCase().slice(0, 40);
const shift = (ymd, d) => new Date(Date.parse(`${ymd}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
const richness = (x) => (x.image ? 2 : 0) + (x.period?.end ? 2 : 0) + (x.when ? 1 : 0) + (x.place ? 1 : 0) + (x.target ? 1 : 0);

export function buildFeed(all, { now = Date.now(), lookback = 40 } = {}) {
  const today = kstToday(now), floor = shift(today, -lookback);
  const live = all.filter((x) => {
    if (!["opportunity", "youth", "event"].includes(x.kind || "opportunity") || x.closed) return false;
    if (x.period?.end) return x.period.end >= today;               // 신청 마감이 남았으면
    if (x.when?.end) return x.when.end >= today;                   // 행사가 끝나지 않았으면
    if (x.when?.start && !x.date) return x.when.start >= today;
    return !!x.date && x.date >= floor;                            // 기간을 못 읽은 글은 최근 게시분만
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
  return [...by.values()].map(({ priority, state, ...x }) => ({ ...x, priority }));
}
