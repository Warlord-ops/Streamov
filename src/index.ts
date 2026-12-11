import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { getReanimeStreams } from './reanime';
import { getTmdbEmbeds, getAnimeEmbeds } from './embeds';
import { redisGet, redisSet } from './redis';
import { generatePlayerHTML } from './player';
import { StreamLink } from './types';

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 🛠️ DEBUG ROUTES (For Testing)
      
      // 1. TMDB Test: /debug/tmdb/tv/123876
      if (path.startsWith('/debug/tmdb/')) {
        const parts = path.split('/').filter(p => p);
        const type = parts[2] as 'tv' | 'movie';
        const tmdbId = parts[3];
        try {
          const data = await getTMDBInfo(tmdbId, type);
          return new Response(JSON.stringify(data, null, 2), { headers: { 'Content-Type': 'application/json' } });
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
      }

      // 2. Tooniboy Search Test: /debug/search/Komi%20Cant%20Communicate
      if (path.startsWith('/debug/search/')) {
        const query = decodeURIComponent(path.replace('/debug/search/', ''));
        const slug = await getTooniboySlug(query);
        return new Response(JSON.stringify({ query, slug, found: !!slug }, null, 2), { headers: { 'Content-Type': 'application/json' } });
      }

      // 3. Tooniboy Scrape Test: /debug/scrape/komi-cant-communicate/1/1
      if (path.startsWith('/debug/scrape/')) {
        const parts = path.split('/').filter(p => p);
        const slug = parts[2];
        const season = parts[3] || '1';
        const episode = parts[4] || '1';
        const tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;
        const streams = await scrapeTooniboyLinks(tooniboyUrl);
        return new Response(JSON.stringify({ tooniboy_url: tooniboyUrl, streams_count: streams.length, streams }, null, 2), { headers: { 'Content-Type': 'application/json' } });
      }

      // 4. Reanime Test: /debug/reanime/178788/1
      if (path.startsWith('/debug/reanime/')) {
        const parts = path.split('/').filter(p => p);
        const anilistId = parts[2];
        const episode = parts[3];
        const streams = await getReanimeStreams(anilistId, episode);
        return new Response(JSON.stringify({ anilistId, episode, streams_count: streams.length, streams }, null, 2), { headers: { 'Content-Type': 'application/json' } });
      }

      // 🎯 TMDB ROUTES (Movies & TV)
      if (path.startsWith('/tv/') || path.startsWith('/movie/')) {
        const parts = path.split('/').filter(p => p);
        const type = parts[0] as 'tv' | 'movie';
        const tmdbId = parts[1];
        const season = type === 'tv' ? parts[2] : '1';
        const episode = type === 'tv' ? parts[3] : '1';

        if (!tmdbId || (type === 'tv' && (!season || !episode))) {
          return new Response('Invalid URL', { status: 400 });
        }

        const cacheKey = `tmdb:embed:${tmdbId}:${season}:${episode}`;
        
        // ১. ক্যাশ চেক
        const cached = await redisGet(cacheKey);
        if (cached) {
          const data = JSON.parse(cached);
          const html = generatePlayerHTML(data.streams, data.title, type, tmdbId, season, episode);
          return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }

        // ২. TMDB টাইটেল
        const tmdbData = await getTMDBInfo(tmdbId, type);
        const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';

        // ৩. Tooniboy স্ক্র্যাপ (Anime)
        let scrapedStreams: StreamLink[] = [];
        try {
          const slug = await getTooniboySlug(title);
          if (slug) {
            const tooniUrl = type === 'tv' 
              ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/` 
              : `https://tooniboy.xyz/movies/${slug}/`;
            scrapedStreams = await scrapeTooniboyLinks(tooniUrl);
          }
        } catch (e) {}

        // ৪. পাবলিক এম্বেড
        const embedStreams = getTmdbEmbeds(tmdbId, type, season, episode);
        
        // ৫. মার্জ
        const finalStreams = [...scrapedStreams, ...embedStreams];

        // ৬. ক্যাশে সেভ (৭ দিন)
        ctx.waitUntil(redisSet(cacheKey, JSON.stringify({ streams: finalStreams, title }), 604800));

        const html = generatePlayerHTML(finalStreams, title, type, tmdbId, season, episode);
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      // 🎯 ANILIST ROUTE
      if (path.startsWith('/ani/')) {
        const parts = path.split('/').filter(p => p);
        const anilistId = parts[1];
        const episode = parts[2];

        if (!anilistId || !episode) {
          return new Response('Invalid URL', { status: 400 });
        }

        const cacheKey = `ani:embed:${anilistId}:${episode}`;
        
        // ১. ক্যাশ চেক
        const cached = await redisGet(cacheKey);
        if (cached) {
          const data = JSON.parse(cached);
          const html = generatePlayerHTML(data.streams, 'Anime', 'ani', anilistId, '1', episode);
          return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }

        // ২. Reanime স্ক্র্যাপ
        const scrapedStreams = await getReanimeStreams(anilistId, episode);

        // ৩. এম্বেড
        const embedStreams = getAnimeEmbeds(anilistId, episode);
        const finalStreams = [...scrapedStreams, ...embedStreams];

        // ৪. ক্যাশে সেভ (৭ দিন)
        ctx.waitUntil(redisSet(cacheKey, JSON.stringify({ streams: finalStreams }), 604800));

        const html = generatePlayerHTML(finalStreams, 'Anime Stream', 'ani', anilistId, '1', episode);
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      return new Response('Not Found', { status: 404 });

    } catch (err: any) {
      return new Response(`Fatal Error: ${err.message}`, { status: 500 });
    }
  }
};
