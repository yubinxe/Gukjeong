// 감시 공용 — 뉴스 검색(RSS)·공식 게시판을 읽어 '사건'으로 묶는 공통 부품 (의존성 0, 테스트: test/watch.test.mjs)
//   민주당(api/party.mjs)·여성·청년(api/agenda.mjs)이 함께 쓴다. 게시판 해석은 _opportunities, 피드 해석·묶기는 _startup 것을 그대로 쓴다.
// 원칙: 피드·게시판에 실제로 있는 글만. 지역·쟁점은 제목에서 읽히는 것만 붙이고 추정하지 않는다. 같은 소식은 한 건.
import { extract, decode, fetchKo } from "../_opportunities/lib.mjs";
import { parseFeed, splitOutlet, cluster } from "../_startup/lib.mjs";

export const GN = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;
const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString() : null);

// 한 원천: type rss(뉴스 검색·부처 RSS) | board(게시판 HTML). tag(item) 이 null 이면 버린다
export async function readSource(src, { fetchImpl = fetch, timeout = 7000, now = Date.now(), retryWait = 1500 } = {}) {
  const t0 = Date.now();
  const meta = { id: src.id, name: src.name, group: src.group, url: src.home || src.url };
  try {
    let res = await fetchKo(src.url, { fetchImpl, timeout });
    if ((res.status === 429 || res.status === 503) && Date.now() - t0 < timeout - 3000) {
      await new Promise((r) => setTimeout(r, retryWait));
      res = await fetchKo(src.url, { fetchImpl, timeout: Math.max(1500, timeout - (Date.now() - t0)) });
    }
    if (!res.ok) return { ...meta, ok: false, status: res.status, ms: Date.now() - t0, items: [] };
    const body = await decode(res);
    const raw = src.type === "board"
      ? extract(body, res.finalUrl || res.url || src.url).filter((x) => !src.match || src.match.test(x.url || ""))
        .map((x) => ({ title: x.title, link: x.url || src.url, at: x.date ? iso(Date.parse(`${x.date}T00:00:00+09:00`)) : null, day: true, outlet: src.name }))
      : parseFeed(body).map((x) => { const s = splitOutlet(x.title, x.source); return { title: s.title, link: x.link, at: x.at, outlet: s.outlet || src.name }; });
    const cut = src.days ? now - src.days * 86400e3 : 0;
    const items = raw.filter((x) => !x.at || (Date.parse(x.at) <= now + 3600e3 && Date.parse(x.at) > cut)).map((x) => ({ ...x, source: src.id, official: src.type === "board" || !!src.official }));
    return { ...meta, ok: true, status: res.status, ms: Date.now() - t0, items };
  } catch (e) {
    return { ...meta, ok: false, status: 0, error: e.name === "TimeoutError" ? "시간 초과" : "연결 실패", ms: Date.now() - t0, items: [] };
  }
}

// 여러 원천: 같은 호스트는 차례로(구글 뉴스 429 방지), 호스트끼리는 병렬. 잠깐 막힌 원천은 1시간 안의 직전 성공분으로 메운다
export function createReader({ reader = readSource, now = () => Date.now(), gap = () => new Promise((r) => setTimeout(r, 700)), keep = 60 * 60e3 } = {}) {
  const lastGood = new Map();
  return async function readAll(sources) {
    const t = now(), byHost = new Map(), done = new Map();
    for (const s of sources) { const h = new URL(s.url).host; byHost.set(h, [...(byHost.get(h) || []), s]); }
    await Promise.all([...byHost.values()].map(async (list) => { for (const [i, s] of list.entries()) { if (i) await gap(); done.set(s, await reader(s, { now: t })); } }));
    return sources.map((s) => {
      const r = done.get(s), prev = lastGood.get(s.url);
      if (r.ok) { lastGood.set(s.url, { at: t, r }); if (lastGood.size > 400) lastGood.delete(lastGood.keys().next().value); return r; }
      return prev && t - prev.at < keep ? { ...prev.r, status: r.status, error: r.error, stale: new Date(prev.at).toISOString() } : r;
    });
  };
}
export const sourceMeta = (r) => ({ id: r.id, name: r.name, group: r.group, url: r.url, ok: r.ok, status: r.status, error: r.error || null, stale: r.stale || null, found: r.items.length });

// 값 하나를 짧게 보관(같은 인스턴스 안): 동시에 들어온 요청은 한 번만 수집
export function createMemo(ttl, now = () => Date.now(), max = 60) {
  const box = new Map(), flying = new Map();
  return (key, make) => {
    const hit = box.get(key);
    if (hit && now() - hit.at < ttl) return Promise.resolve(hit.value);
    if (!flying.has(key)) flying.set(key, make().then((value) => { box.set(key, { at: now(), value }); if (box.size > max) box.delete(box.keys().next().value); return value; }).finally(() => flying.delete(key)));
    return flying.get(key);
  };
}

// 뉴스 → 사건. label(title) → { kind, ... } 를 붙이고, 같은 주소·제목은 하나로, 비슷한 제목은 한 사건으로
export function toEvents(items, label = () => ({})) {
  const seen = new Set(), list = [];
  for (const x of items) {
    if (!x.at) continue;
    const k = `${x.title}|${x.outlet}`;
    if (seen.has(k)) continue;
    const l = label(x.title);
    if (!l) continue;
    seen.add(k); list.push({ ...x, ...l });
  }
  return cluster(list).map(({ source, official, day, ...e }) => e);
}
// 중요도: 매체 수가 우선, 같은 수면 최신. 24시간이 지나면 하루마다 매체 하나씩 깎는다
export const weight = (e, now) => (e.outlets?.length || 1) - Math.max(0, (now - Date.parse(e.lastAt)) / 86400e3 - 1);
export const byWeight = (now) => (a, b) => weight(b, now) - weight(a, now) || b.lastAt.localeCompare(a.lastAt);
export const byTime = (a, b) => (b.lastAt || "").localeCompare(a.lastAt || "");
export const within = (e, h, now) => Date.parse(e.lastAt) > now - h * 3600e3;
