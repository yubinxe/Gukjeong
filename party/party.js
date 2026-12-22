// 민주당 — 중앙 · 광역(시도당 16곳) · 지역(시군구). 보는 자리는 주소에 남아 링크로 나눌 수 있고, 고른 지역은 이 기기에만 저장한다
import { esc, safeUrl, hm, today, store, row, officialRow, grouped, moreBtn, chips, skeleton, sources, mountMemo, load, topOf, shellPage, toast, shortfall } from '../desk/desk.mjs';
import { SIDO, sidoById } from './regions.mjs';

const $ = (s) => document.querySelector(s);
const KINDS = { all: '전체', org: '조직·인사', policy: '정책·입법', field: '현장·민생', spar: '공방·논평', etc: '그 밖' };
const LEVELS = [['central', '중앙'], ['metro', '광역'], ['local', '지역']];
const S = { l: 'central', sido: '', area: '', member: '', kind: 'all', board: 'all', limit: 20, busy: false, err: '' };
const cache = new Map();

function readURL() {
  const p = new URLSearchParams(location.search), mine = store.get('gk-party-area', null);
  S.l = LEVELS.some(([v]) => v === p.get('l')) ? p.get('l') : 'central';
  S.sido = sidoById(p.get('sido')) ? p.get('sido') : '';
  S.area = S.sido && sidoById(S.sido).areas.includes(p.get('area')) ? p.get('area') : '';
  S.member = S.area && /^[가-힣]{2,5}$/.test(p.get('member') || '') ? p.get('member') : '';
  if (S.l === 'local' && !S.area && mine && sidoById(mine.sido)?.areas.includes(mine.area)) Object.assign(S, { sido: mine.sido, area: mine.area, member: /^[가-힣]{2,5}$/.test(mine.member || '') ? mine.member : '' });
  if (S.l === 'central') S.sido = '';
  if (S.l !== 'local') { S.area = ''; S.member = ''; }
}
function go(next) {
  Object.assign(S, { kind: 'all', board: 'all', limit: 20, err: '' }, next);
  const p = new URLSearchParams();
  if (S.l !== 'central') p.set('l', S.l);
  for (const k of ['sido', 'area', 'member']) if (S[k]) p.set(k, S[k]);
  history.pushState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
  readURL(); render(); fetchNow();
}
const url = () => (S.l === 'central' || !S.sido || (S.l === 'local' && !S.area) ? '/api/party' : `/api/party?${new URLSearchParams({ sido: S.sido, ...(S.area ? { area: S.area } : {}), ...(S.member ? { member: S.member } : {}) })}`);
const needs = () => S.l !== 'local' || !!S.area;
async function fetchNow(force) {
  const u = url();
  if (!needs() || (cache.has(u) && !force && Date.now() - cache.get(u).got < 10 * 60e3)) return;
  S.busy = true; S.err = ''; status();
  try { cache.set(u, { d: await load(u), got: Date.now() }); } catch (e) { if (u === url()) S.err = e.name === 'TimeoutError' ? '응답이 늦어 멈췄습니다.' : '연결이 고르지 않습니다.'; }
  if (u === url()) { S.busy = false; render(); }
}
const data = () => cache.get(url())?.d || null;

