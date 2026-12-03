// Vercel 함수: GET /api/search?q= — 실시간 기사 검색 (국내 최근 7일 + 해외 주요 매체 최근 7일)
import { searchNews } from '../lib/global.mjs';

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams.get('q') || '';
  try {
    const data = await searchNews(q);
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=1200');
    res.status(200).json(data);
  } catch {
    res.status(503).json({ error: '검색 결과를 불러오지 못했습니다.' });
  }
}
