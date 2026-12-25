// 국정 상황판 · 스타트업 — 창업 생태계 (의존성 0). 자료: /api/startup (서울 리전, CDN 15분)
import { eok, eokParts, pct, compareCounts, explain, coverDays, weekendMismatch, PERIOD_LABEL } from './lib.mjs?v=3';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
const KD = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};
const KIND = { deal: '투자 유치', ipo: '상장', mna: '인수·합병', fund: '펀드·자본', policy: '정책·지원', crisis: '구조조정', global: '해외', scene: '생태계' };
const KIND_ORDER = ['all', 'deal', 'ipo', 'mna', 'fund', 'policy', 'crisis', 'global', 'scene'];
const S = { days: [1, 7, 30].includes(store.get('st-days', 7)) ? store.get('st-days', 7) : 7, kind: store.get('st-kind', 'all'), data: null, err: null, loading: false };

function ago(iso, now = Date.now()) {
  if (!iso) return '';
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  if (m < 24 * 60) return `${Math.round(m / 60)}시간 전`;
  return KD.format(new Date(iso));
}
const outlets = (e) => {
  const o = e.outlets?.length ? e.outlets : [e.outlet].filter(Boolean);
  return o.length > 1 ? `${esc(o[0])} 외 ${o.length - 1}곳` : esc(o[0] || '');
};
const inWin = (e) => e.firstAt && Date.parse(e.firstAt) > Date.parse(S.data.generatedAt) - S.days * 86400e3;

