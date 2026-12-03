// Vercel 함수: GET /api/markets
// 국내 지수·종목·환율 실시간 값만 가볍게 돌려준다. 화면이 1분마다 불러 시세를 갱신한다
import { collectLiveQuotes } from '../lib/collector.mjs';

export default async function handler(req, res) {
  try {
    const quotes = await collectLiveQuotes();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    res.status(200).json({ generatedAt: new Date().toISOString(), quotes });
  } catch {
    res.status(503).json({ error: '시세를 불러오지 못했습니다.' });
  }
}