const place = () => (S.l === 'central' ? '중앙' : S.area ? `${sidoById(S.sido).name} ${S.area}` : S.sido ? sidoById(S.sido).org : S.l === 'metro' ? '광역' : '지역');
function hero(d) {
  $('#kick').textContent = `민주당 ${S.l === 'local' && !S.area ? '지역' : place()} · ${today()}`;
  const c = d && (d.central || d);
  $('#title').innerHTML = S.l === 'local' && !S.area ? '어느 지역을 볼까요'
    : S.l === 'metro' && !S.sido && !(S.err && !d) ? (d ? `최근 7일, 시도당 소식 <b>${d.metro.reduce((n, m) => n + (m.missed ? 0 : m.week), 0)}건</b>` : '시도당 16곳의 소식')
      : c ? (S.l === 'central' || c.day ? `최근 24시간, <b>${c.day}건</b>` : `최근 7일, <b>${c.week}건</b>`) : S.err ? '자료를 받지 못했습니다' : '소식을 모으고 있습니다';
  $('#lede').textContent = S.l === 'central' ? '당 공식 게시판과 언론 보도를 함께 읽습니다. 여러 매체가 쓴 같은 소식은 한 건으로 셉니다.'
    : S.l === 'metro' ? (S.sido ? '시도당 누리집의 최근 글과, 제목에 이 지역과 당이 함께 나온 보도입니다.' : '제목에 시도당이나 지역 이름이 나온 보도를 셉니다. 누르면 그 시도당을 자세히 봅니다.')
      : '시군구 단위로 봅니다. 의원 이름을 넣으면 그 이름이 나온 보도까지 모읍니다.';
  document.title = `민주당 ${place()} — 국정 상황판`;
}
function status() {
  const d = data(), el = $('#stat');
  if (!needs()) { el.innerHTML = ''; return; }
  const ok = d ? d.sources.filter((s) => s.ok || s.stale).length : 0;
  el.innerHTML = S.busy ? `<span>${d ? '새로 모으는 중' : '원천을 차례로 읽는 중입니다. 첫 수집은 20초쯤 걸릴 수 있습니다'}</span>`
    : S.err ? `<span>${esc(S.err)}</span><button type="button" data-again>다시 받기</button>`
      : d ? `<span>${hm(d.generatedAt)} 수집</span><span>원천 ${ok}/${d.sources.length}</span>${shortfall(d)}<button type="button" data-again>새로 받기</button>` : '';
}

const sh = (h, right = '') => `<header class="ds-sh"><h3>${esc(h)}</h3>${right}</header>`;
const tagOf = (e) => (e.member ? S.member : S.l === 'local' && !e.party ? '지역 현안' : KINDS[e.kind] || '');
function listSec(list, group) {
  const keys = S.l === 'local'
    ? [['all', '전체', list.length], ...(S.member ? [['me', S.member, list.filter((e) => e.member).length]] : []), ['dp', '민주당', list.filter((e) => e.party && !e.member).length], ['here', '지역 현안', list.filter((e) => !e.party).length]]
    : Object.entries(KINDS).map(([k, t]) => [k, t, k === 'all' ? list.length : list.filter((e) => e.kind === k).length]).filter(([k, , n]) => k === 'all' || n);
  const f = S.kind === 'all' ? list : S.l === 'local' ? list.filter((e) => (S.kind === 'me' ? e.member : S.kind === 'dp' ? e.party && !e.member : !e.party)) : list.filter((e) => e.kind === S.kind);
  return `<section class="ds-sec m2">${sh('전체 보도', '<span>최신순</span>')}<div class="ds-chips" role="radiogroup" aria-label="보도 종류">${chips(keys, S.kind, 'kind')}</div>
    <ol>${grouped(f, (e) => row(e, { tag: tagOf(e), group }), { limit: S.limit })}</ol>${moreBtn(f.length, Math.min(S.limit, f.length))}</section>`;
}
const topSec = (top, group, h = '주요 보도') => (top.length ? `<section class="ds-sec m1">${sh(h, '<span>다룬 매체 수 기준</span>')}<ol class="ds-box">${top.map((e, i) => row(e, { tag: tagOf(e), group, num: i + 1 })).join('')}</ol></section>` : '');
const boardName = (n) => n.replace('논평·브리핑', '논평');

