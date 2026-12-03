// Vercel 함수: GET /api/street            시장 분석 전체 (2분 캐시)
//              GET /api/street?chart=SYM&r=1d:5m   종목·지수 분봉/일봉 (허용 목록만)
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collectStreet, chartOf } from '../lib/street.mjs';

export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const sym = u.searchParams.get('chart');
  if (sym) {
    try {
      const key = u.searchParams.get('r') || '1d:5m';
      res.setHeader('Cache-Control', `public, max-age=30, s-maxage=${key.startsWith('1d') ? 60 : 600}, stale-while-revalidate=300`);
      res.status(200).json(await chartOf(sym, key));
    } catch (e) {
      res.status(e.message === '허용되지 않은 종목' ? 400 : 503).json({ error: e.message });
    }
    return;
  }
  try {
    const data = await collectStreet();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=600');
    res.status(200).json(data);
  } catch {
    try {
      const prev = JSON.parse(await readFile(join(process.cwd(), 'data', 'street.json'), 'utf8'));
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
      res.status(200).json({ ...prev, stale: true });
    } catch {
      res.status(503).json({ error: '시장 자료를 불러오지 못했습니다.' });
    }
  }
}
