// 해외 기사 제목의 한국어 번역 (서버에서 수집 시점에 한 번)
// Google 번역 웹 엔드포인트를 쓴다(인증키 없음). 제목만 묶어 보내고 본문은 보내지 않는다.
// 실패하거나 줄 수가 어긋나면 그 묶음은 번역을 비워 두고, 화면은 원문만 보여 준다.
const EP = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t';
const cache = new Map();

async function translateBatch(list) {
  const r = await fetch(EP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'Mozilla/5.0' },
    body: `q=${encodeURIComponent(list.join('\n'))}`,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  const out = (j?.[0] || []).map((s) => s?.[0] || '').join('').split('\n').map((s) => s.trim());
  if (out.length !== list.length || out.some((s) => !s)) throw new Error('line mismatch');
  return out;
}

/** titles: 영어 제목 배열 → Map(원문 → 한국어). 일부 실패해도 나머지는 돌려준다 */
export async function translateTitles(titles, { budgetMs = 15000 } = {}) {
  const start = Date.now();
  const todo = [...new Set(titles)].filter((t) => t && !cache.has(t));
  const batches = [];
  let cur = [], len = 0;
  for (const t of todo) {
    if (cur.length && (len + t.length > 1800 || cur.length >= 25)) { batches.push(cur); cur = []; len = 0; }
    cur.push(t); len += t.length + 1;
  }
  if (cur.length) batches.push(cur);
  await Promise.all(batches.map(async (b) => {
    try {
      const out = await translateBatch(b);
      b.forEach((t, i) => cache.set(t, out[i]));
    } catch {
      // 묶음이 어긋나면 한 줄씩 다시 (시간 예산 안에서만)
      for (const t of b) {
        if (Date.now() - start > budgetMs) break;
        try { cache.set(t, (await translateBatch([t]))[0]); } catch {}
      }
    }
  }));
  return new Map(titles.filter((t) => cache.has(t)).map((t) => [t, cache.get(t)]));
}
