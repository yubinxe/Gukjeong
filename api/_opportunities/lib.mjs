// 기회 감시 — 공식 게시판 목록에서 '모집·공모·위촉·행사' 글만 날짜와 함께 뽑는다 (의존성 0, 테스트는 test/opportunities.test.mjs)
// 왜 서버 함수인가: 정당·중앙부처·구의회 사이트 상당수가 해외 접속을 막아 클라우드 브리핑이 본문을 열지 못한다.
//   이 함수는 서울 리전(icn1)에서 돌아 한국 게시판을 대신 읽고, 정리된 목록만 돌려준다.
// 원칙: 게시판에 실제로 있는 글만. 날짜를 못 읽은 글은 date:null 로 두고 추정하지 않는다.

import { parseFields, posterOf, parseCoex, starfieldEventIds, parseStarfieldEvent, parseTagTitle, enrich, kstToday } from "./life.mjs";

export const SOURCES = [
  // 정당 (더불어민주당 계열 — 유빈 님 기준). feed: 모집 글이 아니어도 당 소식으로 함께 보여 준다(민주당 섹션)
  { id: "minjoo-notice", group: "정당", name: "더불어민주당 공지", url: "https://theminjoo.kr/main/sub/news/list.php?brd=1" },
  { id: "minjoo-press", group: "정당", name: "더불어민주당 보도자료", url: "https://theminjoo.kr/main/sub/news/list.php?brd=188", feed: true },
  { id: "minjoo-briefing", group: "정당", name: "더불어민주당 논평·브리핑", url: "https://theminjoo.kr/main/sub/news/list.php?brd=11", feed: true },
  { id: "minjoo-seoul", group: "정당", name: "더불어민주당 서울시당 공지", url: "https://seoul.theminjoo.kr/bbs/board.php?bo_table=s2_2", zone: "서울" },
  { id: "idp", group: "정당", name: "민주연구원", url: "http://idptheminjoo.kr/" },
  // 강남 — 같은 생활권(코엑스·별마당도서관·강남구청·강남문화재단). match: 글 주소 형식만(메뉴 링크 제외), detail: 앞 N건은 상세에서 포스터·기간까지
  { id: "gangnam-notice", group: "강남", zone: "강남", name: "강남구청 공지사항", url: "https://www.gangnam.go.kr/board/B_000001/list.do?mid=ID05_040101", match: /\/board\/B_000001\/\d+\/view/, detail: 4 },
  { id: "gangnam-event", group: "강남", zone: "강남", name: "강남구청 행사", url: "https://www.gangnam.go.kr/board/B_000045/list.do?mid=ID05_040103", match: /\/board\/B_000045\/\d+\/view/, wide: true, detail: 4 },
  { id: "gangnam-jobs", group: "강남", zone: "강남", name: "강남구청 채용공고", url: "https://www.gangnam.go.kr/notice/list.do?gubunfield=05&mid=ID05_040202", match: /not_ancmt_mgt_no=/ },
  { id: "gfac-course", group: "강남", zone: "강남", name: "강남문화재단 문화예술 프로그램", url: "https://www.gangnam.go.kr/office/gfac/board/gfac_course/list.do?mid=gfac_perform0301", match: /gfac_course\/\d+\/view/, wide: true, detail: 3 },
  { id: "starfield", group: "강남", zone: "강남", name: "별마당도서관 강연·공연", url: "https://www.starfield.co.kr/coexmall/main.do", parser: "starfield", home: "https://www.starfield.co.kr/coexmall/starfieldLibrary/lecture.do" },
  { id: "coex", group: "강남", zone: "강남", name: "코엑스 행사 일정", url: "https://www.coex.co.kr/event/full-schedules/", parser: "coex" },
  // 서초
  { id: "seocho-notice", group: "서초", zone: "서초", name: "서초구청 공지사항", url: "https://www.seocho.go.kr/site/seocho/ex/bbs/List.do?cbIdx=57" },
  { id: "seocho-council", group: "서초", zone: "서초", name: "서초구의회 공지", url: "https://www.sdc.seoul.kr/kr/news/bbsNotice.do" },
  { id: "seocho-council-news", group: "서초", zone: "서초", name: "서초구청 구의회소식", url: "https://www.seocho.go.kr/site/seocho/ex/bbs/internet/council/BbsCustomFList.do" },
  // 청년 — 서초청년센터가 강남·서초 도서관 특강·일자리·창업 소식을 [지역/분야] 머리표로 모아 둔 게시판(3쪽)과
  //   서울청년포털(청년몽땅정보통)의 '모집중' 지원사업(사진·신청기간)·서울시 청년정책
  { id: "syc-alarm", group: "청년", zone: "서초", name: "서초청년센터 청년 정책 알림", url: "https://seochoyc.org/sub_community/alarm.php", pages: ["https://seochoyc.org/sub_community/alarm.php?page=2", "https://seochoyc.org/sub_community/alarm.php?page=3"], parser: "sycAlarm", match: /mode=view/ },
  { id: "youth-sprt", group: "청년", zone: "서울", name: "서울청년포털 지원사업 · 모집중", url: "https://youth.seoul.go.kr/infoData/sprtInfo/list.do?key=2309150001&recordCountPerPage=24&pageIndex=1&sc_rcritCurentSitu=%EB%AA%A8%EC%A7%91%EC%A4%91", parser: "youthSprt" },
  { id: "youth-plcy", group: "청년", zone: "서울", name: "서울시 청년정책", url: "https://youth.seoul.go.kr/infoData/plcyInfo/ctList.do?key=2309150002", parser: "youthPlcy" },
  // 서울·중앙
  { id: "smc", group: "서울", zone: "서울", name: "서울특별시의회 공지", url: "https://www.smc.seoul.kr/board/BoardList.do?boardTypeId=1" },
  { id: "opm", group: "중앙", name: "국무조정실", url: "https://www.opm.go.kr/" },
  { id: "mois", group: "중앙", name: "행정안전부 알립니다", url: "https://www.mois.go.kr/frt/bbs/type013/commonSelectBoardList.do?bbsId=BBSMSTR_000000000006" },
  { id: "acrc", group: "중앙", name: "국민권익위원회", url: "https://www.acrc.go.kr/" },
  { id: "molit", group: "중앙", name: "국토교통부", url: "https://www.molit.go.kr/portal.do" },
  { id: "kofia-license", group: "자격", name: "금융투자협회 자격시험", url: "https://license.kofia.or.kr/" },
];

