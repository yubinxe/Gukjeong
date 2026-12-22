// 스타트업 화면 공용 계산 (브라우저·Node 공용, 의존성 0) — 숫자 표기와 '통계로 읽는 법' 문장
// 문장은 화면에 실린 숫자에서만 만든다. 숫자가 없으면 그 문장을 싣지 않는다.

const n0 = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });

// 억 원 단위 값 → 읽기 쉬운 금액(1조 2,000억 · 350억 · 3.5억)
export function eok(v, { unit = true } = {}) {
  if (v == null || !Number.isFinite(v)) return '—';
  const u = unit ? ' 원' : '';
  if (v >= 10000) {
    const jo = Math.floor(v / 10000), rest = Math.round(v - jo * 10000);
    return `${n0.format(jo)}조${rest ? ` ${n0.format(rest)}억` : ''}${u}`;
  }
  return `${v < 10 ? n1.format(v) : n0.format(Math.round(v))}억${u}`;
}
// 숫자와 단위를 따로(큰 숫자 + 작은 단위 조판)
export function eokParts(v) {
  if (v == null || !Number.isFinite(v)) return { num: '—', unit: '' };
  if (v >= 10000) return { num: n1.format(v / 10000), unit: '조 원' };
  return { num: v < 10 ? n1.format(v) : n0.format(Math.round(v)), unit: '억 원' };
}
export const pct = (r) => (r == null ? '—' : `${Math.round(r * 100)}%`);

// 두 기간 건수 비교 — 포아송 근사: 차이가 2×√(두 건수의 합) 안이면 우연한 흔들림과 구분하기 어렵다(약 95%)
export function compareCounts(cur, prev, { comparable = true } = {}) {
  if (cur == null || prev == null) return { verdict: 'none', text: '' };
  if (!comparable) return { verdict: 'nocover', text: '직전 기간은 수집 범위 밖이라 비교하지 않습니다' };
  const d = cur - prev, band = 2 * Math.sqrt(cur + prev);
  if (cur + prev < 6) return { verdict: 'small', d, band, text: `직전 기간 ${prev}건 · 건수가 작아 증감을 말하지 않습니다` };
  if (Math.abs(d) <= band) return { verdict: 'flat', d, band, text: `직전 기간 ${prev}건 · 평소 흔들림(±${n0.format(Math.ceil(band))}건) 안` };
  return { verdict: d > 0 ? 'up' : 'down', d, band, text: `직전 기간 ${prev}건 · 흔들림 범위(±${n0.format(Math.ceil(band))}건)를 넘어 ${d > 0 ? '늘었습니다' : '줄었습니다'}` };
}

export const PERIOD_LABEL = { 1: '최근 24시간', 7: '최근 7일', 30: '최근 30일' };

// '통계로 읽는 법' — 통계 전문가가 옆에서 설명하듯, 지금 화면의 숫자로
export function coverDays(coverFrom, now) {
  if (!coverFrom) return null;
  return Math.max(0, (now - Date.parse(coverFrom)) / 86400e3);
}

// 24시간 비교에서 한쪽만 주말이면 요일 효과(주말엔 보도 자체가 적다)가 섞인다
export function weekendMismatch(days, now) {
  if (days !== 1 || !Number.isFinite(now)) return false;
  const wd = (t) => new Date(t + 9 * 3600e3).getUTCDay(), we = (d) => d === 0 || d === 6;
  return we(wd(now - 12 * 3600e3)) !== we(wd(now - 36 * 3600e3));
}

