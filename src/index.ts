import { Env } from './types';
import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { generatePlayerHTML } from './player';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 🎯 DEBUG: TMDB Info
      if (path.startsWith('/debug/tmdb/')) {
        const tmdbId = path.replace('/debug/tmdb/', '');
        try {
          const data = await getTMDBInfo(tmdbId, 'tv', env.TMDB_API_KEY);
          return new Response(JSON.stringify(data, null, 2), {
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      // 🎯 DEBUG: Search
      if (path.startsWith('/debug/search/')) {
        const query = decodeURIComponent(path.replace('/debug/search/', ''));
        const slug = await getTooniboySlug(query, env.SCRAPER_API_KEY);
        return new Response(
          JSON.stringify({ query, slug, found: !!slug }, null, 2),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      // 🎯 DEBUG: Scrape
      if (path.startsWith('/debug/scrape/')) {
        const parts = path.replace('/debug/scrape/', '').split('/');
        const slug = parts[0];
        const season = parts[1] || '1';
        const episode = parts[2] || '1';
        const tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;

        console.log(`[DEBUG] Scraping: ${tooniboyUrl}`);
        const startTime = Date.now();
        const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);
        const elapsed = Date.now() - startTime;

        return new Response(
          JSON.stringify({
            tooniboy_url: tooniboyUrl,
            elapsed_ms: elapsed,
            scraper_key_set: !!env.SCRAPER_API_KEY,
            streams_count: streams.length,
            streams,
          }, null, 2),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      // 🎯 MAIN ROUTES
      if (path.startsWith('/tv/')) {
        const parts = path.split('/').filter((p) => p);
        if (parts.length !== 4) {
          return new Response('Invalid URL. Use /tv/{id}/{season}/{episode}', { status: 400 });
        }
        const [, tmdbId, season, episode] = parts;
        return await handleRequest(env, ctx, tmdbId, 'tv', season, episode);
      }

      if (path.startsWith('/movie/')) {
        const parts = path.split('/').filter((p) => p);
        if (parts.length !== 2) {
          return new Response('Invalid URL. Use /movie/{id}', { status: 400 });
        }
        const [, tmdbId] = parts;
        return await handleRequest(env, ctx, tmdbId, 'movie', '1', '1');
      }

      return new Response(
        `Sandbox Player
Routes:
- /tv/{tmdb_id}/{season}/{episode}
- /movie/{tmdb_id}

Debug:
- /debug/tmdb/{tmdb_id}
- /debug/search/{query}
- /debug/scrape/{slug}/{season}/{episode}`,
        { status: 200 }
      );
    } catch (err: any) {
      console.error(`[INDEX] Fatal: ${err.message}`);
      return new Response(`Error: ${err.message}`, { status: 500 });
    }
  },
};

async function handleRequest(
  env: Env,
  ctx: ExecutionContext,
  tmdbId: string,
  type: 'tv' | 'movie',
  season: string,
  episode: string
): Promise<Response> {
  const cacheKey = `embed:${type}:${tmdbId}:${season}:${episode}`;

  // 🎯 1. KV Cache Check
  if (env.CACHE_KV) {
    const cached = await env.CACHE_KV.get(cacheKey);
    if (cached) {
      console.log(`[CACHE] HIT: ${cacheKey}`);
      const { streams, title } = JSON.parse(cached);
      const html = generatePlayerHTML(streams, title, tmdbId, season, episode);
      return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    console.log(`[CACHE] MISS: ${cacheKey}`);
  }

  // 🎯 2. TMDB
  const tmdbData = await getTMDBInfo(tmdbId, type, env.TMDB_API_KEY);
  const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';
  if (!title) throw new Error('Title not found in TMDB');
  console.log(`[TMDB] "${title}"`);

  // 🎯 3. Tooniboy Search
  const slug = await getTooniboySlug(title, env.SCRAPER_API_KEY);
  if (!slug) {
    return new Response(
      generatePlayerHTML([], `${title} (Not on Tooniboy)`, tmdbId, season, episode),
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  // 🎯 4. Build URL
  const tooniboyUrl =
    type === 'tv'
      ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`
      : `https://tooniboy.xyz/movies/${slug}/`;
  console.log(`[URL] ${tooniboyUrl}`);

  // 🎯 5. Scrape
  const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);

  // 🎯 6. Cache Save (3 days)
  if (env.CACHE_KV && streams.length > 0) {
    ctx.waitUntil(
      env.CACHE_KV.put(cacheKey, JSON.stringify({ streams, title }), {
        expirationTtl: 259200,
      })
    );
    console.log(`[CACHE] SAVED: ${cacheKey} (${streams.length} streams)`);
  }

  // 🎯 7. Render
  return new Response(
    generatePlayerHTML(streams, title, tmdbId, season, episode),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}
