// Vercel 서버리스 함수: GET /api/dashboard
// 실시간 수집 결과를 CDN에 20분 캐시하고, 만료 후 1시간은 이전 응답을 즉시 내주며 뒤에서 갱신한다.
// 수집이 실패하면 저장소에 포함된 스냅샷(data/dashboard.json)으로 대체한다.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildDashboard } from '../lib/collector.mjs';

async function snapshot() {
  try { return JSON.parse(await readFile(join(process.cwd(), 'data', 'dashboard.json'), 'utf8')); } catch { return null; }
}

export default async function handler(req, res) {
  const prev = await snapshot();
  try {
    const data = await buildDashboard(prev);
    // 기본 경로는 CDN에 5분 보관, 만료 후 15분은 이전 응답을 즉시 주며 뒤에서 새로 수집 (강제 갱신 ?t=는 매번 새로)
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=900'); // gk:dashTtl
    res.status(200).json(data);
  } catch (e) {
    if (prev) {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
      res.status(200).json({ ...prev, stale: true });
    } else {
      res.status(503).json({ error: '데이터를 불러오지 못했습니다.' });
    }
  }
}
