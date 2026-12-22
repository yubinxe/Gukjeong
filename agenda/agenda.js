// 여성·청년 — 쟁점 8개로 나눠 보는 현안. 보도 · 국회 입법예고 · 부처 보도자료를 같은 쟁점으로 잇는다
import { esc, hm, today, store, row, officialRow, grouped, moreBtn, chips, skeleton, sources, mountMemo, load, topOf, shellPage, shortfall } from '../desk/desk.mjs';

const $ = (s) => document.querySelector(s);
const SIDES = [['all', '전체'], ['women', '여성'], ['youth', '청년']];
const S = { d: null, got: 0, s: 'all', t: '', limit: 20, busy: false, err: '' };

function readURL() {
  const p = new URLSearchParams(location.search), s = p.get('s') || store.get('gk-agenda-side', 'all');
  S.s = SIDES.some(([v]) => v === s) ? s : 'all'; S.t = /^[a-z]{1,10}$/.test(p.get('t') || '') ? p.get('t') : '';
}
function go(next) {
  Object.assign(S, { limit: 20 }, next); store.set('gk-agenda-side', S.s);
  const p = new URLSearchParams({ s: S.s, ...(S.t ? { t: S.t } : {}) });
  history.replaceState(null, '', `${location.pathname}?${p}`); render();
}
async function fetchNow(force) {
  if (S.d && !force && Date.now() - S.got < 10 * 60e3) return;
  S.busy = true; S.err = ''; status();
  try { S.d = await load('/api/agenda'); S.got = Date.now(); } catch (e) { S.err = e.name === 'TimeoutError' ? '응답이 늦어 멈췄습니다.' : '연결이 고르지 않습니다.'; }
  S.busy = false; render();
}
function status() {
  const d = S.d;
  $('#stat').innerHTML = S.busy ? `<span>${d ? '새로 모으는 중' : '원천을 차례로 읽는 중입니다. 첫 수집은 20초쯤 걸릴 수 있습니다'}</span>`
    : S.err ? `<span>${esc(S.err)}</span><button type="button" data-again>다시 받기</button>`
      : d ? `<span>${hm(d.generatedAt)} 수집</span><span>원천 ${d.sources.filter((s) => s.ok || s.stale).length}/${d.sources.length}</span>${shortfall(d)}<button type="button" data-again>새로 받기</button>` : '';
}
const topic = (id) => S.d?.topics.find((t) => t.id === id);
const inScope = (ids) => (S.t ? ids.includes(S.t) : S.s === 'all' || ids.some((id) => topic(id)?.side === S.s));
const scope = () => (S.t && topic(S.t) ? topic(S.t).label : S.s === 'all' ? '여성·청년' : SIDES.find(([v]) => v === S.s)[1]);
const sh = (h, right = '') => `<header class="ds-sh"><h3>${esc(h)}</h3>${right}</header>`;

