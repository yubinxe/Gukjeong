// Vercel 함수: GET /api/global — 해외 토픽 (주제별 해외 주요 매체 보도, 제목 기계 번역)
// CDN 15분 캐시, 만료 후 30분은 이전 응답을 주며 뒤에서 갱신. 실패하면 저장된 스냅샷(data/global.json)
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collectGlobal } from '../lib/global.mjs';

export default async function handler(req, res) {
  try {
    const data = await collectGlobal();
    if (!data.topics.some((t) => t.count)) throw new Error('empty');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=900, stale-while-revalidate=1800');
    res.status(200).json(data);
  } catch {
    try {
      const snap = JSON.parse(await readFile(join(process.cwd(), 'data', 'global.json'), 'utf8'));
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
      res.status(200).json({ ...snap, stale: true });
    } catch {
      res.status(503).json({ error: '해외 토픽을 불러오지 못했습니다.' });
    }
  }
}