// 모집·공모 신호어(제목 기준). 넓게 잡고, 우선순위는 따로 매긴다.
const WANT = /(모집|공모|선발|위촉|위원|참여단|자문단|서포터즈|기자단|평가단|패널|아카데미|교육생|수강생|특위|위원회|채용|인턴|공개모집|신청|접수|포럼|토론회|간담회|설명회|발대식|행사|통장|주민자치|주민참여예산|시험|청년)/;
const DROP = /(명단\s*공개|회의록|서류전형\s*결과|면접\s*(시험|심사|전형)|임용후보자|등록\s*안내|평가\s*결과|열람\s*공고|최종\s*합|선발시험\s*최|합격|결과\s*(공고|발표)|면접\s*대상|당선|낙찰|입찰|부고|사과문|정정\s*공고|임명사항|사퇴\s*공고|선거인명부|경고\s*조치|선거일\s*변경|수행업체|용역|위탁\s*운영업체|본선\s*진출자)/;
const OPEN = /(모집|공모|선발|위촉|참가자|참여자|신청|접수|발대식|설명회|아카데미|교육생|수강생|서포터즈|기자단|평가단|배심원)/;
const HIGH = /(운영위원|부위원장|위원장|특보|청년위원회|청년위|전국청년|대학생위원회|민주연구원|아카데미|정책위원|자문단|참여단|주민자치|주민참여예산|통장|공개모집|배심원단|대변인|청년[^\s]*\s.*모집|청년.*(공모|참가자))/;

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