/* ── 기간 · 종류 선택 ── */
function seg(el, opts, cur, key) {
  el.innerHTML = opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-${key}="${v}">${t}</button>`).join('');
}
function renderTools() {
  seg($('#stDays'), [[1, '24시간'], [7, '7일'], [30, '30일']], S.days, 'days');
  const st = S.data?.stats?.[`d${S.days}`];
  seg($('#stKinds'), KIND_ORDER.map((k) => [k, k === 'all' ? `전체${st ? ` ${st.events}` : ''}` : `${KIND[k]}${st?.byKind?.[k] ? ` ${st.byKind[k]}` : ''}`]).filter(([k], i) => i === 0 || !st || st.byKind?.[k] || k === S.kind), S.kind, 'kind');
}

/* ── 숫자로 본 기간: 네 칸 원장(같은 높이의 가는 괘선 사이) ── */
function renderFig(st) {
  const el = $('#stFig');
  if (!st) { el.innerHTML = ''; return; }
  const d = st.deals, c = compareCounts(d.n, d.prevN, { comparable: st.comparable !== false });
  const med = eokParts(d.median), max = eokParts(d.max);
  const tone = { up: 'is-up', down: 'is-down' }[c.verdict] || '';
  el.innerHTML = `
    <div class="fg"><p class="fg-k">투자 유치</p><p class="fg-v"><b>${d.n}</b><small>건${st.complete === false ? ' 이상' : ''}</small></p><p class="fg-s ${tone}">${esc(c.text) || '&nbsp;'}${['up', 'down', 'flat'].includes(c.verdict) && weekendMismatch(S.days, Date.parse(S.data.generatedAt)) ? ' · 주말과 비교(요일 효과)' : ''}</p></div>
    <div class="fg"><p class="fg-k">공개 금액 중앙값</p><p class="fg-v"><b>${med.num}</b><small>${med.unit}</small></p><p class="fg-s">${d.disclosed ? `${d.disclosed}건 공개 · 공개율 ${pct(d.disclosedRate)}${d.small ? ' · 표본 적음' : ''}` : '금액을 밝힌 투자가 없습니다'}</p></div>
    <div class="fg"><p class="fg-k">가장 큰 라운드</p><p class="fg-v"><b>${max.num}</b><small>${max.unit}</small></p><p class="fg-s">${d.p25 != null && d.disclosed >= 4 ? `가운데 절반 ${eok(d.p25, { unit: false })}–${eok(d.p75)}` : d.sum != null ? `공개 금액 합계 ${eok(d.sum)}` : '&nbsp;'}</p></div>
    <div class="fg"><p class="fg-k">보도된 사건</p><p class="fg-v"><b>${st.events}</b><small>건${st.complete === false ? ' 이상' : ''}</small></p><p class="fg-s">기사 ${st.articles}건을 같은 소식끼리 묶음</p></div>`;
}

/* ── 투자 유치: 금액을 왼쪽 큰 숫자로(원장처럼) ── */
function dealRow(e) {
  const a = e.amount;
  const amt = a?.cur === 'KRW' ? (() => { const p = eokParts(a.krw100m); return `<span class="am"><b>${p.num}</b><small>${p.unit}</small></span>`; })()
    : a?.cur === 'USD' ? `<span class="am am-usd"><b>${esc(a.raw)}</b></span>` : '<span class="am am-none">비공개</span>';
  return `<li class="st-deal">${amt}<div class="bd">
    <p class="k">${e.stage ? `<span class="tg">${esc(e.stage)}</span>` : ''}<span>${outlets(e)}</span><span>${ago(e.lastAt)}</span>${e.count > 1 ? `<span class="su-n" title="같은 소식을 다룬 기사 수">기사 ${e.count}</span>` : ''}</p>
    <a class="t" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a></div></li>`;
}
function renderDeals(list, st) {
  const deals = list.filter((e) => e.kind === 'deal').sort((x, y) => (y.amount?.krw100m ?? -1) - (x.amount?.krw100m ?? -1) || (y.lastAt || '').localeCompare(x.lastAt || ''));
  $('#stDealsM').textContent = `${PERIOD_LABEL[S.days]} · ${deals.length}건 · 공개 금액 큰 순`;
  $('#stDeals').innerHTML = deals.slice(0, 14).map(dealRow).join('') || `<li class="st-none">${PERIOD_LABEL[S.days]} 투자 유치 보도가 없습니다.${S.days < 30 ? ' 기간을 넓혀 보십시오.' : ''}</li>`;
}

/* ── 단계별 분포: 막대 길이 = 건수(가장 많은 단계 = 100%) ── */
function renderStages(st) {
  const el = $('#stStages');
  const rows = Object.entries(st?.stages || {});
  const max = Math.max(1, ...rows.map(([, v]) => v)), total = rows.reduce((a, [, v]) => a + v, 0);
  el.innerHTML = total ? rows.map(([k, v]) => `<li${v ? '' : ' class="z"'}><span class="nm">${esc(k)}</span><span class="tr"><i style="--w:${(v / max).toFixed(3)}"></i></span><b>${v}</b></li>`).join('')
    : '<li class="st-none">단계를 밝힌 투자 보도가 없습니다.</li>';
}

function renderRead(st) {
  const now = Date.parse(S.data?.generatedAt);
  const items = explain(st, { cover: coverDays(S.data?.coverFrom, now), now });
  $('#stRead').innerHTML = items.length ? items.map((x) => `<div><dt><span>${esc(x.k)}</span>${esc(x.h)}</dt><dd>${esc(x.p)}</dd></div>`).join('')
    : '<div><dd class="st-none">설명할 숫자가 아직 모이지 않았습니다.</dd></div>';
}

function row(e) {
  return `<li><p class="k"><span class="kd kd-${e.kind}">${KIND[e.kind] || ''}</span><span>${outlets(e)}</span><span>${ago(e.lastAt)}</span></p><a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a></li>`;
}
function renderTrio(list) {
  const pick = (ks, n) => list.filter((e) => ks.includes(e.kind)).slice(0, n);
  const empty = (t) => `<li class="st-none">${PERIOD_LABEL[S.days]} ${t} 소식이 없습니다.</li>`;
  $('#stExit').innerHTML = pick(['ipo', 'mna'], 7).map(row).join('') || empty('상장·인수');
  $('#stFund').innerHTML = pick(['fund'], 7).map(row).join('') || empty('펀드·자본');
  const pol = pick(['policy'], 7);
  const undated = (S.data.undated || []).filter((x) => x.kind === 'policy').slice(0, Math.max(0, 7 - pol.length));
  $('#stPolicy').innerHTML = [...pol.map(row), ...undated.map((x) => row({ ...x, lastAt: null, outlets: [x.outlet] }))].join('') || empty('정책·지원');
}

function renderStream(list) {
  const pick = S.kind === 'all' ? list : list.filter((e) => e.kind === S.kind);
  $('#stStreamM').textContent = `${PERIOD_LABEL[S.days]} · 사건 ${pick.length}건 · 최근 순`;
  $('#stStream').innerHTML = pick.slice(0, 60).map(row).join('') || `<li class="st-none">이 조건의 소식이 없습니다.</li>`;
}

function renderSources(d) {
  $('#stSrc').innerHTML = (d.sources || []).map((s) => `<li class="${s.ok ? (s.stale ? 'stale' : '') : 'bad'}" ${s.stale ? 'title="원천이 잠시 응답하지 않아 직전 성공분을 씁니다"' : ''}><span class="g">${esc(s.group)}</span><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a><span>${s.ok ? `${s.found}건${s.stale ? ` · ${new Date(s.stale).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })} 수집분` : ''}` : esc(s.error || `응답 ${s.status}`)}</span></li>`).join('');
}

function renderStatus() {
  const el = $('#stStatus');
  if (S.loading && !S.data) { el.innerHTML = '<span class="dot"></span>원천을 읽는 중입니다 · 처음에는 10초 남짓 걸립니다'; return; }
  if (S.err && !S.data) { el.innerHTML = `<span class="dot warn"></span>수집 함수에 닿지 못했습니다(${esc(S.err)}) · <button type="button" class="st-link" data-retry>다시 시도</button>`; return; }
  if (!S.data) { el.innerHTML = ''; return; }
  const ok = S.data.sources.filter((s) => s.ok).length, all = S.data.sources.length;
  const cd = coverDays(S.data.coverFrom, Date.parse(S.data.generatedAt));
  const cover = cd == null ? '' : ` · 모든 원천이 닿는 범위 최근 ${cd < 2 ? `${Math.round(cd * 24)}시간` : `${cd.toFixed(1)}일`}`;
  el.innerHTML = `<span class="dot ${ok === all ? 'ok' : ok ? 'warn' : ''}"></span><b>${KT.format(new Date(S.data.generatedAt))}</b> 기준 · 원천 ${all}곳 중 ${ok}곳 확인${cover}${S.loading ? ' · 확인 중' : ''}`;
}

function render() {
  renderTools(); renderStatus();
  const d = S.data;
  const blank = !d;
  for (const id of ['stFig', 'stDeals', 'stStages', 'stRead', 'stExit', 'stFund', 'stPolicy', 'stStream']) $(`#${id}`).toggleAttribute('data-blank', blank);
  if (!d) {
    const msg = S.err ? '자료를 불러오지 못했습니다.' : '불러오는 중입니다.';
    for (const id of ['stDeals', 'stExit', 'stFund', 'stPolicy', 'stStream']) $(`#${id}`).innerHTML = `<li class="st-none">${msg}</li>`;
    return;
  }
  const st = d.stats?.[`d${S.days}`];
  const list = d.events.filter(inWin);
  renderFig(st); renderDeals(list, st); renderStages(st); renderRead(st); renderTrio(list); renderStream(list); renderSources(d);
}

async function load(force = false) {
  if (S.loading) return;
  S.loading = true; S.err = null; renderStatus();
  $('#stRefresh').disabled = true;
  try {
    const r = await fetch('/api/startup', { cache: force ? 'no-cache' : 'default', signal: AbortSignal.timeout(40000) });
    if (!r.ok) throw new Error(`응답 ${r.status}`);
    S.data = await r.json();
  } catch (e) {
    S.err = e.name === 'TimeoutError' ? '시간 초과' : e.message || '연결 실패';
  } finally {
    S.loading = false; $('#stRefresh').disabled = false; render();
  }
}

$('#stDays').addEventListener('click', (e) => { const b = e.target.closest('[data-days]'); if (!b) return; S.days = +b.dataset.days; store.set('st-days', S.days); render(); });
$('#stKinds').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (!b) return; S.kind = b.dataset.kind; store.set('st-kind', S.kind); render(); });
$('#stRefresh').addEventListener('click', () => load(true));
$('#stStatus').addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(true); });
setInterval(() => { if (!document.hidden) load(); }, 15 * 60 * 1000);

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

render();
load();
