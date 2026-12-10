import { Env } from './types';
import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { generatePlayerHTML } from './player';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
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
        'Sandbox Player | Use /tv/{id}/{season}/{episode} or /movie/{id}',
        { status: 200 }
      );
    } catch (err: any) {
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

  if (env.CACHE_KV) {
    const cached = await env.CACHE_KV.get(cacheKey);
    if (cached) {
      const { streams, title } = JSON.parse(cached);
      const html = generatePlayerHTML(streams, title, tmdbId, season, episode);
      return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
  }

  const tmdbData = await getTMDBInfo(tmdbId, type, env.TMDB_API_KEY);
  const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';

  if (!title) {
    throw new Error('Title not found in TMDB');
  }

  const slug = await getTooniboySlug(title);
  if (!slug) {
    const html = generatePlayerHTML([], `${title} (Not on Tooniboy)`, tmdbId, season, episode);
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  let tooniboyUrl = '';
  if (type === 'tv') {
    tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;
  } else {
    tooniboyUrl = `https://tooniboy.xyz/movies/${slug}/`;
  }

  const streams = await scrapeTooniboyLinks(tooniboyUrl, env.SCRAPER_API_KEY);

  if (env.CACHE_KV && streams.length > 0) {
    const cacheData = JSON.stringify({ streams, title });
    ctx.waitUntil(
      env.CACHE_KV.put(cacheKey, cacheData, { expirationTtl: 259200 })
    );
  }

  const html = generatePlayerHTML(streams, title, tmdbId, season, episode);
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