function render() {
  const d = S.d;
  if (d && S.t && !topic(S.t)) S.t = '';
  $('#side').innerHTML = chips(SIDES, S.s, 'side');
  $('#kick').textContent = `여성·청년 현안 · ${today()}`;
  status(); $('#src').hidden = !d;
  if (!d) { $('#title').textContent = S.err ? '자료를 받지 못했습니다' : '소식을 모으고 있습니다'; $('#view').innerHTML = S.err ? '<p class="ds-0">연결을 확인한 뒤 다시 받아 주십시오.</p>' : `<ol class="ds-box">${skeleton(5)}</ol>`; return; }
  const ev = d.events.filter((e) => inScope(e.topics)), day = ev.filter((e) => Date.parse(e.lastAt) > Date.parse(d.generatedAt) - 86400e3).length;
  $('#title').innerHTML = `최근 24시간, <b>${day}건</b>`;
  const groups = SIDES.slice(1).filter(([v]) => S.s === 'all' || S.s === v);
  const top = topOf(ev, 5, Date.parse(d.generatedAt)), bills = d.bills.filter((b) => inScope(b.topics)), press = d.press.filter((p) => (S.t || S.s !== 'all' ? inScope(p.topics) : true));
  const tag = (e) => topic(e.topics[0])?.label || '';
  $('#view').innerHTML = `<ol class="ds-topics">${groups.map(([v, h]) => `${S.s === 'all' ? `<li class="h">${h}</li>` : ''}${d.topics.filter((t) => t.side === v).map((t) => `<li><button type="button" data-topic="${t.id}" aria-pressed="${S.t === t.id}" title="${esc(t.note || '')}"><b>${esc(t.label)}</b><span><strong>${t.n}</strong>건${t.bills ? ` · 법안 ${t.bills}` : ''}</span></button></li>`).join('')}`).join('')}</ol>
    <div class="ds-grid"><section class="ds-sec m1">${sh(`${scope()} 주요 보도`, '<span>다룬 매체 수 기준</span>')}<ol class="ds-box">${top.map((e, i) => row(e, { tag: tag(e), group: `${scope()} 주요 보도`, num: i + 1 })).join('') || '<li class="ds-0">최근 7일 보도가 없습니다.</li>'}</ol></section>
    <div class="sd"><section class="ds-sec">${sh('국회 입법예고', '<a href="https://pal.assembly.go.kr/" target="_blank" rel="noopener">누리집</a>')}
      <ol>${bills.slice(0, 10).map((b) => bill(b)).join('') || '<li class="ds-0">지금 의견을 받는 법안 가운데 이 쟁점에 해당하는 것을 찾지 못했습니다.</li>'}</ol><p class="ds-note">의견을 받는 법안 ${d.billsRead}건을 읽고 법률 이름으로 골랐습니다. 이름에 드러나지 않는 관련 조항은 빠질 수 있습니다.</p></section>
    <section class="ds-sec">${sh('부처 보도자료')}<ol>${press.slice(0, 6).map((p) => officialRow(p, { group: '부처 보도자료', label: p.dept })).join('') || '<li class="ds-0">최근 30일 해당 자료가 없습니다.</li>'}</ol></section></div>
    <section class="ds-sec m2">${sh('전체 보도', `<span>최근 7일 ${ev.length}건</span>`)}<ol>${grouped(ev, (e) => row(e, { tag: tag(e), group: `${scope()} 보도` }), { limit: S.limit })}</ol>${moreBtn(ev.length, Math.min(S.limit, ev.length))}</section></div>`;
  $('#src').innerHTML = sources(d.sources);
}
const bill = (b) => officialRow({ title: b.title, link: b.link, at: S.d.generatedAt }, { group: '국회 입법예고', label: [b.sponsor, b.committee].filter(Boolean).join(' · ') }).replace(/<time.*?<\/time>/, '');

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const v = b.dataset;
  if (v.side) go({ s: v.side, t: '' });
  else if (v.topic) { go({ t: S.t === v.topic ? '' : v.topic }); $(`[data-topic="${v.topic}"]`)?.focus({ preventScroll: true }); }
  else if ('more' in v) { S.limit += 20; render(); }
  else if ('again' in v) fetchNow(true);
});
mountMemo({
  title: () => `${scope()} 현안`,
  getDefault: () => {
    const d = S.d; if (!d) return [];
    return [...topOf(d.events.filter((e) => inScope(e.topics)), 5, Date.parse(d.generatedAt)).map((e) => ({ title: e.title, link: e.link, src: `${e.outlet}${e.outlets.length > 1 ? ` 외 ${e.outlets.length - 1}곳` : ''}`, at: e.lastAt, group: '주요 보도' })),
      ...d.bills.filter((b) => inScope(b.topics)).slice(0, 5).map((b) => ({ title: b.title, link: b.link, src: [b.sponsor, b.committee].filter(Boolean).join(' · '), group: '국회 입법예고' })),
      ...d.press.filter((p) => inScope(p.topics)).slice(0, 3).map((p) => ({ title: p.title, link: p.link, src: p.dept, at: p.at, day: true, group: '부처 보도자료' }))];
  },
});
shellPage(); readURL(); render(); fetchNow();
setInterval(() => { if (!document.hidden) fetchNow(); }, 10 * 60e3);
