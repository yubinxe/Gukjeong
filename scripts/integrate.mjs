// 운영 소스(정적 홈)에 증분 모듈을 잇는다 — 모션 계층 · 공용 계층(자동 갱신·상태·겹침 수정) · 탐색 계층(shell) · 오늘의 브리핑 · 공직자 재산 동향 · 스타트업 · 민주당 · 여성·청년.
//   node scripts/integrate.mjs <운영 소스 폴더>          바꿀 내용을 보여 주고 적용
//   node scripts/integrate.mjs <운영 소스 폴더> --dry    보여 주기만
// 위쪽 탭 줄·전체 메뉴는 NAV 표로 다시 만든다(보기 이름·data-view 는 운영 app.js 와 같게). 아래 탭 막대(휴대폰)도 같은 표의 DEFAULT_TABS.
// 기준 표지를 못 찾으면 아무것도 쓰지 않고 멈춘다. 두 번 돌려도 결과가 같다.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rebrand, OLD as OLD_NAME, NEW as NEW_NAME } from "./brand.mjs";
import { NAV, NAV_V, DEFAULT_TABS, tabLink } from "../shell/tabs.mjs";

const MOTION_V = "2", CORE_V = "4", SHELL_V = "3", LOOK_V = "1";
// 탐색 구조(순서·묶음·이름·아래 탭)는 shell/tabs.mjs 한 곳에서 관리한다 — 화면(shell.js)과 같은 표.
export { NAV, NAV_V };
export function navTabs(selected = "home") {
  const out = [];
  NAV.forEach((grp, gi) => grp.items.filter((x) => x.top !== false).forEach((x, i) => {
    const attrs = [`href="${x.href}"`, 'role="tab"', x.view ? `data-view="${x.view}"` : "", `aria-selected="${x.view === selected}"`, i === 0 && gi > 0 ? `data-g="${grp.g}"` : "", x.pin ? "data-pin" : ""].filter(Boolean).join(" ");
    out.push(`    <a ${attrs}>${x.label}</a>`);
  }));
  return out.join("\n");
}
export function navSheet() {
  return NAV.map((grp) => `    <section class="sh-grp" aria-label="${grp.g}"><h3 class="sh-gh">${grp.g}</h3>\n    <ol class="sh-list">\n${grp.items.map((x) => `      <li><a href="${x.href}"${x.view ? ` data-view="${x.view}"` : ""}><b>${x.label}</b><span>${x.sub}</span></a></li>`).join("\n")}\n    </ol></section>`).join("\n");
}

function must(re, text, what) {
  const m = text.match(re);
  if (!m) throw new Error(`기준 표지를 찾지 못함: ${what} — 운영 index.html 구조가 바뀌었는지 확인`);
  return m;
}

