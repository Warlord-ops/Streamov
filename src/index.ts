import { Env } from './types';
import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { generatePlayerHTML } from './player';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 🎯 DEBUG ROUTE: Tooniboy Search API টেস্ট করার জন্য
      if (path.startsWith('/debug/search/')) {
        const query = decodeURIComponent(path.replace('/debug/search/', ''));
        const slug = await getTooniboySlug(query, env.SCRAPER_API_KEY);
        return new Response(
          JSON.stringify({ query, slug, found: !!slug }, null, 2),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      // 🎯 DEBUG ROUTE: TMDB Info টেস্ট করার জন্য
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
         - /debug/tmdb/{tmdb_id}
         - /debug/search/{query}`,
        { status: 200 }
      );
    } catch (err: any) {
      console.error(`[INDEX] Fatal error: ${err.message}`);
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

  // 🎯 KV Cache Check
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

  // 🎯 TMDB Info
  const tmdbData = await getTMDBInfo(tmdbId, type, env.TMDB_API_KEY);
  const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';

  if (!title) {
    throw new Error('Title not found in TMDB');
  }
  console.log(`[TMDB] Title: "${title}"`);

  // 🎯 Tooniboy Search (with Scraper fallback)
  const slug = await getTooniboySlug(title, env.SCRAPER_API_KEY);
  if (!slug) {
    const html = generatePlayerHTML(
      [],
      `${title} (Not on Tooniboy)`,
      tmdbId,
      season,
      episode
    );
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  // 🎯 Episode/Movie URL Construct
  let tooniboyUrl = '';
  if (type === 'tv') {
    tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;
  } else {
    tooniboyUrl = `https://tooniboy.xyz/movies/${slug}/`;
  }
  console.log(`[URL] Tooniboy: ${tooniboyUrl}`);

  // 🎯 Scrape Embed Links
  const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);

  // 🎯 Cache Save (TTL: 3 days)
  if (env.CACHE_KV && streams.length > 0) {
    const cacheData = JSON.stringify({ streams, title });
    ctx.waitUntil(
      env.CACHE_KV.put(cacheKey, cacheData, { expirationTtl: 259200 })
    );
    console.log(`[CACHE] SAVED: ${cacheKey} (${streams.length} streams)`);
  }

  // 🎯 Render Player
  const html = generatePlayerHTML(streams, title, tmdbId, season, episode);
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
