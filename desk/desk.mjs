// 상황판 공용 화면 부품 — 민주당(/party/)·여성·청년(/agenda/)이 함께 쓴다 (의존성 0, 테스트: test/desk.test.mjs)
//   목록 한 줄 · 날짜 묶음 · 담기(보고함) · 보고용 정리(미리 보고 복사·공유) · 수집 원천
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '#');
const fmt = (o) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', ...o });
const HM = fmt({ hour: '2-digit', minute: '2-digit', hour12: false }), MD = fmt({ month: 'numeric', day: 'numeric' }), MDW = fmt({ month: 'long', day: 'numeric', weekday: 'long' });
const ymd = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
export const hm = (iso) => HM.format(new Date(iso));
export const today = (now = Date.now()) => MDW.format(new Date(now));
export function ago(iso, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(m)) return '';
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  if (m < 24 * 60) return `${Math.floor(m / 60)}시간 전`;
  return MD.format(new Date(iso));
}
export function dayLabel(iso, now = Date.now()) {
  const d = ymd(Date.parse(iso)), n = Math.round((Date.parse(ymd(now)) - Date.parse(d)) / 86400e3);
  return n <= 0 ? '오늘' : n === 1 ? '어제' : MDW.format(new Date(iso));
}
export const outlets = (e) => { const o = e.outlets?.length ? e.outlets : [e.outlet].filter(Boolean); return o.length > 1 ? `${o[0]} 외 ${o.length - 1}곳` : o[0] || ''; };

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
export { store };

/* ── 담기(보고함): 두 화면이 같은 보고함을 쓴다. 이 기기에만 저장 ── */
const KEY = 'gk-picks', MAX = 30;
export const picks = {
  all: () => { const v = store.get(KEY, []); return Array.isArray(v) ? v.filter((x) => x?.title && x?.link) : []; },
  has: (link) => picks.all().some((x) => x.link === link),
  toggle(x) { const l = picks.all(), i = l.findIndex((y) => y.link === x.link); if (i >= 0) l.splice(i, 1); else l.push(x); store.set(KEY, l.slice(-MAX)); return i < 0; },
  clear: () => store.set(KEY, []),
};

// 보고용 글: 제목·매체·시각을 그대로. 요약이나 평가를 지어 붙이지 않는다
export function memo(items, { title = '동향 보고', at = Date.now(), links = false } = {}) {
  const stamp = `${ymd(at).replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1. $2. $3.')} ${HM.format(new Date(at))} 기준`;
  const groups = new Map();
  for (const x of items) { const g = x.group || '주요 보도'; groups.set(g, [...(groups.get(g) || []), x]); }
  const out = [`[${title}] ${stamp}`];
  for (const [g, list] of groups) {
    out.push('', `■ ${g}`);
    list.forEach((x, i) => {
      out.push(`${i + 1}. ${x.title}`, `   - ${[x.src, x.at ? `${MD.format(new Date(x.at)).replace(/\s/g, '').replace(/\.$/, '')} ${x.day ? '' : HM.format(new Date(x.at))}`.trim() : ''].filter(Boolean).join(' · ')}`);
      if (links) out.push(`   - ${x.link}`);
    });
  }
  out.push('', '※ 공개된 보도·게시물의 제목을 옮긴 것으로, 인용 전 원문 확인이 필요합니다.');
  return out.join('\n');
}

