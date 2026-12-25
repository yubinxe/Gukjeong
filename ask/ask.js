// 기회 묻기 — 수집한 공고에 묻고 답하기 (의존성 0). 자료: POST /api/ask (text/event-stream)
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const KD = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
const KEY = 'ak-thread-v1';
const ss = { get() { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { return []; } }, set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v.slice(-24))); } catch { /* 저장 불가 */ } } };

const log = $('#akLog'), form = $('#akForm'), input = $('#akIn'), sendBtn = $('#akSend');
const S = { thread: ss.get().filter((m) => m && m.content && !m.pending), busy: null, mode: null };
const FOLLOW = ['그중 마감 가까운 것만', '그중 무료인 것', '그중 강남·서초에서 열리는 것'];

$('#akDate').textContent = `기회 묻기 · ${KD.format(new Date())}`;

/* ── 상태 줄: 지금 열린 공고 수 · 기준 시각 ── */
(async () => {
  const d = await window.__ak;
  const st = $('#akSt');
  if (!d?.feed) { st.innerHTML = '<span class="sdot"></span><span>공고 수를 아직 못 읽었습니다 · 질문은 할 수 있습니다</span>'; return; }
  const ok = (d.sources || []).filter((s) => s.ok).length;
  st.innerHTML = `<span class="sdot ok"></span><span>지금 열린 공고 <b>${d.feed.length}</b>건</span><span>${esc(KT.format(new Date(d.generatedAt)))} 기준 · 게시판 ${ok}/${(d.sources || []).length}곳</span><span><a href="/brief/">브리핑에서 보기</a></span>`;
})();

/* ── 답 그리기: 줄머리 '- '는 목록, [O3]은 각주 번호, 근거 공고는 답 아래 ── */
function renderAnswer(text, items, order) {
  const num = (n) => { if (!order.includes(n)) order.push(n); return order.indexOf(n) + 1; };
  const inline = (s) => esc(s).replace(/\s*\[(O\d+)\]/g, (m, n) => (items[n] ? `<sup><a href="#ak-${esc(n)}" data-fn="${esc(n)}" aria-label="근거 공고 ${num(n)}">${num(n)}</a></sup>` : ''));
  const out = []; let ul = null;
  for (const raw of String(text).split('\n')) {
    const l = raw.trim();
    if (!l) { ul = null; continue; }
    const li = l.match(/^[-•·*]\s+(.*)$/);
    if (li) { if (!ul) { ul = []; out.push(ul); } ul.push(inline(li[1])); }
    else { ul = null; out.push(`<p>${inline(l.replace(/\*\*/g, ''))}</p>`); }
  }
  return out.map((b) => (Array.isArray(b) ? `<ul>${b.map((x) => `<li>${x}</li>`).join('')}</ul>` : b)).join('');
}
function sources(items, order, idBase) {
  if (!order.length) return '';
  return `<div class="ak-src"><p>근거 공고 ${order.length}건 · 누르면 상세가 열립니다</p>${order.map((n, i) => {
    const x = items[n]; if (!x) return '';
    const hot = /^D-[0-3]$|오늘 마감/.test(x.dday || '');
    const href = x.id ? `/brief/#o=${encodeURIComponent(x.id)}` : x.url;
    return `<a id="ak-${esc(n)}${idBase}" href="${esc(href)}"${x.id ? '' : ' target="_blank" rel="noopener noreferrer"'}><span class="fn">${i + 1}</span>
      <span class="th" aria-hidden="true">${esc((x.org || '·').replace(/^(더불어민주당|서울특별시|서울청년포털|서초구청|강남구청|서울시)\s*/, '').slice(0, 1))}${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>
      <span class="bd"><span class="ti">${esc(x.title)}</span><span class="me">${esc([x.org, x.when, x.place].filter(Boolean).join(' · '))}</span></span>
      ${x.dday ? `<span class="pill${hot ? ' hot' : ''}">${esc(x.dday)}</span>` : ''}</a>`;
  }).join('')}</div>`;
}
function draw() {
  $('#akSugg').hidden = S.thread.length > 0;
  $('#akNew').hidden = !S.thread.length;
  log.innerHTML = S.thread.map((m, i) => {
    if (m.role === 'user') return `<li><p class="ak-me">${esc(m.content)}</p></li>`;
    const order = [], items = m.items || {};
    const body = m.error ? `<p class="ak-err">${esc(m.error)}</p>` : `<div class="ak-ans${m.pending ? ' is-wait' : ''}">${renderAnswer(m.content || '', items, order)}</div>`;
    const last = i === S.thread.length - 1 && !m.pending && !m.error;
    return `<li class="ak-bot">${body}${m.pending ? '' : sources(items, order, `-${i}`)}${last && order.length ? `<div class="ak-fol">${FOLLOW.map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}${m.note && !m.pending ? `<p class="ak-note">${esc(m.note)}</p>` : ''}</li>`;
  }).join('');
  // 각주 번호 → 그 답의 근거 공고 칸으로
  for (const a of log.querySelectorAll('a[data-fn]')) { const li = a.closest('li'); const i = [...log.children].indexOf(li); a.href = `#ak-${a.dataset.fn}-${i}`; }
  $('#akMode').textContent = S.mode == null ? '' : S.mode ? 'AI가 수집한 공고만 근거로 답합니다' : '공고 찾기로 답합니다 · AI 답변은 꺼져 있습니다';
}
let raf = 0;
const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); stick(); }); };
const stick = () => { const f = form.getBoundingClientRect().top, last = log.lastElementChild?.getBoundingClientRect().bottom ?? 0; if (last > f - 8) scrollBy({ top: last - f + 24 }); };

