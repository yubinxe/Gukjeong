// Vercel 함수: GET /api/intel?c=FR&en=France&ko=프랑스&p=7d — 선택 국가의 최근 정치 보도·한국 관련 보도
// 정치 구조 스냅샷은 정적 파일(data/intel/world.json)로 제공한다.
import { countryIntel } from '../lib/intel.mjs';

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  try {
    const data = await countryIntel({ iso2: (q.get('c') || '').toUpperCase(), en: q.get('en'), ko: q.get('ko'), period: q.get('p') || '7d' });
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=900, stale-while-revalidate=1800');
    res.status(200).json(data);
  } catch (e) {
    res.status(e.message === 'bad request' ? 400 : 503).json({ error: e.message === 'bad request' ? '국가 코드가 올바르지 않습니다.' : '보도를 불러오지 못했습니다.' });
  }
}