// 게시판 HTML → 글 목록. 게시판마다 표(tr)·목록(li)·div 구조가 달라서, '글 링크 + 그 뒤 첫 날짜'를 기본으로 읽는다.
//   글 링크: 주소에 view·post·bbs·board·article·seq·idx·no= 가 들어간 링크(메뉴 링크는 대개 여기에 걸리지 않는다)
const ARTICLE = /(view|post|bbs|board|article|seq=|idx=|no=|list_no=|nttId|bcIdx|detail)/i;
const NOISE = /^(새글|new|NEW|공지|첨부파일|\[?공지\]?)\s*|\s*(새글|new|NEW|첨부파일)\s*$/g;
const clean = (t) => t.replace(DATE, "").replace(/\s*(new|NEW|New)?\s*더보기\s*$/, "").replace(NOISE, "").replace(/\s*new\s*$/i, "").replace(/\.\.+\s*$/, "…").replace(/\s+/g, " ").trim();
export function extract(html, base) {
  const h = String(html), out = [], seen = new Set();
  const anchors = [...h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  anchors.forEach((m, k) => {
    const attrs = m[1], inner = text(m[2]) || (attrs.match(/title="([^"]+)"/)?.[1] ?? "");
    const href = (attrs.match(/href=(["'])(.*?)\1/)?.[2] || "").replace(/&amp;/g, "&");
    const onclick = attrs.match(/onclick=(["'])(.*?)\1/)?.[2] || "";
    // javascript:goView(123) 같은 글 열기 함수도 글 링크로 본다(주소는 게시판 목록으로 대신)
    if (!ARTICLE.test(href) && !ARTICLE.test(onclick) && !/^javascript:\s*[\w.]+\(\s*['"]?\d/i.test(href)) return;
    const title = clean(inner);
    if (title.length < 6 || title.length > 160 || /^(자세히\s*보기|더\s*보기|바로\s*가기|상세\s*보기)/.test(title)) return;
    const end = m.index + m[0].length, next = anchors[k + 1]?.index ?? Math.min(h.length, end + 1500);
    const date = parseDate(inner) || parseDate(text(h.slice(end, Math.min(next, end + 1500))));
    let url = null;
    if (href && !/^(#|javascript:)/i.test(href)) { try { url = new URL(href, base).href; } catch { url = null; } }
    const key = `${title}|${date}`;
    if (seen.has(key)) return;
    seen.add(key); out.push({ title, url, date });
  });
  return out;
}

export function classify(it, { feed = false, wide = false } = {}) {
  if (DROP.test(it.title)) return null;
  // 소식 게시판(feed)은 글이 다 들어오므로 '실제로 신청·참여할 수 있는 글'만 모집으로 본다. 행사·강좌 게시판(wide)은 글 전부가 기회
  const want = wide || (feed ? OPEN.test(it.title) : WANT.test(it.title));
  if (!want && !feed) return null;
  return { ...it, kind: want ? "opportunity" : "news", priority: want && HIGH.test(it.title) ? "high" : "normal" };
}

// 사이트 대표 이미지(og:image) — 게시판마다 '그 기관을 대표하는 사진'으로 쓴다. 없으면 null(화면은 머리글자 표지)
export function ogImage(html, base) {
  const m = String(html).match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || String(html).match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (!m) return null;
  try { const u = new URL(m[1].replace(/&amp;/g, "&"), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
}

// 서울청년포털 지원사업 목록(feed-item 카드): 사진·분류·모집 상태·이름
const ent = (t) => String(t).replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
const unq = (t) => ent(text(t)).replace(/\s*\.{3,}\d*$/, "").trim(); // 목록에 &amp;lt; 처럼 두 번 감싼 글자가 섞여 있다
export function parseYouthSprt(html, base) {
  const out = [];
  for (const chunk of String(html).split(/class="feed-item"/).slice(1)) {
    const id = chunk.match(/goView\('(\d+)'\)/)?.[1];
    const title = unq(chunk.match(/class="name[^"]*">([\s\S]*?)<\/div>/)?.[1] || "");
    if (!id || title.length < 4) continue;
    const img = chunk.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1];
    let image = null; try { image = img && !/atchFileSn=(&|$)/.test(img) ? new URL(img.replace(/&amp;/g, "&"), base).href : null; } catch { image = null; }
    out.push({ id, title, url: new URL(`/infoData/sprtInfo/view.do?sprtInfoId=${id}&key=2309150001`, base).href, image,
      cate: text(chunk.match(/class="cate">([\s\S]*?)<\/span>/)?.[1] || "") || null, state: text(chunk.match(/class="state[^"]*">([\s\S]*?)<\/span>/)?.[1] || "") || null });
  }
  return out;
}
// 상세의 '신청기간 YYYY-MM-DD ~ YYYY-MM-DD'
export function parsePeriod(html) {
  const m = String(html).match(/신청기간\s*<\/em>\s*(20\d{2}-\d{2}-\d{2})\s*~\s*(20\d{2}-\d{2}-\d{2})?/);
  return m ? { start: m[1], end: m[2] || null } : null;
}
// 서울시 청년정책 목록: 분류 · 이름 · 한 줄 요약
export function parseYouthPlcy(html, base) {
  const out = [];
  for (const m of String(html).matchAll(/<span class="bg-[a-z]+">\s*([^<]{1,20}?)\s*<\/span>\s*<div class="txt">\s*<a[^>]*goView\('(\d+)'\)[^>]*>([\s\S]*?)<\/a>\s*(?:<em[^>]*>([\s\S]*?)<\/em>)?/g)) {
    const title = unq(m[3]);
    if (title.length < 4) continue;
    out.push({ id: m[2], title, cate: text(m[1]).replace(/\./g, "·"), summary: m[4] ? unq(m[4]) : null, url: new URL(`/infoData/plcyInfo/view.do?plcyBizId=${m[2]}&key=2309150002`, base).href });
  }
  return out;
}
async function pool(list, n, fn) { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]); } })); return out; }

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

// 상세 몇 건을 동시에(n건씩) 읽되, 남은 시간(deadline) 안에서만. 못 읽으면 null
async function details(list, n, { fetchImpl, deadline, per = 6000 }, fn) {
  return pool(list, n, async (x) => {
    const left = deadline - Date.now();
    if (left < 1500) return null;
    try { const r = await fetchKo(x.url, { fetchImpl, timeout: Math.min(per, left) }); return r.ok ? fn(await decode(r), r.finalUrl || x.url, x) : null; } catch { return null; }
  });
}

export async function scan(src, { fetchImpl = fetch, timeout = 9000, deadline, now = Date.now() } = {}) {
  const t0 = Date.now();
  const until = deadline ?? t0 + timeout + 9000;
  const ref = kstToday(now);
  try {
    const res = await fetchKo(src.url, { fetchImpl, timeout });
    if (!res.ok) return { ...src, ok: false, status: res.status, ms: Date.now() - t0, items: [] };
    const html = await decode(res);
    const base = res.finalUrl || res.url || src.url;
    const image = ogImage(html, base);
    const tag = (x) => enrich({ ...x, source: src.id, sourceName: src.name, group: src.group }, { zone: src.zone || null, ref });
    const done = (items, extra = {}) => ({ ...src, ok: true, status: res.status, ms: Date.now() - t0, bytes: html.length, image, items, ...extra });
    if (src.parser === "youthSprt") {
      const list = parseYouthSprt(html, base);
      // 신청기간은 상세에만 있다 — 동시에 6건씩, 남은 시간 안에서만 읽고 못 읽으면 기간 없이 둔다
      // 같은 상세에서 요약(무엇·인원·신청)과 대상까지 함께 읽는다 — 추가 요청 없음
      const det = await details(list, 6, { fetchImpl, deadline: until }, (h) => ({ p: parsePeriod(h), f: parseFields(text(h), ref) }));
      return done(list.map((x, i) => { const p = det[i]?.p || null, f = det[i]?.f || {}; return tag({ kind: "youth", title: x.title, url: x.url, image: x.image, cate: x.cate, state: x.state, period: p, date: p?.start || null, target: f.target || null, place: f.place || null, gist: f.gist || null, points: f.points || null, priority: /청년/.test(x.title) ? "high" : "normal" }); }));
    }
    if (src.parser === "youthPlcy") {
      return done(parseYouthPlcy(html, base).map((x) => tag({ kind: "policy", title: x.title, url: x.url, cate: x.cate, summary: x.summary, date: null, priority: "normal" })));
    }
    if (src.parser === "coex") {
      // 행사 기간이 끝나지 않은 것만. 게시일이 없으므로 date 는 시작일
      return done(parseCoex(html, base).filter((x) => !(x.when?.end && x.when.end < ref)).slice(0, 24)
        .map((x) => tag({ kind: "event", title: x.title, url: x.url, image: x.image, cate: x.cate, place: x.place, when: x.when, date: x.when?.start || null, priority: "normal" })));
    }
    if (src.parser === "starfield") {
      const ids = starfieldEventIds(html).slice(0, 14);
      const evs = await details(ids.map((id) => ({ url: new URL(`/coexmall/eventBenefit/events/${id}`, base).href })), 4, { fetchImpl, deadline: until }, (h, u) => parseStarfieldEvent(h, u, ref));
      return done(evs.filter(Boolean).filter((x) => !(x.when?.end && x.when.end < ref))
        .map((x) => tag({ kind: "event", title: x.title, url: x.url, image: x.image, summary: x.summary, place: x.place, when: x.when, date: x.when?.start || null, priority: "high", type: /특강|강연|명사/.test(`${x.title} ${x.summary}`) ? "특강·배움" : undefined })));
    }
    // 게시판형: 여러 쪽(pages)이면 같은 사이트를 차례로 읽는다
    let rows = extract(html, base);
    for (const u of src.pages || []) {
      if (until - Date.now() < 3000) break;
      try { const r = await fetchKo(u, { fetchImpl, timeout: Math.min(timeout, until - Date.now()) }); if (r.ok) rows = rows.concat(extract(await decode(r), r.finalUrl || u)); } catch { /* 다음 쪽 실패는 건너뛴다 */ }
    }
    if (src.match) rows = rows.filter((x) => src.match.test(x.url || ""));
    if (src.parser === "sycAlarm") {
      // '[강남/교육] 기관 <사업명> 모집 안내' — 지역·분야를 머리표에서, 모집기간·장소·대상은 상세에서
      const seen = new Set();
      rows = rows.filter((x) => { const k = x.url.replace(/&page=\d+|&cate1=[^&]*/g, ""); if (seen.has(k)) return false; seen.add(k); return true; })
        .filter((x) => !(x.date && x.date < ref.replace(/^(\d{4})-(\d{2})/, (m, y, mo) => (+mo > 1 ? `${y}-${String(+mo - 1).padStart(2, "0")}` : `${+y - 1}-12`))));
      const info = await details(rows, 4, { fetchImpl, deadline: until }, (h, u, x) => parseFields(text(h), x.date || ref));
      return done(rows.map((x, i) => { const t = parseTagTitle(x.title); return { x, t, f: info[i] || {} }; })
        .filter(({ x }) => !DROP.test(x.title))
        .map(({ x, t, f }) => tag({ kind: "opportunity", title: t.title, org: t.org, region: t.region, field: t.field, url: x.url, date: x.date, period: f.period || null, when: f.when || null, place: f.place || null, target: f.target || null, fee: f.fee || null, gist: f.gist || null, points: f.points || null, priority: /청년/.test(x.title) ? "high" : "normal" })));
    }
    let items = rows.map((x) => classify(x, { feed: !!src.feed, wide: !!src.wide })).filter(Boolean).map((x) => ({ ...x, url: x.url || src.url }));
    if (src.detail !== 0) {
      // 모집·행사 글은 상세에서 포스터·신청기간·장소를 더 읽는다(기본 앞 6건) — 지원기간이 지난 글을 걸러 내는 근거
      const head = items.filter((x) => (x.kind === "opportunity" || x.kind === "event") && x.date && !x.period && x.url !== src.url).slice(0, src.detail ?? 6);
      const info = await details(head, 3, { fetchImpl, deadline: until }, (h, u, x) => ({ image: posterOf(h, u), ...parseFields(text(h), x.date || ref) })); // 연도 없는 날짜는 게시일 기준
      const by = new Map(head.map((x, i) => [x, info[i]]));
      items = items.map((x) => { const f = by.get(x); return f ? { ...x, image: f.image || x.image, period: f.period || x.period, when: f.when || x.when, place: f.place || x.place, target: f.target || x.target, fee: f.fee || x.fee, gist: f.gist || x.gist || null, points: f.points || x.points || null } : x; });
    }
    return done(items.map(tag));
  } catch (e) {
    return { ...src, ok: false, status: 0, error: e.name === "TimeoutError" ? "시간 초과" : "연결 실패", ms: Date.now() - t0, items: [] };
  }
}
