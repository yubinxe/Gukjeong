// 로컬/백업용: 수집 결과를 data/dashboard.json 스냅샷으로 저장
// Vercel에서는 api/dashboard.js가 실시간으로 같은 수집기를 호출하고, 이 파일은 장애 시 대체 데이터로 쓰인다
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDashboard } from '../lib/collector.mjs';
import { collectStreet } from '../lib/street.mjs';
import { collectRealty } from '../lib/realty.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'dashboard.json');

let prev = null;
try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
try {
  const data = await buildDashboard(prev);
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data, null, 1));
  const n = data.sections.reduce((a, s) => a + s.items.length, 0);
  console.log(`완료: 기사 ${n}건, 시세 ${data.markets.length}개, 주요 사안 ${data.headlines.length}건, 키워드 ${data.keywords.length}개${data.errors.length ? ', 실패: ' + data.errors.join(', ') : ''}`);
  const st = await collectStreet();
  await writeFile(join(dirname(OUT), 'street.json'), JSON.stringify(st, null, 1));
  console.log(`시장: 미국 ${st.us.stocks.length}종목 · 한국 ${st.kr.stocks.length}종목 · 신호 ${st.signals.length}건`);
  const re = await collectRealty();
  await writeFile(join(dirname(OUT), 'realty.json'), JSON.stringify(re, null, 1));
  console.log(`부동산: 통계 ${Object.keys(re.stats).length}종 · 보도 ${re.sections.reduce((a, x) => a + x.items.length, 0)}건${re.errors.length ? ' · 실패 ' + re.errors.join(',') : ''}`);
} catch (e) {
  console.error('수집 실패, 기존 파일 유지:', e.message);
  process.exit(1);
}
