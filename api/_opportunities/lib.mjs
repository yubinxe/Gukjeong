// 기회 감시 — 공식 게시판 목록에서 '모집·공모·위촉·행사' 글만 날짜와 함께 뽑는다 (의존성 0, 테스트는 test/opportunities.test.mjs)
// 왜 서버 함수인가: 정당·중앙부처·구의회 사이트 상당수가 해외 접속을 막아 클라우드 브리핑이 본문을 열지 못한다.
//   이 함수는 서울 리전(icn1)에서 돌아 한국 게시판을 대신 읽고, 정리된 목록만 돌려준다.
// 원칙: 게시판에 실제로 있는 글만. 날짜를 못 읽은 글은 date:null 로 두고 추정하지 않는다.

export const SOURCES = [
  // 정당 (더불어민주당 계열 — 유빈 님 기준)
  { id: "minjoo-notice", group: "정당", name: "더불어민주당 공지", url: "https://theminjoo.kr/main/sub/news/list.php?brd=1" },
  { id: "minjoo-briefing", group: "정당", name: "더불어민주당 소식", url: "https://theminjoo.kr/main/sub/news/list.php?brd=11" },
  { id: "minjoo-seoul", group: "정당", name: "더불어민주당 서울시당", url: "https://seoul.theminjoo.kr/" },
  { id: "idp", group: "정당", name: "민주연구원", url: "https://www.idp.or.kr/" },
  // 서초
  { id: "seocho-notice", group: "서초", name: "서초구청 공지사항", url: "https://www.seocho.go.kr/site/seocho/ex/bbs/List.do?cbIdx=57" },
  { id: "seocho-council", group: "서초", name: "서초구의회", url: "https://council.seocho.go.kr/" },
  // 서울·중앙·청년
  { id: "smc", group: "서울", name: "서울특별시의회 공지", url: "https://www.smc.seoul.kr/board/BoardList.do?boardTypeId=1" },
  { id: "youth-seoul", group: "청년", name: "서울청년포털", url: "https://youth.seoul.go.kr/" },
  { id: "youthcenter", group: "청년", name: "온통청년", url: "https://www.youthcenter.go.kr/" },
  { id: "opm", group: "중앙", name: "국무조정실", url: "https://www.opm.go.kr/" },
  { id: "mois", group: "중앙", name: "행정안전부", url: "https://www.mois.go.kr/" },
  { id: "acrc", group: "중앙", name: "국민권익위원회", url: "https://www.acrc.go.kr/" },
  { id: "molit", group: "중앙", name: "국토교통부", url: "https://www.molit.go.kr/" },
  { id: "kofia-license", group: "자격", name: "금융투자협회 자격시험", url: "https://license.kofia.or.kr/" },
];

// 모집·공모 신호어(제목 기준). 넓게 잡고, 우선순위는 따로 매긴다.
const WANT = /(모집|공모|선발|위촉|위원|참여단|자문단|서포터즈|기자단|평가단|패널|아카데미|교육생|수강생|특위|위원회|채용|인턴|공개모집|신청|접수|포럼|토론회|간담회|설명회|발대식|행사|통장|주민자치|주민참여예산|시험|청년)/;
const DROP = /(합격자|결과\s*(공고|발표)|면접\s*대상|당선|낙찰|입찰|부고|사과문|정정\s*공고|임명사항)/;
const HIGH = /(운영위원|부위원장|위원장|특보|청년위원회|청년위|전국청년|대학생위원회|민주연구원|아카데미|정책위원|자문단|참여단|주민자치|주민참여예산|통장|공개모집)/;

