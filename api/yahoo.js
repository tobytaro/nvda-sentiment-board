const ALLOWED = new Set(['5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y', '15y']);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });

  const range = String(req.query.range || '1mo');
  if (!ALLOWED.has(range)) return res.status(400).json({ error: 'bad range' });

  const path = '/v8/finance/chart/NVDA?range=' + encodeURIComponent(range) + '&interval=1d&includeAdjustedClose=true';
  const headers = {
    'User-Agent': 'Mozilla/5.0 (compatible; nvda-dashboard/1.0)',
    Accept: 'application/json',
  };

  let lastErr = 'upstream failed';
  for (const host of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const upstream = await fetch(host + path, { headers });
      const text = await upstream.text();
      if (!upstream.ok || text.length < 300) {
        lastErr = 'upstream ' + upstream.status;
        continue;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return res.status(200).send(text);
    } catch (e) {
      lastErr = String((e && e.message) || e);
    }
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: lastErr });
}
