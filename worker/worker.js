// MyWatchlist proxy (Cloudflare Worker)
// Hikka: Ukrainian titles (their API does not allow browser requests from other sites)
// TMDB: movies / series / cartoons (the key is kept here as a secret, not in the site code)
// Secret to add in Cloudflare: TMDB_TOKEN = "API Read Access Token" from themoviedb.org

const ALLOWED = ['https://evgeniyboom.github.io', 'https://watchlist.enogamma.space', 'http://localhost:8765'];

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'GET') return new Response('method', { status: 405, headers: cors });

    const url = new URL(req.url);
    let upstream;

    if (url.pathname === '/hikka/search') {
      const q = (url.searchParams.get('q') || '').slice(0, 200);
      upstream = await fetch('https://api.hikka.io/anime?page=1&size=10', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
    } else if (url.pathname.startsWith('/tmdb/')) {
      const path = url.pathname.slice(5);
      if (!/^\/(search\/(multi|movie|tv)|movie\/\d+|tv\/\d+(\/season\/\d+)?)$/.test(path))
        return new Response('path', { status: 400, headers: cors });
      if (!env.TMDB_TOKEN) return new Response('{"error":"no TMDB_TOKEN"}', { status: 503, headers: cors });
      const t = new URL('https://api.themoviedb.org/3' + path);
      url.searchParams.forEach((v, k) => t.searchParams.set(k, v));
      upstream = await fetch(t, { headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN, Accept: 'application/json' } });
    } else if (url.pathname === '/') {
      return new Response('{"ok":true,"service":"mywatchlist-proxy"}', { headers: { ...cors, 'Content-Type': 'application/json' } });
    } else {
      return new Response('not found', { status: 404, headers: cors });
    }

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
    });
  },
};