/* ── 목록 ── */
const pickBtn = (x) => `<button type="button" class="ds-pick" data-pick="${esc(JSON.stringify(x))}" aria-pressed="${picks.has(x.link)}" aria-label="보고함에 담기"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 3.5h9v13L10 13l-4.5 3.5z"/></svg></button>`;
export function row(e, { tag = '', group = '', now = Date.now(), num = null } = {}) {
  const src = outlets(e), more = (e.related || []).filter((r) => r.link !== e.link);
  return `<li class="ds-it${num ? ' is-n' : ''}">
    ${num ? `<span class="ds-num" aria-hidden="true">${num}</span>` : ''}
    <div class="ds-bd">
      <a class="ds-a" href="${esc(safeUrl(e.link))}" target="_blank" rel="noopener"><span class="ds-ti">${esc(e.title)}</span></a>
      <p class="ds-me">${tag ? `<span class="ds-tag">${esc(tag)}</span>` : ''}<span>${esc(src)}</span><time datetime="${esc(e.lastAt || e.at)}">${ago(e.lastAt || e.at, now)}</time></p>
      ${more.length ? `<details class="ds-rel"><summary>같은 소식 ${e.count - 1}건</summary><ul>${more.map((r) => `<li><a href="${esc(safeUrl(r.link))}" target="_blank" rel="noopener">${esc(r.title)}</a><span>${esc(r.outlet || '')}</span></li>`).join('')}</ul></details>` : ''}
    </div>
    ${pickBtn({ title: e.title, link: e.link, src, at: e.lastAt || e.at, group })}</li>`;
}
export function officialRow(x, { group = '', label = '', now = Date.now() } = {}) {
  return `<li class="ds-it"><div class="ds-bd"><a class="ds-a" href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener"><span class="ds-ti">${esc(x.title)}</span></a>
    <p class="ds-me">${label ? `<span class="ds-tag">${esc(label)}</span>` : ''}<time datetime="${esc(x.at)}">${dayLabel(x.at, now)}</time></p></div>
    ${pickBtn({ title: x.title, link: x.link, src: label || group, at: x.at, day: true, group })}</li>`;
}
// 날짜별로 묶은 목록. limit 까지만 그리고 나머지는 '더 보기'
export function grouped(list, draw, { limit = 20, now = Date.now(), empty = '이 조건에 맞는 보도가 없습니다.' } = {}) {
  if (!list.length) return `<li class="ds-0">${esc(empty)}</li>`;
  let last = '', out = '';
  for (const e of list.slice(0, limit)) {
    const d = dayLabel(e.lastAt || e.at, now);
    if (d !== last) { out += `<li class="ds-day">${d}</li>`; last = d; }
    out += draw(e);
  }
  return out;
}
export const moreBtn = (n, shown) => (n > shown ? `<button type="button" class="ds-more" data-more>${Math.min(20, n - shown)}건 더 보기 <span>${shown} / ${n}</span></button>` : '');
export const chips = (opts, cur, key) => opts.map(([v, t, n]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-${key}="${esc(v)}">${esc(t)}${n != null ? `<span>${n}</span>` : ''}</button>`).join('');
export const skeleton = (n = 4) => Array.from({ length: n }, () => '<li class="ds-it ds-sk" aria-hidden="true"><div class="ds-bd"><i></i><i class="s"></i></div></li>').join('');
export function sources(list) {
  const ok = list.filter((s) => s.ok || s.stale).length;
  return `<summary><span>수집 원천</span><b class="${ok < list.length ? 'is-bad' : ''}">${ok}/${list.length} 응답</b></summary><ul>${list.map((s) => `<li class="${s.ok ? '' : 'bad'}"><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.name)}</a><span>${s.ok ? `${s.found}건` : s.stale ? `${hm(s.stale)} 수집분` : esc(s.error || `응답 ${s.status}`)}</span></li>`).join('')}</ul>`;
}

/* ── 보고함 막대 · 보고용 정리 창 ── */
export function toast(msg) {
  let t = document.querySelector('.ds-toast');
  if (!t) { t = document.createElement('p'); t.className = 'ds-toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t.__h); t.__h = setTimeout(() => t.classList.remove('on'), 2000);
}
async function copy(text, area) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 권한 없음 → 아래 */ }
  try { area.focus(); area.select(); return document.execCommand('copy'); } catch { return false; }
}
// getDefault(): 담은 것이 없을 때 쓸 이 화면의 주요 보도
export function mountMemo({ title, getDefault }) {
  const name = () => (typeof title === 'function' ? title() : title);
  const bar = document.createElement('div');
  bar.className = 'ds-bar'; bar.hidden = true;
  bar.innerHTML = '<p><b></b>건 담음</p><button type="button" data-memo-clear>비우기</button><button type="button" class="go" data-memo>보고용 정리</button>';
  const dlg = document.createElement('dialog');
  dlg.className = 'ds-dlg'; dlg.setAttribute('aria-labelledby', 'dsMemoH');
  dlg.innerHTML = `<div class="ds-pn"><span class="ds-grip" aria-hidden="true"></span><header><h2 id="dsMemoH">보고용 정리</h2><button type="button" class="ds-x" data-close aria-label="닫기">✕</button></header>
    <p class="ds-pnote"></p><textarea readonly spellcheck="false" aria-label="보고용 글"></textarea>
    <label class="ds-ck"><input type="checkbox"> 원문 주소도 넣기</label>
    <footer><button type="button" class="go" data-copy>복사</button><button type="button" data-share hidden>공유</button></footer></div>`;
  document.body.append(bar, dlg);
  const area = dlg.querySelector('textarea'), ck = dlg.querySelector('input'), share = dlg.querySelector('[data-share]');
  share.hidden = !navigator.share;
  const paint = () => { const mine = picks.all(), list = mine.length ? mine : getDefault(); area.value = memo(list, { title: name(), links: ck.checked }); dlg.querySelector('.ds-pnote').textContent = mine.length ? `담은 ${mine.length}건을 정리했습니다.` : `담은 것이 없어 지금 화면의 주요 보도 ${list.length}건을 정리했습니다.`; area.scrollTop = 0; };
  const sync = () => {
    const n = picks.all().length; bar.hidden = !n; bar.querySelector('b').textContent = n; document.body.classList.toggle('has-dsbar', !!n);
    document.querySelectorAll('[data-pick]').forEach((b) => { try { b.setAttribute('aria-pressed', picks.has(JSON.parse(b.dataset.pick).link)); } catch { /* 깨진 값 */ } });
  };
  document.addEventListener('click', async (ev) => {
    const p = ev.target.closest('[data-pick]');
    if (p) { let x; try { x = JSON.parse(p.dataset.pick); } catch { return; } const on = picks.toggle(x); sync(); toast(on ? '보고함에 담았습니다' : '보고함에서 뺐습니다'); return; }
    if (ev.target.closest('[data-memo]')) { paint(); dlg.showModal(); return; }
    if (ev.target.closest('[data-memo-clear]')) { picks.clear(); sync(); toast('보고함을 비웠습니다'); return; }
    if (ev.target === dlg || ev.target.closest('.ds-dlg [data-close]')) { dlg.close(); return; }
    if (ev.target.closest('[data-copy]')) { toast((await copy(area.value, area)) ? '복사했습니다' : '복사하지 못했습니다. 글을 길게 눌러 복사해 주세요'); return; }
    if (ev.target.closest('.ds-dlg [data-share]')) navigator.share({ title: name(), text: area.value }).catch(() => {});
  });
  ck.addEventListener('change', paint);
  addEventListener('storage', (e) => { if (e.key === KEY) sync(); });
  sync();
  return { sync };
}

/* ── 자료 받기: 실패하면 한 번 더, 그래도 안 되면 오류로 ── */
export async function load(url, ms = 45000) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`응답 ${r.status}`); return await r.json(); } catch (e) { if (i) throw e; await new Promise((r) => setTimeout(r, 800)); }
  }
}
// 여러 매체가 다룬 순. 하루가 지나면 하루에 한 곳씩 깎는다(서버의 '주요 보도'와 같은 잣대)
export const weigh = (e, now = Date.now()) => (e.outlets?.length || 1) - Math.max(0, (now - Date.parse(e.lastAt)) / 86400e3 - 1);
export const topOf = (list, n, now = Date.now()) => [...list].sort((a, b) => weigh(b, now) - weigh(a, now) || b.lastAt.localeCompare(a.lastAt)).slice(0, n);

/* ── 모듈 페이지 공통: 테마 · 전체 메뉴 ── */
export function shellPage() {
  // 따라오는 단추 줄의 자리: 실제로 위에 붙어 있는 머리·탭 줄 높이만큼(휴대폰에서는 머리가 붙지 않는다)
  const stick = () => { const h = ['header.bar', 'nav.views'].reduce((n, q) => { const el = document.querySelector(q), c = el && getComputedStyle(el); return n + (c && c.display !== 'none' && c.position === 'sticky' ? el.offsetHeight : 0); }, 0); document.documentElement.style.setProperty('--ds-top', `${h}px`); };
  stick(); addEventListener('resize', stick); document.fonts?.ready.then(stick);
  const $ = (s) => document.querySelector(s), btn = $('#themeBtn'), sh = $('#moreSheet');
  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const set = () => { if (btn) btn.textContent = dark() ? '밝게' : '어둡게'; };
  const flip = () => { const t = dark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* 저장 불가 */ } set(); };
  btn?.addEventListener('click', flip); set();
  $('#moreBtn')?.addEventListener('click', () => sh?.showModal());
  sh?.addEventListener('click', (e) => { if (e.target === sh || e.target.closest('[data-close-sheet]')) sh.close(); });
  $('#sheetRefresh')?.addEventListener('click', () => location.reload());
  $('#sheetTheme')?.addEventListener('click', flip);
}

// 막힌 원천이 있으면 건수 옆에 바로 알린다(원천 표까지 내려가지 않아도 알 수 있게)
export const shortfall = (d) => { const n = d.sources.filter((s) => !s.ok && !s.stale).length; return n ? `<span>${n}곳이 막혀 실제보다 적게 셌습니다</span>` : ''; };
