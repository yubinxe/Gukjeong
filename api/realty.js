// Vercel 함수: GET /api/realty  부동산 동향 (30분 캐시, 실패 시 스냅샷)
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collectRealty } from '../lib/realty.mjs';

export default async function handler(req, res) {
  try {
    const data = await collectRealty();
    if (!Object.keys(data.stats).length) throw new Error('empty');
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json(data);
  } catch {
    try {
      const prev = JSON.parse(await readFile(join(process.cwd(), 'data', 'realty.json'), 'utf8'));
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
      res.status(200).json({ ...prev, stale: true });
    } catch {
      res.status(503).json({ error: '부동산 자료를 불러오지 못했습니다.' });
    }
  }
}