export function explain(st, { cover = null, now = null } = {}) {
  if (!st) return [];
  const out = [], d = st.deals;
  if (d.disclosed >= 2 && d.mean != null && d.median != null) {
    const sk = d.skew;
    out.push({ k: '중앙값', h: '평균 대신 가운데 값을 씁니다',
      p: `공개 금액의 평균은 ${eok(d.mean)}, 가운데 값(중앙값)은 ${eok(d.median)}입니다.${sk && sk >= 1.3 ? ` 큰 한두 건이 평균을 중앙값의 ${n1.format(sk)}배로 끌어올렸습니다.` : ''} 투자금은 '대부분 작고 소수가 아주 큰' 분포라, 한 건이 평균을 흔듭니다. 한 반에 용돈을 아주 많이 받는 학생이 한 명 끼면 평균 용돈은 치솟아도 중앙값은 거의 그대로인 것과 같습니다.` });
  }
  if (d.disclosed >= 4 && d.p25 != null) {
    out.push({ k: '사분위 범위', h: '‘보통’의 폭', p: `금액을 줄 세웠을 때 가운데 절반이 ${eok(d.p25, { unit: false })}–${eok(d.p75)} 사이에 있습니다. 이 폭이 넓을수록 ‘보통 라운드’라는 말이 가리키는 범위도 넓습니다.` });
  }
  if (d.n > 0) {
    out.push({ k: '결측', h: '밝힌 금액만 셉니다', p: `투자 ${d.n}건 중 금액을 밝힌 건은 ${d.disclosed}건(${pct(d.disclosedRate)})입니다. 금액 공개가 규모와 무관하지 않다면 — 예컨대 작은 라운드일수록 덜 밝힌다면 — 공개 금액만으로 낸 중앙값은 실제보다 높게 나옵니다. 그래서 금액 통계에는 늘 공개 건수를 함께 적습니다.${d.usd ? ` 달러로만 밝힌 ${d.usd}건은 환율 가정을 넣지 않으려 원화 통계에서 뺐습니다.` : ''}` });
  }
  if (st.articles > st.events) {
    out.push({ k: '사건 단위', h: '기사 수가 아니라 사건 수', p: `기사 ${n0.format(st.articles)}건을 같은 사건끼리 묶어 ${n0.format(st.events)}건으로 셉니다. 보도자료 한 장을 열 곳이 받아쓰면 기사는 열 건이지만 사건은 하나 — 기사로 세면 홍보를 많이 한 회사가 부풀려집니다. 출처 분석 탭의 ‘재인용은 원천 하나’와 같은 원칙입니다.` });
  }
  const c = compareCounts(d.n, d.prevN, { comparable: st.comparable !== false });
  if (st.complete === false || c.verdict === 'nocover') {
    const cd = cover != null ? (cover < 2 ? `${n0.format(Math.round(cover * 24))}시간` : `${n1.format(cover)}일`) : null;
    out.push({ k: '관측 범위', h: '보이지 않는 기간은 0이 아닙니다', p: `피드마다 실어 주는 글 수가 정해져 있어, 모든 원천이 함께 닿는 범위는 ${cd ? `최근 약 ${cd}` : '일부 기간'}입니다. 그보다 이른 날은 일부 원천만 잡혀 건수가 실제보다 적게 보입니다. 그래서 ${st.complete === false ? `이 ${st.days}일 숫자는 하한(적어도 이만큼)으로 읽고, ` : ''}직전 기간과의 증감은 같은 조건으로 잴 수 있을 때만 말합니다.` });
  }
  if (c.verdict !== 'none' && c.verdict !== 'nocover' && c.verdict !== 'small' && weekendMismatch(st.days, now)) {
    out.push({ k: '요일 효과', h: '주말과 평일을 견주면', p: `직전 24시간과 지금 24시간 중 한쪽만 주말입니다. 주말엔 기업 발표와 보도 자체가 적어, 건수 차이의 상당 부분은 투자 흐름이 아니라 달력 때문일 수 있습니다. 추세는 7일 보기(요일이 한 바퀴 도는 길이)로 확인하십시오.` });
  }
  if (c.verdict !== 'none' && c.verdict !== 'nocover') {
    out.push({ k: '흔들림', h: '늘었나, 그냥 흔들렸나', p: c.verdict === 'small' ? `건수가 작을 때(두 기간 합 6건 미만)는 한두 건 차이가 우연인지 추세인지 가를 수 없어 증감을 말하지 않습니다.` : `건수는 가만히 있어도 흔들립니다. 두 기간 차이가 2×√(두 건수의 합) — 지금은 약 ±${n0.format(Math.ceil(c.band))}건 — 안이면 우연한 흔들림과 구분하기 어렵습니다(포아송 근사, 약 95%). 이번 차이는 ${c.d > 0 ? '+' : ''}${c.d}건으로 ${c.verdict === 'flat' ? '그 범위 안입니다.' : '그 범위를 넘습니다.'}` });
  }
  if (d.small && d.disclosed > 0) {
    out.push({ k: '작은 표본', h: '숫자 하나가 크게 흔들 때', p: `공개 금액이 ${d.disclosed}건뿐입니다(5건 미만). 이때 중앙값은 한 건의 값에 가깝게 움직이니 방향만 참고하고, 7일·30일 보기로 넓혀 확인하십시오.` });
  }
  return out;
}
