// 언론사 원문 사진: 기사 원문 페이지의 og:image(언론사가 직접 지정한 대표 사진)를 가져온다
// 1) Google 뉴스 중계 주소를 원문 주소로 푼다  2) 원문 HTML에서 og:image·og:description을 읽는다
// 같은 서버 인스턴스에서는 결과를 기억해 두어 다시 요청하지 않는다

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const cache = new Map(); // 기사 링크 -> { url, image, description }

// 로고·기본 이미지처럼 기사와 무관한 대표 이미지는 버린다
const GENERIC = /logo|default|noimage|no_image|blank|placeholder|og[-_]?img[-_]?(main|default)|share[-_]?(img|default)|favicon|\/common\/|sns_?img/i;

async function fetchText(url, init = {}, ms = 6000) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9', ...(init.headers || {}) }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// Google 뉴스 RSS의 articles/{id} 주소를 언론사 원문 주소로 바꾼다
async function resolveGoogle(link) {
  const id = new URL(link).pathname.split('/').pop();
  const html = await fetchText(`https://news.google.com/rss/articles/${id}`);
  const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
  if (!sg || !ts) return null;
  const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
  const text = await fetchText('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]])),
  });
  const outer = JSON.parse(text.replace(/^\)\]\}'\s*/, ''));
  const row = outer.find((r) => r[0] === 'wrb.fr' && r[1] === 'Fbv4je');
  const res = row && JSON.parse(row[2]);
  return res?.[0] === 'garturlres' ? res[1] : null;
}

const meta = (html, prop) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)`, 'i'))?.[1] ||
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i'))?.[1] || '';

const unescapeHtml = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function readArticle(url) {
  const html = (await fetchText(url, {}, 6000)).slice(0, 300000);
  let image = unescapeHtml(meta(html, 'og:image') || meta(html, 'twitter:image'));
  if (image) {
    try { image = new URL(image, url).href.replace(/^http:/, 'https:'); } catch { image = ''; }
    if (GENERIC.test(image)) image = '';
  }
  return { image, description: unescapeHtml(meta(html, 'og:description')).trim() };
}

async function enrichOne(story) {
  if (cache.has(story.link)) return Object.assign(story, applyFrom(cache.get(story.link), story));
  let url = story.link;
  if (url.includes('news.google.com/')) url = (await resolveGoogle(url)) || '';
  const info = { url, image: '', description: '' };
  if (url) Object.assign(info, await readArticle(url).catch(() => ({})));
  cache.set(story.link, info);
  return Object.assign(story, applyFrom(info, story));
}

function applyFrom(info, story) {
  const out = {};
  if (info.url) out.link = info.url; // 독자를 언론사 원문으로 바로 보낸다
  if (info.image) { out.image = info.image; out.imageFrom = 'og'; } else if (story.image) out.imageFrom = 'bing';
  if (!story.summary && info.description) out.summary = info.description.length > 120 ? `${info.description.slice(0, 118).trim()}…` : info.description;
  return out;
}

// 동시에 limit건씩, 전체 deadline 안에서 끝난 것만 반영한다
export async function enrichPhotos(stories, { limit = 10, deadline = 15000 } = {}) {
  const stop = Date.now() + deadline;
  const queue = [...stories];
  let ok = 0;
  const worker = async () => {
    while (queue.length && Date.now() < stop) {
      const s = queue.shift();
      try { await enrichOne(s); if (s.imageFrom === 'og') ok++; } catch { /* 원문을 못 읽으면 기존 사진 유지 */ }
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return ok;
}
