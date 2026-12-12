import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { getReanimeStreams } from './reanime';
import { getTmdbEmbeds, getAnimeEmbeds } from './embeds';
import { generatePlayerHTML } from './player';
import { StreamLink } from './types';

// নতুন ফাইল ইমপোর্ট
import { handleDebugRoutes } from './debug';
import { getTmdbCache, setTmdbCache, getAniCache, setAniCache } from './cache';

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 🛠️ 1. Debug Routes (No Cache)
      const debugResponse = await handleDebugRoutes(path);
      if (debugResponse) return debugResponse;

      // 🎯 2. TMDB ROUTES (Movies & TV)
      if (path.startsWith('/tv/') || path.startsWith('/movie/')) {
        const parts = path.split('/').filter(p => p);
        const type = parts[0] as 'tv' | 'movie';
        const tmdbId = parts[1];
        const season = type === 'tv' ? parts[2] : '1';
        const episode = type === 'tv' ? parts[3] : '1';

        if (!tmdbId || (type === 'tv' && (!season || !episode))) {
          return new Response('Invalid URL', { status: 400 });
        }

        let scrapedStreams: StreamLink[] = [];
        let title = '';

        // ১. ক্যাশ চেক (শুধু স্ক্র্যাপ করা ডেটা)
        const cached = await getTmdbCache(tmdbId, season, episode);
        
        if (cached) {
          scrapedStreams = cached.scrapedStreams;
          title = cached.title;
        } else {
          // ২. ক্যাশ মিস হলে TMDB এবং Tooniboy থেকে ডেটা আনবো
          const tmdbData = await getTMDBInfo(tmdbId, type);
          title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';

          let slug: string | null = null;
          try {
            slug = await getTooniboySlug(title);
            if (slug) {
              const tooniUrl = type === 'tv' 
                ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/` 
                : `https://tooniboy.xyz/movies/${slug}/`;
              scrapedStreams = await scrapeTooniboyLinks(tooniUrl);
            }
          } catch (e) {}

          // ৩. ক্যাশে সেভ (Title, Slug এবং Scraped Streams)
          ctx.waitUntil(setTmdbCache(tmdbId, season, episode, { title, slug, scrapedStreams }));
        }

        // ৪. এম্বেড প্রোভাইডার লিংক সবসময় টাটকা জেনারেট হবে (ক্যাশ হবে না)
        const embedStreams = getTmdbEmbeds(tmdbId, type, season, episode);
        
        // ৫. ফাইনাল মার্জ
        const finalStreams = [...scrapedStreams, ...embedStreams];

        const html = generatePlayerHTML(finalStreams, title, type, tmdbId, season, episode);
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      // 🎯 3. ANILIST ROUTE
      if (path.startsWith('/ani/')) {
        const parts = path.split('/').filter(p => p);
        const anilistId = parts[1];
        const episode = parts[2];

        if (!anilistId || !episode) {
          return new Response('Invalid URL', { status: 400 });
        }

        let scrapedStreams: StreamLink[] = [];

        // ১. ক্যাশ চেক (শুধু স্ক্র্যাপ করা ডেটা)
        const cached = await getAniCache(anilistId, episode);
        
        if (cached) {
          scrapedStreams = cached.scrapedStreams;
        } else {
          // ২. ক্যাশ মিস হলে Reanime থেকে স্ক্র্যাপ করবো
          scrapedStreams = await getReanimeStreams(anilistId, episode);
          
          // ৩. ক্যাশে সেভ
          ctx.waitUntil(setAniCache(anilistId, episode, { scrapedStreams }));
        }

        // ৪. এম্বেড প্রোভাইডার লিংক সবসময় টাটকা জেনারেট হবে (ক্যাশ হবে না)
        const embedStreams = getAnimeEmbeds(anilistId, episode);
        
        // ৫. ফাইনাল মার্জ
        const finalStreams = [...scrapedStreams, ...embedStreams];

        const html = generatePlayerHTML(finalStreams, 'Anime Stream', 'ani', anilistId, '1', episode);
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      return new Response('Not Found', { status: 404 });

    } catch (err: any) {
      return new Response(`Fatal Error: ${err.message}`, { status: 500 });
    }
  }
};