/* ── 보내기: 서버가 보내는 meta → delta… → done 을 그대로 그린다 ── */
async function ask(q) {
  q = String(q || '').trim();
  if (!q || S.busy) return;
  S.thread.push({ role: 'user', content: q });
  const bot = { role: 'assistant', content: '', pending: true, items: {} };
  S.thread.push(bot); draw(); stick();
  input.value = ''; grow();
  const ac = new AbortController(); S.busy = ac; sendBtn.classList.add('is-stop'); sendBtn.setAttribute('aria-label', '멈추기');
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac.signal,
      body: JSON.stringify({ messages: S.thread.filter((m) => !m.pending && !m.error).slice(-12).map(({ role, content }) => ({ role, content })) }) });
    if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw new Error(j.error || `응답 ${r.status}`); }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await rd.read();
      if (value) buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = chunk.match(/^event: (\w+)/m)?.[1], data = chunk.match(/^data: (.*)$/m)?.[1];
        if (!ev || !data) continue;
        const m = JSON.parse(data);
        if (ev === 'meta') { S.mode = !!m.ai; bot.items = Object.fromEntries((m.items || []).map((x) => [x.n, x])); }
        else if (ev === 'delta') { bot.content += m.t; soon(); }
        else if (ev === 'done') { bot.note = m.stop === 'fallback' && S.mode ? 'AI 답변이 끊겨 공고 찾기 결과로 답했습니다' : ''; }
        else if (ev === 'error') { bot.error = m.message; }
      }
      if (done) break;
    }
  } catch (e) {
    if (e.name === 'AbortError') { if (!bot.content) bot.error = '답을 멈췄습니다.'; }
    else bot.error = `${e.message || '답을 받지 못했습니다'} — 잠시 뒤 다시 물어봐 주세요.`;
  } finally {
    bot.pending = false; S.busy = null; sendBtn.classList.remove('is-stop'); sendBtn.setAttribute('aria-label', '보내기');
    cancelAnimationFrame(raf); raf = 0; draw(); stick(); ss.set(S.thread); input.focus({ preventScroll: true });
  }
}

/* ── 입력: Enter 보내기(한글 조합 중에는 보내지 않음) · Shift+Enter 줄바꿈 · 높이 자동 ── */
const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(160, input.scrollHeight)}px`; sendBtn.disabled = !S.busy && !input.value.trim(); };
input.addEventListener('input', grow);
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); form.requestSubmit(); } });
form.addEventListener('submit', (e) => { e.preventDefault(); if (S.busy) { S.busy.abort(); return; } ask(input.value); });
document.addEventListener('click', (e) => {
  const q = e.target.closest('[data-q]');
  if (q) { ask(q.dataset.q); return; }
  if (e.target.closest('#akNew')) { S.busy?.abort(); S.thread = []; ss.set([]); S.mode = null; draw(); scrollTo({ top: 0, behavior: 'smooth' }); input.focus(); return; }
  const fn = e.target.closest('a[data-fn]');
  if (fn) {
    e.preventDefault();
    const t = document.getElementById(fn.getAttribute('href').slice(1));
    if (t) { t.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); t.classList.add('is-flash'); setTimeout(() => t.classList.remove('is-flash'), 1200); }
  }
});

/* 모듈 페이지 공통: 테마 · 전체 메뉴 */
(function shell() {
  const btn = $('#themeBtn');
  const label = () => { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; if (btn) btn.textContent = dark ? '밝게' : '어둡게'; return dark; };
  const toggle = () => { const next = label() ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('theme', next); } catch { /* 저장 불가 */ } label(); };
  btn?.addEventListener('click', toggle); label();
  const sh = $('#moreSheet');
  $('#moreBtn')?.addEventListener('click', () => sh?.showModal());
  sh?.addEventListener('click', (e) => { if (e.target === sh || e.target.closest('[data-close-sheet]')) sh.close(); });
  $('#sheetRefresh')?.addEventListener('click', () => location.reload());
  $('#sheetTheme')?.addEventListener('click', toggle);
})();

draw(); grow();
// 브리핑에서 넘어온 질문(?q=)은 바로 묻는다
const q0 = new URLSearchParams(location.search).get('q');
if (q0) { history.replaceState(null, '', location.pathname); ask(q0.slice(0, 600)); }
