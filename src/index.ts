import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { getReanimeStreams } from './reanime';
import { getTmdbEmbeds, getAnimeEmbeds } from './embeds';
import { redisGet, redisSet } from './redis';
import { generatePlayerHTML } from './player';
import { StreamLink } from './types';

// 🎨 Initial Glass Loading Screen HTML
const getLoadingHTML = () => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; background: #000; display: flex; align-items: center; justify-content: center; height: 100vh; font-family: system-ui, sans-serif; color: #fff; overflow: hidden; }
    .loader { width: 50px; height: 50px; border: 4px solid rgba(255,255,255,0.1); border-top-color: #fff; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto; }
    @keyframes spin { 100% { transform: rotate(360deg); } }
    p { margin-top: 20px; font-size: 14px; letter-spacing: 1px; color: #888; text-transform: uppercase; text-align: center; }
  </style>
</head>
<body>
  <div>
    <div class="loader"></div>
    <p>Fetching Streams...</p>
  </div>
</body>
</html>`;

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // 🎯 Route Handler Wrapper with HTML Streaming
    const streamResponse = async (processLogic: () => Promise<string>) => {
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const encoder = new TextEncoder();

      // ১. সাথে সাথে লোডিং স্ক্রিন পাঠাও
      writer.write(encoder.encode(getLoadingHTML()));

      // ২. ব্যাকগ্রাউন্ডে ডেটা প্রসেস করো
      ctx.waitUntil((async () => {
        try {
          const finalHTML = await processLogic();
          
          // 🚨 Base64 Encoding: ব্রাউজারের কোনো সিনট্যাক্স এরর এড়াতে
          const base64HTML = btoa(unescape(encodeURIComponent(finalHTML)));
          
          const replaceScript = `<script>
            try {
              const b64 = "${base64HTML}";
              const htmlContent = decodeURIComponent(escape(atob(b64)));
              document.open();
              document.write(htmlContent);
              document.close();
            } catch (err) {
              document.body.innerHTML = '<h1 style="color:red;text-align:center;margin-top:50px;">Error loading player</h1>';
            }
          </script>`;
          
          await writer.write(encoder.encode(replaceScript));
        } catch (e: any) {
          await writer.write(encoder.encode(`<script>alert("Error: ${e.message}");</script>`));
        } finally {
          await writer.close();
        }
      })());

      return new Response(readable, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    };

    try {
      // 🎯 TMDB ROUTES
      if (path.startsWith('/tv/') || path.startsWith('/movie/')) {
        const parts = path.split('/').filter(p => p);
        const type = parts[0] as 'tv' | 'movie';
        const tmdbId = parts[1];
        const season = type === 'tv' ? parts[2] : '1';
        const episode = type === 'tv' ? parts[3] : '1';

        if (!tmdbId || (type === 'tv' && (!season || !episode))) {
          return new Response('Invalid URL', { status: 400 });
        }

        return streamResponse(async () => {
          const cacheKey = `tmdb:embed:${tmdbId}:${season}:${episode}`;
          
          // ১. ক্যাশ চেক
          const cached = await redisGet(cacheKey);
          if (cached) {
            const data = JSON.parse(cached);
            return generatePlayerHTML(data.streams, data.title, type, tmdbId, season, episode);
          }

          // ২. TMDB টাইটেল
          const tmdbData = await getTMDBInfo(tmdbId, type);
          const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';

          // ৩. Tooniboy স্ক্র্যাপ
          let scrapedStreams: StreamLink[] = [];
          try {
            const slug = await getTooniboySlug(title);
            if (slug) {
              const tooniUrl = type === 'tv' ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/` : `https://tooniboy.xyz/movies/${slug}/`;
              scrapedStreams = await scrapeTooniboyLinks(tooniUrl);
            }
          } catch (e) {}

          // ৪. পাবলিক এম্বেড
          const embedStreams = getTmdbEmbeds(tmdbId, type, season, episode);
          
          // ৫. মার্জ
          const finalStreams = [...scrapedStreams, ...embedStreams];

          // ৬. ক্যাশে সেভ (৭ দিন)
          ctx.waitUntil(redisSet(cacheKey, JSON.stringify({ streams: finalStreams, title }), 604800));

          return generatePlayerHTML(finalStreams, title, type, tmdbId, season, episode);
        });
      }

      // 🎯 ANILIST ROUTE
      if (path.startsWith('/ani/')) {
        const parts = path.split('/').filter(p => p);
        const anilistId = parts[1];
        const episode = parts[2];

        if (!anilistId || !episode) return new Response('Invalid URL', { status: 400 });

        return streamResponse(async () => {
          const cacheKey = `ani:embed:${anilistId}:${episode}`;
          
          const cached = await redisGet(cacheKey);
          if (cached) {
            const data = JSON.parse(cached);
            return generatePlayerHTML(data.streams, 'Anime', 'ani', anilistId, '1', episode);
          }

          // ১. Reanime স্ক্র্যাপ
          const scrapedStreams = await getReanimeStreams(anilistId, episode);

          // ২. এম্বেড
          const embedStreams = getAnimeEmbeds(anilistId, episode);
          const finalStreams = [...scrapedStreams, ...embedStreams];

          ctx.waitUntil(redisSet(cacheKey, JSON.stringify({ streams: finalStreams }), 604800));

          return generatePlayerHTML(finalStreams, 'Anime Stream', 'ani', anilistId, '1', episode);
        });
      }

      return new Response('Not Found', { status: 404 });

    } catch (err: any) {
      return new Response(`Fatal Error: ${err.message}`, { status: 500 });
    }
  }
};
