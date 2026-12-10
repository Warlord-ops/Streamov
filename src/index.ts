import { Env } from './types';
import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { generatePlayerHTML } from './player';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Debug: TMDB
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

      // Debug: Search
      if (path.startsWith('/debug/search/')) {
        const query = decodeURIComponent(path.replace('/debug/search/', ''));
        const start = Date.now();
        const slug = await getTooniboySlug(query, env.SCRAPER_API_KEY);
        return new Response(
          JSON.stringify({ 
            query, slug, found: !!slug, 
            elapsed_ms: Date.now() - start 
          }, null, 2),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      // Debug: Scrape
      if (path.startsWith('/debug/scrape/')) {
        const parts = path.replace('/debug/scrape/', '').split('/');
        const slug = parts[0];
        const season = parts[1] || '1';
        const episode = parts[2] || '1';
        const tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;

        const start = Date.now();
        const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);

        return new Response(
          JSON.stringify({
            tooniboy_url: tooniboyUrl,
            elapsed_ms: Date.now() - start,
            streams_count: streams.length,
            streams,
          }, null, 2),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      // Main routes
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
  const embedCacheKey = `embed:${type}:${tmdbId}:${season}:${episode}`;
  const slugCacheKey = `slug:${type}:${tmdbId}:${season}`;

  // 🎯 1. Embed Cache Check
  if (env.CACHE_KV) {
    const cachedEmbed = await env.CACHE_KV.get(embedCacheKey);
    if (cachedEmbed) {
      console.log(`[CACHE] EMBED HIT: ${embedCacheKey}`);
      const { streams, title } = JSON.parse(cachedEmbed);
      return new Response(generatePlayerHTML(streams, title, tmdbId, season, episode), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
  }

  // 🎯 2. TMDB Title
  const tmdbData = await getTMDBInfo(tmdbId, type, env.TMDB_API_KEY);
  const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';
  if (!title) throw new Error('Title not found in TMDB');
  console.log(`[TMDB] "${title}"`);

  // 🎯 3. Slug Cache Check
  let slug: string | null = null;
  if (env.CACHE_KV) {
    const cachedSlug = await env.CACHE_KV.get(slugCacheKey);
    if (cachedSlug) {
      console.log(`[CACHE] SLUG HIT: ${cachedSlug}`);
      slug = cachedSlug;
    }
  }

  // 🎯 4. Slug Search (if not cached)
  if (!slug) {
    console.log(`[SLUG] Cache MISS, searching...`);
    slug = await getTooniboySlug(title, env.SCRAPER_API_KEY);
    if (slug && env.CACHE_KV) {
      ctx.waitUntil(
        env.CACHE_KV.put(slugCacheKey, slug, { expirationTtl: 604800 }) // 7 days
      );
      console.log(`[CACHE] SLUG SAVED: ${slug}`);
    }
  }

  if (!slug) {
    return new Response(
      generatePlayerHTML([], `${title} (Search failed)`, tmdbId, season, episode),
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  // 🎯 5. Episode URL
  const tooniboyUrl =
    type === 'tv'
      ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`
      : `https://tooniboy.xyz/movies/${slug}/`;
  console.log(`[URL] ${tooniboyUrl}`);

  // 🎯 6. Scrape
  const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);

  // 🎯 7. Cache Embed Links (3 days)
  if (env.CACHE_KV && streams.length > 0) {
    ctx.waitUntil(
      env.CACHE_KV.put(
        embedCacheKey,
        JSON.stringify({ streams, title }),
        { expirationTtl: 259200 }
      )
    );
    console.log(`[CACHE] EMBED SAVED: ${embedCacheKey} (${streams.length} streams)`);
  }

  return new Response(
    generatePlayerHTML(streams, title, tmdbId, season, episode),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}