const DATE = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/;
const DATE2 = /(?<![\d.])(\d{2})[.\-](\d{2})[.\-](\d{2})(?![\d.])/; // 26.11.30
export function parseDate(s) {
  let m = String(s).match(DATE);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = String(s).match(DATE2);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `20${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " ", middot: "·" };
export const text = (h) => String(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m))
  .replace(/\s+/g, " ").trim();

// 게시판 HTML → 글 목록. 표(tr)·목록(li)·카드(div.item 등) 어느 형태든 '링크 하나 + 날짜' 묶음을 찾는다.
export function extract(html, base) {
  const out = [], seen = new Set();
  // 형태마다 따로 훑는다(한 정규식에 묶으면 바깥 div 가 안쪽 표를 삼킨다)
  const h = String(html);
  const blocks = [/<tr\b[\s\S]*?<\/tr>/gi, /<li\b[^>]*>(?:(?!<li\b)[\s\S])*?<\/li>/gi, /<article\b[\s\S]*?<\/article>/gi, /<dl\b[\s\S]*?<\/dl>/gi]
    .flatMap((re) => h.match(re) || []);
  for (const b of blocks) {
    const links = [...b.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    if (!links.length) continue;
    // 제목 링크: 글자가 가장 긴 링크
    let best = null;
    for (const [, attrs, inner] of links) {
      const t = text(inner) || (attrs.match(/title="([^"]+)"/)?.[1] ?? "");
      if (!best || t.length > best.t.length) best = { t, attrs };
    }
    const title = best.t.replace(/\s*(새글|NEW|new|첨부파일)\s*$/g, "").trim();
    if (title.length < 6 || title.length > 160) continue;
    const href = best.attrs.match(/href="([^"]*)"/)?.[1] || "";
    let url = null;
    if (href && !/^(#|javascript:)/i.test(href)) { try { url = new URL(href.replace(/&amp;/g, "&"), base).href; } catch { url = null; } }
    const date = parseDate(text(b).replace(title, ""));
    const key = `${title}|${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, url, date });
  }
  return out;
}

export function classify(it) {
  if (DROP.test(it.title)) return null;
  if (!WANT.test(it.title)) return null;
  return { ...it, priority: HIGH.test(it.title) ? "high" : "normal" };
}

// KST 기준 오늘 - days 이후 글만(날짜를 못 읽은 글은 따로 표시)
export function since(items, days, now = Date.now()) {
  const kst = new Date(now + 9 * 3600e3);
  const cut = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - days)).toISOString().slice(0, 10);
  return items.filter((x) => x.date && x.date >= cut);
}

// 한국 정부 사이트 일부는 EUC-KR — 머리말·meta 의 charset 을 보고 해독한다
export async function decode(res) {
  const buf = new Uint8Array(await res.arrayBuffer());
  const head = new TextDecoder("latin1").decode(buf.slice(0, 4096));
  const cs = (res.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] || head.match(/charset=["']?([\w-]+)/i)?.[1] || "utf-8").toLowerCase();
  try { return new TextDecoder(/euc-kr|ks_c_5601|cp949/.test(cs) ? "euc-kr" : cs).decode(buf); } catch { return new TextDecoder("utf-8").decode(buf); }
}

// 쿠키를 심고 같은 주소로 되돌려 보내는 게시판(봇 확인·세션)을 위해 리다이렉트를 직접 따라가며 쿠키를 들고 간다.
// 주소 조회 일시 실패(EBUSY·EAI_AGAIN)는 짧게 두 번 다시 시도한다.
const UA = "gukjeong-sanghwangpan-watch/1.0 (+https://gukjeong-hannune.vercel.app/)";
export async function fetchKo(url, { fetchImpl = fetch, timeout = 9000, maxHops = 8 } = {}) {
  const jar = new Map();
  const deadline = Date.now() + timeout;
  let cur = url;
  for (let hop = 0; hop <= maxHops; hop++) {
    let res, err;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        res = await fetchImpl(cur, {
          redirect: "manual",
          headers: { "user-agent": UA, "accept": "text/html,application/xhtml+xml", "accept-language": "ko-KR,ko;q=0.9", ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) },
          signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
        });
        break;
      } catch (e) {
        err = e;
        if (!/EBUSY|EAI_AGAIN|ECONNRESET/.test(e.cause?.code || "") || attempt === 2) throw e;
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
    if (!res) throw err;
    for (const c of res.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { cur = new URL(res.headers.get("location"), cur).href; continue; }
    Object.defineProperty(res, "finalUrl", { value: cur });
    return res;
  }
  throw new Error("리다이렉트가 끝나지 않음");
}

export async function scan(src, { fetchImpl = fetch, timeout = 9000 } = {}) {
  const t0 = Date.now();
  try {
    const res = await fetchKo(src.url, { fetchImpl, timeout });
    if (!res.ok) return { ...src, ok: false, status: res.status, ms: Date.now() - t0, items: [] };
    const html = await decode(res);
    const items = extract(html, res.finalUrl || res.url || src.url).map(classify).filter(Boolean).map((x) => ({ ...x, source: src.id, sourceName: src.name, group: src.group, url: x.url || src.url }));
    return { ...src, ok: true, status: res.status, ms: Date.now() - t0, bytes: html.length, items };
  } catch (e) {
    return { ...src, ok: false, status: 0, error: e.name === "TimeoutError" ? "시간 초과" : "연결 실패", ms: Date.now() - t0, items: [] };
  }
}
