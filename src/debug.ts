import { getTMDBInfo } from './tmdb';
import { getTooniboySlug } from './tooniboy';
import { getReanimeStreams } from './reanime';
import { fetchWithScraper } from './scraper';

export async function handleDebugRoutes(path: string): Promise<Response | null> {
  const jsonHeaders = { 'Content-Type': 'application/json' };

  // ==========================================
  // 1. TMDB Debug
  // /debug/tmdb/tv/{id}/{season}/{episode}
  // /debug/tmdb/movie/{id}
  // ==========================================
  if (path.startsWith('/debug/tmdb/')) {
    const parts = path.split('/').filter(p => p);
    const type = parts[2] as 'tv' | 'movie';
    const id = parts[3];
    
    try {
      const data = await getTMDBInfo(id, type);
      return new Response(JSON.stringify(data, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // ==========================================
  // 2. Tooniboy Dynamic (TMDB -> Search -> Scrape)
  // /debug/tooniboy/tv/{id}/{season}/{episode}
  // /debug/tooniboy/movie/{id}
  // ==========================================
  if (path.startsWith('/debug/tooniboy/') && !path.startsWith('/debug/tooniboy/scrap/')) {
    const parts = path.split('/').filter(p => p);
    const type = parts[2] as 'tv' | 'movie';
    const id = parts[3];
    const season = type === 'tv' ? parts[4] : '1';
    const episode = type === 'tv' ? parts[5] : '1';

    try {
      const tmdbData = await getTMDBInfo(id, type);
      const title = type === 'tv' ? tmdbData.name || '' : tmdbData.title || '';
      const slug = await getTooniboySlug(title);
      
      if (!slug) {
        return new Response(JSON.stringify({ error: 'Slug not found on Tooniboy', title }, null, 2), { headers: jsonHeaders });
      }

      const tooniboyUrl = type === 'tv'
        ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`
        : `https://tooniboy.xyz/movies/${slug}/`;

      // স্ক্র্যাপার দিয়ে র- HTML আনা
      const rawHtml = await fetchWithScraper(tooniboyUrl);
      
      // কোনো ফিল্টার ছাড়া সব data-src বের করা
      const regex = /data-src="(https?:\/\/[^"]+)"/g;
      const rawUrls: string[] = [];
      let m;
      while ((m = regex.exec(rawHtml)) !== null) {
        rawUrls.push(m[1]);
      }

      return new Response(JSON.stringify({ 
        title, slug, tooniboyUrl, 
        raw_data_src_count: rawUrls.length,
        raw_urls: rawUrls 
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // ==========================================
  // 3. Tooniboy Direct Scrape (Bypass TMDB)
  // /debug/tooniboy/scrap/movies/{slug}
  // /debug/tooniboy/scrap/episode/{slug}
  // ==========================================
  if (path.startsWith('/debug/tooniboy/scrap/')) {
    // path হবে এরকম: /debug/tooniboy/scrap/movies/slug অথবা /debug/tooniboy/scrap/episode/slug
    const parts = path.split('/').filter(p => p);
    const type = parts[3]; // 'movies' or 'episode'
    const slug = parts[4]; // 'demon-slayer...'
    
    if (!type || !slug) {
      return new Response(JSON.stringify({ error: 'Invalid format. Use /debug/tooniboy/scrap/movies/{slug} or /debug/tooniboy/scrap/episode/{slug}' }), { headers: jsonHeaders });
    }

    const tooniboyUrl = `https://tooniboy.xyz/${type}/${slug}/`;

    try {
      const rawHtml = await fetchWithScraper(tooniboyUrl);
      
      const regex = /data-src="(https?:\/\/[^"]+)"/g;
      const rawUrls: string[] = [];
      let m;
      while ((m = regex.exec(rawHtml)) !== null) {
        rawUrls.push(m[1]);
      }

      return new Response(JSON.stringify({ 
        tooniboyUrl, 
        raw_data_src_count: rawUrls.length,
        raw_urls: rawUrls 
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // ==========================================
  // 4. Reanime Debug
  // /debug/reanime/{anilist_id}/{episode}
  // ==========================================
  if (path.startsWith('/debug/reanime/')) {
    const parts = path.split('/').filter(p => p);
    const anilistId = parts[2];
    const episode = parts[3];

    try {
      const url = `https://reanime.cz/api/flix/${anilistId}/${episode}`;
      
      // সরাসরি স্ক্র্যাপার দিয়ে র- ডেটা আনা
      let rawText = '';
      try {
        rawText = await fetchWithScraper(url);
      } catch (e) {
        return new Response(JSON.stringify({ error: 'Scraper failed for Reanime', details: e }), { headers: jsonHeaders });
      }
      
      // র- JSON পার্স করার চেষ্টা
      let parsedData = null;
      try {
        parsedData = JSON.parse(rawText);
      } catch (e) {
        // যদি JSON না হয়, র- টেক্সট দেখাবে
      }

      // মেইন সিস্টেমের ফিল্টার করা ডেটা (তুলনার জন্য)
      const filteredStreams = await getReanimeStreams(anilistId, episode);

      return new Response(JSON.stringify({ 
        anilistId, episode,
        raw_response: parsedData || rawText,
        filtered_streams: filteredStreams // আমাদের সিস্টেম আসলে এই ডেটাটা প্লেয়ারে পাঠায়
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  return null; 
}