export function patchIndex(html) {
  const changes = [];
  if (!html.includes("/motion/motion.css")) {
    const css = must(/(<link rel="stylesheet" href="assets\/style\.css[^"]*">)/, html, "assets/style.css 링크");
    html = html.replace(css[1], `${css[1]}\n<link rel="stylesheet" href="/motion/motion.css?v=${MOTION_V}">`);
    const js = must(/(<script type="module" src="assets\/app\.js[^"]*"><\/script>)/, html, "assets/app.js 스크립트");
    html = html.replace(js[1], `${js[1]}\n<script type="module" src="/motion/motion.js?v=${MOTION_V}"></script>`);
    changes.push("머리: 모션 계층(motion.css · motion.js) 연결");
  }
  if (!html.includes("/core/core.css")) {
    html = html.replace(/(<link rel="stylesheet" href="\/motion\/motion\.css[^"]*">)/, `$1\n<link rel="stylesheet" href="/core/core.css?v=${CORE_V}">`);
    html = html.replace(/(<script type="module" src="\/motion\/motion\.js[^"]*"><\/script>)/, `$1\n<script type="module" src="/core/core.js?v=${CORE_V}"></script>`);
    changes.push("머리: 공용 계층(core.css · core.js) 연결");
  }
  if (!html.includes("/shell/shell.css")) {
    html = html.replace(/(<link rel="stylesheet" href="\/core\/core\.css[^"]*">)/, `$1\n<link rel="stylesheet" href="/shell/shell.css?v=${SHELL_V}">`);
    html = html.replace(/(<script type="module" src="\/core\/core\.js[^"]*"><\/script>)/, `$1\n<script type="module" src="/shell/shell.js?v=${SHELL_V}"></script>`);
    changes.push("머리: 탐색 계층(shell.css · shell.js) 연결 — 탭 줄 묶음·고정·넘침 표시, 휴대폰 탭 줄");
  }
  if (!html.includes("/shell/look.css")) {
    html = html.replace(/(<link rel="stylesheet" href="\/shell\/shell\.css[^"]*">)/, `$1\n<link rel="stylesheet" href="/shell/look.css?v=${LOOK_V}">`);
    changes.push("머리: 지면 계층(look.css) — 데일리 브리핑의 활자·간격·면을 모든 화면에");
  }
  // 이미 이어 둔 계층의 판 번호를 올린다(브라우저가 옛 파일을 쓰지 않게)
  const before = html;
  for (const [f, v] of [["motion/motion", MOTION_V], ["core/core", CORE_V], ["shell/shell", SHELL_V], ["shell/look", LOOK_V]]) html = html.replace(new RegExp(`(/${f}\\.(?:css|js)\\?v=)\\d+`, "g"), `$1${v}`);
  if (html !== before) changes.push("머리: 계층 판 번호 갱신");
  const term = '<div><dt>임기</dt><dd id="term">-</dd></div>';
  if (html.includes(term)) {
    html = html.replace(term, '<div hidden><dt>임기</dt><dd id="term">-</dd></div>');
    changes.push("머리 상태: 임기·취임 경과 칸 숨김(자리 순서 유지)");
  }
  if (!html.includes('id="gkSt"')) {
    const upd = must(/<div><dt>갱신<\/dt><dd>(<button type="button" class="upd-btn" id="refreshBtn"[^>]*>)(<span id="updated">-<\/span>[\s\S]*?<\/button>)<\/dd><\/div>/, html, "머리 상태 '갱신' 칸");
    html = html.replace(upd[0], `<div><dt>최종 수집</dt><dd>${upd[1]}<i class="gk-st" id="gkSt" aria-hidden="true"></i>${upd[2]}<span class="gk-new" id="gkNew" hidden></span><span class="visually-hidden" id="gkLive" aria-live="polite"></span></dd></div>`);
    changes.push("머리 상태: '최종 수집 시각 · 신규 N건 · 상태' 표시 자리");
  }
  // 머리 정리: 날짜·시계·부제·신규 건수는 빼고 '실시간 갱신 ● 시각'만 남긴다(자동 갱신이므로 누를 필요 없음)
  if (/<span class="brand-sub">[^<]*<\/span>/.test(html)) {
    html = html.replace(/\s*<span class="brand-sub">[^<]*<\/span>/, "");
    changes.push("머리: 부제 문구 제거");
  }
  for (const [k, what] of [["오늘", "날짜"], ["현재", "시계"]]) {
    const a = `<div><dt>${k}</dt>`;
    if (html.includes(a)) { html = html.replace(a, `<div hidden><dt>${k}</dt>`); changes.push(`머리 상태: ${what} 칸 숨김(자리 순서 유지)`); }
  }
  if (html.includes("<dt>최종 수집</dt>")) {
    html = html.replace("<dt>최종 수집</dt>", "<dt>실시간 갱신</dt>").replace('id="refreshBtn" title="지금 다시 불러오기"', 'id="refreshBtn" title="1분마다 자동으로 새 자료를 확인합니다 · 누르면 지금 바로"');
    changes.push("머리 상태: '최종 수집' → '실시간 갱신'(자동)");
  }
  if (!html.includes('property="og:image"')) {
    const loc = must(/(<meta property="og:url" content="[^"]*">)/, html, "og:url 메타");
    html = html.replace(loc[1], `${loc[1]}\n<meta property="og:image" content="https://gukjeong-hannune.vercel.app/og/site.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">`);
    changes.push("머리: 공유 이미지(og/site.png 1200×630) 연결");
  }
  if (html.includes('<span class="nt-k">국정 온도</span>')) {
    html = html.replace('<span class="nt-k">국정 온도</span>', '<span class="nt-k">보도 집중도</span>');
    changes.push("위쪽 탭 줄: '국정 온도' → '보도 집중도'(국정 평가로 읽히지 않게)");
  }
  // 경제: 시장 분석 + 거시경제 읽기를 한 탭으로. 아래 탭 막대는 종합·해외·경제·부동산·브리핑·더보기
  if (html.includes('data-view="street"')) {
    const swap = (a, b, what) => { if (!html.includes(a)) throw new Error(`기준 표지를 찾지 못함: ${what}`); html = html.replace(a, b); };
    swap('    <a href="?v=macro" role="tab" data-view="macro" aria-selected="false">거시경제 읽기</a>\n', "", "위쪽 탭 줄 거시경제 읽기");
    swap('<a href="?v=street" role="tab" data-view="street" aria-selected="false">시장 분석</a>', '<a href="?v=economy" role="tab" data-view="economy" aria-selected="false">경제</a>', "위쪽 탭 줄 시장 분석");
    swap('<a href="?v=street" data-view="street">', '<a href="?v=economy" data-view="economy">', "아래 탭 막대 시장");
    swap('<span>시장</span></a>', '<span>경제</span></a>', "아래 탭 막대 시장 이름");
    const macroTab = must(/  <a href="\?v=macro" data-view="macro">[\s\S]*?<\/a>\n/, html, "아래 탭 막대 거시경제")[0];
    html = html.replace(macroTab, '  <a href="/brief/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg><span>브리핑</span></a>\n');
    swap('<li><a href="?v=street" data-view="street"><b>시장 분석</b><span>미국장·한국장 · 우량주 · 분봉 차트</span></a></li>', '<li><a href="?v=economy" data-view="economy"><b>경제</b><span>시장 분석 · 우량주 · 한국은행 지표 · 이슈노트</span></a></li>', "전체 메뉴 시장 분석");
    html = html.replace(/\s*<li><a href="\?v=macro" data-view="macro">[\s\S]*?<\/li>/, "");
    changes.push("경제: 시장 분석과 거시경제 읽기를 한 탭으로(옛 주소도 경제로) · 아래 탭 막대에 브리핑");
  }
  // 탐색 3.1: 위쪽 탭 줄·전체 메뉴를 NAV 표로 다시 만든다(멱등 — 같은 표면 같은 결과). 국정 온도 칸(nav-temp)은 그대로 둔다
  {
    const tl = must(/(<div class="views-in" role="tablist"[^>]*>)([\s\S]*?)(\n    <a href="[^"]*" class="nav-temp"[\s\S]*?<\/a>)?(\n  <\/div>\n<\/nav>)/, html, "위쪽 탭 줄");
    const next = `<div class="views-in" role="tablist" data-nav="${NAV_V}">\n${navTabs()}${tl[3] || ""}${tl[4]}`;
    if (tl[0] !== next) { html = html.replace(tl[0], () => next); changes.push("위쪽 탭 줄: 묶음 순서(보도·의정·시장·기회·해외·검증) · 의정 묶음에 '민주당'·'여성·청년' · '출처 분석' 맨 오른쪽 고정"); }
    const sl = must(/(<header class="sh-h">[\s\S]*?<\/header>\n)([\s\S]*?)(\n    <div class="sh-tools">)/, html, "전체 메뉴 목록");
    const list = navSheet();
    if (sl[2] !== list) { html = html.replace(sl[0], () => `${sl[1]}${list}${sl[3]}`); changes.push("전체 메뉴: 같은 묶음 제목으로 나눠 다시 배치(민주당·여성·청년·스타트업 포함)"); }
const tb = must(/(<nav class="tabbar"[^>]*>\n)([\s\S]*?)(\n  <button type="button" id="moreBtn")/, html, "아래 탭 막대");
    const bar = DEFAULT_TABS.map((id) => `  ${tabLink(id)}`).join("\n");
    if (tb[2] !== bar) { html = html.replace(tb[0], () => `${tb[1]}${bar}${tb[3]}`); changes.push("아래 탭 막대: 종합·민주당·여성·청년·경제·브리핑(해외·부동산은 전체 메뉴에 그대로 — '아래 탭 고르기'로 바꿀 수 있음)"); }
  }
  if (!html.includes('id="gkLead"')) {
    const banner = must(/(\n  )(<section class="banner" aria-labelledby="banner-h">)/, html, "첫 화면 청와대 배너");
    html = html.replace(banner[0], `${banner[1]}<section class="gk-lead" id="gkLead" aria-label="메인 헤드라인" aria-live="off"><p class="gl-k"><span class="gl-tag">메인 헤드라인</span><span>지금 가장 많이 다룬 보도</span></p><p class="gl-none">보도를 불러오는 중입니다</p></section>\n${banner[1]}${banner[2]}`);
    changes.push("첫 화면: 청와대 배너 위 '메인 헤드라인'(가장 많이 다룬 보도 1건 · 원문 바로가기)");
  }
  if (!html.includes('id="gfFlow"')) {
    const atlas = must(/\n    <section class="atlas" id="atlas"[\s\S]*?\n    <\/section>\n/, html, "해외 탭 세계 권력 지형 묶음")[0];
    let g = html.replace(atlas, "\n");
    const head = must(/(<section id="v-global"[^>]*>\s*<header class="vh">[\s\S]*?<\/header>)/, g, "해외 탭 머리")[1];
    g = g.replace(head, `${head}\n    <section class="gf" id="gfFlow" aria-labelledby="gf-h" aria-live="off"></section>`);
    const tail = must(/(<div id="globalBody" class="gt-body"><\/div>)(\n  <\/section>)/, g, "해외 탭 기사 목록 끝");
    html = g.replace(tail[0], `${tail[1]}${atlas.replace(/\n$/, "")}${tail[2]}`);
    changes.push("해외 탭: 머리 아래 '세계 보도 흐름' 자리, 세계 권력 지형은 기사 목록 아래로");
  }
  if (html.includes(OLD_NAME)) {
    html = rebrand(html);
    changes.push(`이름: '${OLD_NAME}' → '${NEW_NAME}'(제목·메타·머리·바닥글, 조사 맞춤)`);
  }
  return { html, changes };
}

// 모듈 페이지(브리핑·공직자 재산 동향)의 머리 탐색을 운영 홈과 똑같이 맞춘다 — 메뉴가 바뀌어도 한 번 돌리면 따라온다.
// <!-- shell:views --> … <!-- /shell:views --> 처럼 표지 사이만 갈아 끼운다. app.js 가 없는 페이지이므로 data-view 를 빼고 주소를 절대 경로로.
export const MODULE_PAGES = { "briefing/index.html": "/briefing/", "officials/index.html": "/officials/", "elections/index.html": "/elections/", "brief/index.html": "/brief/", "ask/index.html": "/ask/", "startup/index.html": "/startup/", "party/index.html": "/party/", "agenda/index.html": "/agenda/" };
export function shellBlocks(indexHtml, active) {
  const grab = (re, what) => must(re, indexHtml, what)[0];
  const abs = (h) => h.replace(/ data-view="[^"]*"/g, "").replace(/ data-home(?=[\s>])/g, "").replace(/href="\.\/"/g, 'href="/"').replace(/href="\?/g, 'href="/?');
  let views = abs(grab(/<nav class="views"[\s\S]*?<\/nav>/, "위쪽 탭 줄"))
    .replace(/\s*<a [^>]*class="nav-temp"[\s\S]*?<\/a>/, "")
    .replace(/aria-selected="true"/g, 'aria-selected="false"')
    .replace(new RegExp(`(<a href="${active}" role="tab") aria-selected="false"`), '$1 aria-selected="true"');
  let tabbar = abs(grab(/<nav class="tabbar"[\s\S]*?<\/nav>/, "아래 탭 막대")).replace(/ aria-current="page"/g, "");
  // 이 페이지가 아래 탭 막대에 있으면(브리핑) 그 칸을 켜고, 없으면 '더보기'를 켠다
  const at = new RegExp(`<a href="${active}"(?=[\\s>])`);
  tabbar = at.test(tabbar) ? tabbar.replace(at, (m) => `${m} aria-current="page"`) : tabbar.replace(/(<button type="button" id="moreBtn")/, "$1 data-on");
  const sheet = abs(grab(/<dialog id="moreSheet"[\s\S]*?<\/dialog>/, "전체 메뉴 시트")).replace(/ aria-current="page"/g, "").replace(new RegExp(`<a href="${active}">`), `<a href="${active}" aria-current="page">`);
  return { views, tabbar, sheet };
}
export function syncShell(pageHtml, indexHtml, active) {
  const blocks = shellBlocks(indexHtml, active);
  let out = pageHtml, n = 0;
  for (const [k, v] of Object.entries(blocks)) {
    const re = new RegExp(`(<!-- shell:${k} -->)[\\s\\S]*?(<!-- /shell:${k} -->)`);
    if (!re.test(out)) continue;
    const next = out.replace(re, `$1\n${v}\n$2`);
    if (next !== out) n++;
    out = next;
  }
  return { html: out, changed: n > 0 };
}

// app.js 고리: 정확히 한 번 나오는 문장만 바꾼다. 표지를 못 찾으면 아무것도 쓰지 않고 멈춘다(운영 코드가 바뀌었다는 뜻).
// 고리가 가리키는 window.__* 가 없으면(공용 계층을 안 실은 배포) 원래 동작 그대로다.
export const APP_PATCHES = [
  { id: "sgDup", desc: "경제 움직임: 사유가 '하루 ±n%'뿐이면 오른쪽 등락과 같은 숫자를 두 번 쓰지 않는다",
    find: '<span class="sg-t">${esc(g.text)}</span>',
    repl: '${/^하루 [+\\-−]?[\\d.,]+%$/.test(String(g.text).trim()) ? \'\' : `<span class="sg-t">${esc(g.text)}</span>`}' },
  { id: "escEntity", desc: "원문에 남은 HTML 개체(&middot; &nbsp; &amp; 등)를 글자로 풀고 나서 이스케이프 — 화면에 '&middot;'가 그대로 보이던 문제",
    find: "const esc = (s) => String(s).replace(/[&<>\"']/g,",
    repl: "const ENT_ = { amp: '&', lt: '<', gt: '>', quot: '\"', apos: \"'\", nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', bull: '•' };\nconst unent = (s) => String(s).replace(/&(#x[0-9a-f]+|#\\d+|[a-z]+);/gi, (m, k) => { if (k[0] !== '#') return ENT_[k.toLowerCase()] ?? m; const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; });\nconst esc = (s) => unent(s).replace(/[&<>\"']/g," },
  { id: "countUp", desc: "숫자 세기를 모션 계층에 연결(바뀐 값만 움직임)",
    find: "function countUp(root) {", repl: "function countUp(root) {\n  if (window.__moCount) return window.__moCount(root);" },
  { id: "poll", desc: "1분마다 조건부 확인(ETag → 바뀌지 않았으면 304, 본문 없음)",
    find: "const REFRESH_MS = 5 * 60 * 1000; // 서버 CDN 캐시(5분)와 맞춤",
    repl: "const REFRESH_MS = 60 * 1000; // gk:poll 조건부 확인 — 바뀌지 않았으면 서버가 304 로 본문 없이 답한다" },
  { id: "revalidate", desc: "자료 요청을 재검증(no-cache)으로 — 같은 판이면 다시 받지 않는다",
    find: "const res = await fetch(src, { cache: 'no-store', signal: AbortSignal.timeout(ms) });",
    repl: "const res = await fetch(src, { cache: /[?&]t=/.test(src) ? 'no-store' : 'no-cache', signal: AbortSignal.timeout(ms) }); // gk:revalidate" },
  { id: "sameGen", desc: "같은 세대 자료는 다시 그리지 않음(깜빡임·숫자 재생 방지)",
    find: "const newer = (d) => !state.data || Date.parse(d.generatedAt) >= Date.parse(state.data.generatedAt);",
    repl: "const newer = (d) => !state.data || Date.parse(d.generatedAt) > Date.parse(state.data.generatedAt) || (state.data.stale && !d.stale); // gk:sameGen" },
  { id: "show", desc: "새 자료를 읽던 자리를 지키며 그리고 'gk:data' 알림",
    find: "function show(d) { if (!newer(d)) return false; state.data = d; renderAll(); refreshQuotes(); return true; }",
    repl: "function show(d) { if (!newer(d)) return false; const prev = state.data; state.data = d; (window.__gkKeep || ((f) => f()))(renderAll); refreshQuotes(); window.__gkLast = { d, prev }; dispatchEvent(new CustomEvent('gk:data', { detail: window.__gkLast })); return true; }" },
  { id: "saveOnce", desc: "같은 판을 1분마다 기기에 다시 저장하지 않음",
    find: "const livePromise = fetchData(live).then((d) => { show(d); saveDash(d); freshenInBackground(d); return true; }).catch(() => false);",
    repl: "const livePromise = fetchData(live).then((d) => { if (show(d)) saveDash(d); freshenInBackground(d); return true; }).catch(() => false); // gk:saveOnce" },
  { id: "noBuster", desc: "뒤에서 새로 받기에 캐시 우회(?t=) 제거 — 낡은 화면마다 서버 전체 재생성(약 20초)을 일으키지 않게",
    find: "fetchData(`/api/dashboard?t=${Date.now()}`, 55000).then((n) => { if (!n.stale && show(n)) saveDash(n); }).catch(() => {});",
    repl: "fetchData('/api/dashboard', 55000).then((n) => { if (!n.stale && show(n)) saveDash(n); }).catch(() => {}); // gk:noBuster" },
  { id: "bgFresh", desc: "뒤에서 새로 받기 기준을 6분→2분으로(누르지 않아도 늘 최신)",
    find: "if (refreshing || Date.now() - Date.parse(d.generatedAt) < 6 * 60 * 1000 || Date.now() - bgAt < 5 * 60 * 1000) return;",
    repl: "if (refreshing || Date.now() - Date.parse(d.generatedAt) < 2 * 60 * 1000 || Date.now() - bgAt < 90 * 1000) return; // gk:bgFresh" },
  { id: "forceEvt", desc: "직접 새로고침도 'gk:data' 알림",
    find: "state.data = d; renderAll(); refreshQuotes(); saveDash(d); bgAt = Date.now();",
    repl: "const prev = state.data; state.data = d; (window.__gkKeep || ((f) => f()))(renderAll); refreshQuotes(); saveDash(d); bgAt = Date.now(); window.__gkLast = { d, prev }; dispatchEvent(new CustomEvent('gk:data', { detail: window.__gkLast }));" },
  { id: "ago", desc: "갱신 시각의 '(N분 전)'을 좁은 화면에서 접을 수 있게",
    find: "$('updated').textContent = `${fmt.hm.format(new Date(d.generatedAt))} (${ago(d.generatedAt)})`;",
    repl: "$('updated').innerHTML = `${fmt.hm.format(new Date(d.generatedAt))}<span class=\"gk-ago\"> (${esc(ago(d.generatedAt))})</span>`;" },
  { id: "banner", desc: "첫 화면 제목에서 취임 경과 제거(날짜만)",
    find: "$('banner-h').textContent = `${fmt.date.format(new Date())}, ${$('term').textContent}`;",
    repl: "$('banner-h').textContent = fmt.date.format(new Date()); // gk:banner" },
  { id: "globalEvt", desc: "해외 자료를 받으면 'gk:global' 알림(세계 보도 흐름이 같은 자료를 쓴다 — 두 번 받지 않음)",
    find: "      gstate.data = d; gstate.at = Date.now();\n      break;",
    repl: "      gstate.data = d; gstate.at = Date.now(); window.__gkGlobal = d; dispatchEvent(new CustomEvent('gk:global', { detail: d }));\n      break;" },
  { id: "atlasLazy", desc: "세계 권력 지형(지도)은 아래로 옮겼으므로 화면 가까이 왔을 때 불러옴",
    find: "  if (v === 'global') { loadGlobal(); mountAtlasLazy(); }",
    repl: "  if (v === 'global') { loadGlobal(); const at = $('atlas'); if (atlasMod || !at || !('IntersectionObserver' in window)) mountAtlasLazy(); else if (!at.__io) { at.__io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { at.__io.disconnect(); at.__io = null; mountAtlasLazy(); } }, { rootMargin: '200px 0px' }); at.__io.observe(at); } } // gk:atlasLazy" },
  { id: "econViews", desc: "경제 보기 등록",
    find: "const VIEWS = ['home', 'global', 'policy', 'macro', 'street', 'world', 'compare', 'sources', 'realty'];",
    repl: "const VIEWS = ['home', 'global', 'policy', 'macro', 'street', 'world', 'compare', 'sources', 'realty', 'economy']; // gk:economy" },
  { id: "econShow", desc: "경제 보기에서 시장 분석·거시경제 읽기를 함께 표시",
    find: "  for (const id of ['global', 'policy', 'macro', 'street', 'world', 'compare', 'sources', 'realty']) $(`v-${id}`).hidden = v !== id;",
    repl: "  for (const id of ['global', 'policy', 'macro', 'street', 'world', 'compare', 'sources', 'realty']) $(`v-${id}`).hidden = !(v === id || (v === 'economy' && (id === 'street' || id === 'macro'))); document.body.dataset.gkView = v; // gk:economy" },
  { id: "econRender", desc: "경제 보기 그리기",
    find: "  if (v === 'street') renderStreet();\n",
    repl: "  if (v === 'street') renderStreet();\n  if (v === 'economy') { renderStreet(); renderMacro(); }\n" },
  { id: "econLoaded", desc: "시장 자료 도착 시 경제 보기도 다시 그림",
    find: "    if (state.view === 'street') renderStreet();",
    repl: "    if (state.view === 'street' || state.view === 'economy') renderStreet();" },
  { id: "econTimer", desc: "경제 보기에서도 시장 2분 갱신",
    find: "setInterval(() => { if (state.view === 'street' && !document.hidden) loadStreet(true); }, 120000);",
    repl: "setInterval(() => { if ((state.view === 'street' || state.view === 'economy') && !document.hidden) loadStreet(true); }, 120000);" },
  { id: "econRefresh", desc: "새로고침 단추가 경제 보기의 시장 자료도 다시 받음",
    find: "      state.view === 'street' ? loadStreet(true) : Promise.resolve(sstate.at = 0),",
    repl: "      (state.view === 'street' || state.view === 'economy') ? loadStreet(true) : Promise.resolve(sstate.at = 0)," },
  { id: "econTabs", desc: "아래 탭 막대 보기 목록(경제)",
    find: "const TAB_VIEWS = ['home', 'global', 'street', 'realty', 'macro'];",
    repl: "const TAB_VIEWS = ['home', 'global', 'economy', 'realty']; // gk:economy" },
  { id: "tabsLive", desc: "아래 탭 막대를 사람이 고른 칸 기준으로 판단(고정 목록 대신 지금 놓인 칸)",
    find: "  $('moreBtn').toggleAttribute('data-on', !TAB_VIEWS.includes(v));",
    repl: "  $('moreBtn').toggleAttribute('data-on', !document.querySelector(`.tabbar [data-view=\"${v}\"]`)); // gk:tabs" },
  { id: "econClick", desc: "시장·거시경제 링크는 경제 보기로(거시경제는 그 자리로 이동)",
    find: "  if (v) { e.preventDefault(); state.view = v.dataset.view; writeURL(true); transition(() => { renderViewSwitch(); }); return; }",
    repl: "  if (v) { e.preventDefault(); const want = v.dataset.view; state.view = ({ street: 'economy', macro: 'economy' })[want] || want; writeURL(true); transition(() => { renderViewSwitch(); if (want === 'macro') $('v-macro')?.scrollIntoView(); }); return; } // gk:economy" },
  { id: "econURL", desc: "옛 주소 ?v=street·?v=macro 는 경제로",
    find: "  state.view = p.get('v') || 'home';",
    repl: "  state.view = ({ street: 'economy', macro: 'economy' })[p.get('v')] || p.get('v') || 'home'; // gk:economy" },
  { id: "mline", desc: "부동산 추이 차트를 칸 폭에 맞춰 그림(이름표·눈금 겹침 방지)",
    find: "function multiLine(series, { W = 520, H = 230, pt = 16, pb = 40 } = {}) {",
    repl: "function multiLine(series, { W = 520, H = 230, pt = 16, pb = 40 } = {}) {\n  const gk = window.__gkMultiLine?.(series, $('reTrend')); if (gk) return gk;" },
];
export function patchApp(js) {
  const changes = [];
  for (const p of APP_PATCHES) {
    if (js.includes(p.repl)) continue;
    const n = js.split(p.find).length - 1;
    if (n !== 1) throw new Error(`기준 표지를 찾지 못함: app.js ${p.id} (${n}곳) — 운영 app.js 가 바뀌었는지 확인`);
    js = js.replace(p.find, () => p.repl);
    changes.push(`app.js: ${p.desc}`);
  }
  if (js.includes(OLD_NAME)) { js = rebrand(js); changes.push(`app.js: 이름 '${NEW_NAME}'(복사 문구 등)`); }
  return { js, changes };
}

// style.css: 지도 시간 막대의 눈금(.tk)이 부동산 '많이 나온 말' 목록(ol.tk)까지 떠 있게 만들던 이름 충돌을 범위로 묶는다
export const STYLE_PATCHES = [
  { id: "tk", desc: "지도 눈금 .tk 를 .at-ticks 안으로 한정(부동산 키워드 목록 겹침의 원인)",
    find: ".tk { position: absolute; top: 0; width: 1px; height: 6px; background: #6f98ae; }\n.tk-o {",
    repl: ".at-ticks .tk { position: absolute; top: 0; width: 1px; height: 6px; background: #6f98ae; }\n.at-ticks .tk-o {" },
];
// api/dashboard.js: CDN 보관을 5분→1분으로. 만료 뒤에는 이전 판을 즉시 주고 뒤에서 새로 모은다(SWR) — 화면은 기다리지 않는다
export const API_PATCHES = [
  { id: "dashTtl", desc: "CDN 보관 5분→1분(뒤에서 새로 모음) — 1분 확인 주기와 맞춤",
    find: "res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=300, stale-while-revalidate=900');",
    repl: "res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=900'); // gk:dashTtl" },
];
export function patchApi(js) {
  const changes = [];
  for (const p of API_PATCHES) {
    if (js.includes(p.repl)) continue;
    const n = js.split(p.find).length - 1;
    if (n !== 1) throw new Error(`기준 표지를 찾지 못함: api/dashboard.js ${p.id} (${n}곳)`);
    js = js.replace(p.find, () => p.repl);
    changes.push(`api/dashboard.js: ${p.desc}`);
  }
  return { js, changes };
}

// vercel.json: 원천을 차례로 읽는 함수는 첫 수집이 길다 — 실행 시간 상한을 넉넉히
export const SLOW_API = { "api/desk.mjs": 60 };
// 동향 API 셋은 함수 하나(api/desk.mjs)가 맡는다 — 함수 수 상한(12개) 때문. 주소는 rewrites 로 그대로 둔다
export const DESK_API = ["party", "agenda", "startup"];
export const OPP_REWRITES = [{ source: "/o/:id", destination: "/api/opportunities?share=:id" }, { source: "/api/ask", destination: "/api/opportunities?ask=1" }];
export function patchVercel(text) {
  const cfg = JSON.parse(text), changes = [];
  if (!cfg.functions) return { text, changes };      // 상한을 따로 두지 않는 배포는 그대로
  for (const n of DESK_API) if (cfg.functions[`api/${n}.mjs`]) { delete cfg.functions[`api/${n}.mjs`]; changes.push(`vercel.json: 합쳐진 api/${n}.mjs 설정 제거`); }
  for (const [f, sec] of Object.entries(SLOW_API)) {
    if (cfg.functions[f]?.maxDuration >= sec) continue;
    cfg.functions[f] = { ...cfg.functions[f], maxDuration: sec };
    changes.push(`vercel.json: ${f} 실행 시간 상한 ${sec}초`);
  }
  for (const n of DESK_API) {
    if (cfg.rewrites?.some((r) => r.source === `/api/${n}`)) continue;
    cfg.rewrites = [...(cfg.rewrites || []), { source: `/api/${n}`, destination: `/api/desk?of=${n}` }];
    changes.push(`vercel.json: /api/${n} → api/desk.mjs`);
  }
  // 공고 공유 미리보기(/o/<id>)·기회 묻기(/api/ask)도 기회 함수(api/opportunities.mjs) 하나가 맡는다 — 같은 상한 때문
  for (const r of OPP_REWRITES) {
    if (cfg.rewrites?.some((x) => x.source === r.source)) continue;
    cfg.rewrites = [...(cfg.rewrites || []), r];
    changes.push(`vercel.json: ${r.source} → api/opportunities.mjs`);
  }
  return { text: changes.length ? `${JSON.stringify(cfg, null, 2)}\n` : text, changes };
}

export function patchStyle(css) {
  const changes = [];
  for (const p of STYLE_PATCHES) {
    if (css.includes(p.repl)) continue;
    const n = css.split(p.find).length - 1;
    if (n !== 1) throw new Error(`기준 표지를 찾지 못함: style.css ${p.id} (${n}곳)`);
    css = css.replace(p.find, () => p.repl);
    changes.push(`style.css: ${p.desc}`);
  }
  return { css, changes };
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--pages") {
  // 저장소 안 모듈 페이지만 맞춘다: node scripts/integrate.mjs --pages <통합 패치가 적용된 운영 index.html>
  const indexHtml = await readFile(process.argv[3], "utf8");
  const repo = new URL("..", import.meta.url);
  for (const [rel, href] of Object.entries(MODULE_PAGES)) {
    const file = new URL(rel, repo);
    const r = syncShell(await readFile(file, "utf8"), indexHtml, href);
    if (r.changed) { await writeFile(file, r.html); console.log(`· ${rel}: 머리 탐색을 운영 홈과 맞춤`); }
  }
  process.exit(0);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2];
  if (!root) { console.error("사용법: node scripts/integrate.mjs <운영 소스 폴더> [--dry]"); process.exit(1); }
  const dry = process.argv.includes("--dry");
  const idx = join(root, "index.html"), app = join(root, "assets/app.js"), sty = join(root, "assets/style.css");
  const a = patchIndex(await readFile(idx, "utf8"));
  const b = patchApp(await readFile(app, "utf8"));
  const c = patchStyle(await readFile(sty, "utf8"));
  const dashFile = join(root, "api/dashboard.js");
  const d = patchApi(await readFile(dashFile, "utf8"));
  c.changes.push(...d.changes);
  const vcFile = join(root, "vercel.json");
  const vc = await readFile(vcFile, "utf8").then(patchVercel, () => ({ changes: [] }));
  a.changes.push(...vc.changes);
  // 이름만 바뀌는 운영 파일: 세계 지도 복사 문구(atlas.js) · 홈 화면 앱 이름(manifest) · 스타일 머리 주석
  const named = [];
  for (const rel of ["assets/atlas.js", "manifest.webmanifest", "assets/style.css"]) {
    const f = join(root, rel);
    const t = rel === "assets/style.css" ? c.css : await readFile(f, "utf8").catch(() => null);
    if (t == null || !t.includes(OLD_NAME)) continue;
    if (rel === "assets/style.css") { c.css = rebrand(c.css); c.changes.push("style.css: 이름(머리 주석)"); continue; }
    named.push([f, rebrand(t)]); c.changes.push(`${rel}: 이름 '${NEW_NAME}'`);
  }
  const pages = [];
  for (const [rel, href] of Object.entries(MODULE_PAGES)) {
    const file = join(root, rel);
    const html = await readFile(file, "utf8").catch(() => null);
    if (html == null) continue;
    const r = syncShell(html, a.html, href);
    if (r.changed) { pages.push([file, r.html]); a.changes.push(`${rel}: 머리 탐색을 운영 홈과 맞춤`); }
  }
  for (const x of [...a.changes, ...b.changes, ...c.changes]) console.log(`· ${x}`);
  if (!a.changes.length && !b.changes.length && !c.changes.length) console.log("이미 적용되어 있습니다.");
  if (!dry) {
    if (a.html) await writeFile(idx, a.html);
    if (b.changes.length) await writeFile(app, b.js);
    if (c.changes.length) await writeFile(sty, c.css);
    if (d.changes.length) await writeFile(dashFile, d.js);
    if (vc.changes.length) await writeFile(vcFile, vc.text);
    for (const [f, t] of named) await writeFile(f, t);
    for (const [f, h] of pages) await writeFile(f, h);
  }
}