function central(d) {
  const c = d.central, boards = [...new Map(c.official.map((x) => [x.board, x.boardName])).entries()];
  const off = (S.board === 'all' ? c.official : c.official.filter((x) => x.board === S.board)).slice(0, 8);
  return `<div class="ds-grid">${topSec(c.top, '중앙당 주요 보도')}
    <div class="sd"><section class="ds-sec">${sh('당 공식 발표', '<a href="https://theminjoo.kr/" target="_blank" rel="noopener">누리집</a>')}
      <div class="ds-chips" role="radiogroup" aria-label="게시판">${chips([['all', '전체'], ...boards.map(([k, t]) => [k, boardName(t)])], S.board, 'board')}</div>
      <ol>${off.map((x) => officialRow(x, { group: '당 공식 발표', label: boardName(x.boardName) })).join('') || '<li class="ds-0">당 누리집에서 글을 받지 못했습니다.</li>'}</ol></section>
    <section class="ds-sec">${sh('여성·청년위원회', '<a href="/agenda/">현안 보기</a>')}<ol>${c.wy.slice(0, 6).map((e) => row(e, { group: '여성·청년위원회' })).join('') || '<li class="ds-0">최근 2주 보도가 없습니다.</li>'}</ol></section></div>
    ${listSec(c.events, '중앙당')}</div>`;
}
function metro(d) {
  return `<ol class="ds-metro">${d.metro.map((m) => `<li><button type="button" data-sido="${m.id}" aria-label="${esc(m.name)} ${m.missed ? '이번에는 확인하지 못함' : `최근 7일 ${m.week}건`}, 자세히 보기"><b>${esc(m.name)}</b><span class="t${m.top && !m.missed ? '' : ' no'}">${esc(m.missed ? '이번에는 확인하지 못했습니다 · 눌러서 자세히' : m.top?.title || '모인 보도 없음 · 눌러서 자세히')}</span><span class="n${m.week && !m.missed ? '' : ' no'}">${m.missed ? '–' : `${m.week}<small>건</small>`}</span></button></li>`).join('')}</ol>
    <p class="ds-note">숫자는 최근 7일 보도 건수입니다. 지역 언론이 많은 곳일수록 크게 나오므로 활동량의 순위로 읽지 마십시오.</p>`;
}
function region(d) {
  const s = sidoById(S.sido), g = place(), local = S.l === 'local';
  const site = `<a href="${esc(safeUrl(s.site))}" target="_blank" rel="noopener">${esc(s.org)} 누리집</a>`;
  const side = local ? (d.events.some((e) => !e.party) ? `<div class="sd"><section class="ds-sec">${sh('지역 현안', site)}<ol>${topOf(d.events.filter((e) => !e.party), 6).map((e) => row(e, { group: `${S.area} 현안` })).join('')}</ol></section></div>` : '')
    : `<div class="sd"><section class="ds-sec">${sh(`${s.org} 공식 글`, site)}<ol>${d.official.slice(0, 8).map((x) => officialRow(x, { group: `${s.org} 공식 글` })).join('') || '<li class="ds-0">누리집 글을 자동으로 읽지 못하는 곳입니다. 위 누리집에서 확인해 주십시오.</li>'}</ol></section></div>`;
  return `${local ? '' : '<button type="button" class="ds-back" data-back>‹ 광역 전체</button>'}<div class="ds-grid">${topSec(d.top, g, '최근 7일 주요 보도')}${side}${listSec(d.events, g)}</div>`;
}
function form() {
  const s = sidoById($('#fSido')?.value || S.sido), pick = $('#fSido') ? $('#fArea').value : S.area;
  return `<form class="ds-form" id="form"><label>시도<select id="fSido"><option value="">고르기</option>${SIDO.map((x) => `<option value="${x.id}"${x.id === s?.id ? ' selected' : ''}>${x.name}</option>`).join('')}</select></label>
    <label>시군구<select id="fArea"${s ? '' : ' disabled'}><option value="">고르기</option>${(s?.areas || []).map((a) => `<option${a === pick ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
    <label class="w">의원 이름(선택)<input id="fMember" value="${esc(S.member)}" placeholder="한글 이름" maxlength="5" autocomplete="off" enterkeyhint="search"></label><button class="ds-go">보기</button></form>`;
}
function render() {
  const d = data();
  $('#level').innerHTML = chips(LEVELS, S.l, 'level');
  hero(d); status();
  const wait = `<div class="ds-grid"><section class="ds-sec m1"><ol class="ds-box">${skeleton(5)}</ol></section></div>`;
  const body = !needs() ? '<p class="ds-note">고른 지역은 이 기기에만 저장되고, 다음에 열면 바로 나옵니다. 보도 제목으로는 갑·을 선거구를 가를 수 없어 시군구 단위로 묶습니다.</p>'
    : !d ? (S.err ? '<p class="ds-0">연결을 확인한 뒤 다시 받아 주십시오.</p>' : wait) : S.l === 'central' ? central(d) : S.l === 'metro' && !S.sido ? metro(d) : region(d);
  $('#view').innerHTML = (S.l === 'local' ? form() : '') + body;
  $('#src').innerHTML = d && needs() ? sources(d.sources) : ''; $('#src').hidden = !(d && needs());
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const v = b.dataset;
  if (v.level) { go({ l: v.level, sido: '', area: '', member: '' }); scrollTo({ top: 0 }); }
  else if (v.sido) { go({ sido: v.sido }); scrollTo({ top: 0 }); }
  else if ('back' in v) go({ sido: '' });
  else if (v.kind) { S.kind = v.kind; S.limit = 20; keep('.m2 .ds-chips'); }
  else if (v.board) { S.board = v.board; keep('.sd .ds-chips'); }
  else if ('more' in v) { S.limit += 20; render(); }
  else if ('again' in v) fetchNow(true);
});
// 다시 그려도 단추 줄의 가로 자리와 초점을 지킨다
function keep(sel) { const x = $(sel)?.scrollLeft || 0; render(); const c = $(sel); if (c) { c.scrollLeft = x; c.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); } }
document.addEventListener('change', (e) => {
  if (e.target.id !== 'fSido') return;
  const s = sidoById(e.target.value), a = $('#fArea');
  a.disabled = !s; a.innerHTML = `<option value="">고르기</option>${(s?.areas || []).map((x) => `<option>${x}</option>`).join('')}`;
  if (s?.areas.length === 1) a.value = s.areas[0];
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'form') return;
  e.preventDefault();
  const sido = $('#fSido').value, area = $('#fArea').value, member = $('#fMember').value.replace(/\s|의원/g, '');
  if (!sido || !area) { toast('시도와 시군구를 골라 주세요'); $(sido ? '#fArea' : '#fSido').focus(); return; }
  if (member && !/^[가-힣]{2,5}$/.test(member)) { toast('이름은 한글 2~5자로 넣어 주세요'); $('#fMember').focus(); return; }
  store.set('gk-party-area', { sido, area, member });
  document.activeElement?.blur();
  go({ l: 'local', sido, area, member });
});
addEventListener('popstate', () => { S.kind = 'all'; S.limit = 20; S.err = ''; readURL(); render(); fetchNow(); });

mountMemo({
  title: () => `민주당 ${place()} 동향`,
  getDefault: () => {
    const d = data(); if (!d || !needs()) return [];
    const x = (e, group) => ({ title: e.title, link: e.link, src: `${e.outlet}${e.outlets.length > 1 ? ` 외 ${e.outlets.length - 1}곳` : ''}`, at: e.lastAt, group });
    const o = (l, group, n = 5) => l.slice(0, n).map((e) => ({ title: e.title, link: e.link, src: e.boardName, at: e.at, day: true, group }));
    if (S.l === 'central') return [...d.central.top.map((e) => x(e, '주요 보도')), ...o(d.central.official, '당 공식 발표')];
    if (d.metro) return d.metro.filter((m) => m.top && m.week && !m.missed).map((m) => x(m.top, m.name));
    return [...d.top.map((e) => x(e, '주요 보도')), ...o(d.official, '시도당 공식 글', 3), ...(S.l === 'local' ? topOf(d.events.filter((e) => !e.party), 3).map((e) => x(e, '지역 현안')) : [])];
  },
});
shellPage(); readURL(); render(); fetchNow();
setInterval(() => { if (!document.hidden) fetchNow(); }, 10 * 60e3);
