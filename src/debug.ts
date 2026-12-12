import { getTMDBInfo } from './tmdb';
import { getTooniboySlug } from './tooniboy';
import { getReanimeStreams } from './reanime';
import { fetchWithScraper } from './scraper';

// 🔥 র- HTML থেকে সমস্ত লিংক বের করার নতুন ফাংশন
function extractAllUrls(html: string): string[] {
  const urls = new Set<string>();
  
  // ১. src এবং data-src অ্যাট্রিবিউট থেকে
  const attrRegex = /(?:src|data-src|data-lazy-src|data-lzy-src)=["']([^"']+)["']/g;
  let m;
  while ((m = attrRegex.exec(html)) !== null) {
    if (m[1].startsWith('http') || m[1].startsWith('//')) urls.add(m[1]);
  }

  // ২. স্ক্রিপ্ট বা টেক্সটের ভেতর থেকে সমস্ত http লিংক
  const rawRegex = /https?:\/\/[^\s"'<>\\]+/g;
  while ((m = rawRegex.exec(html)) !== null) {
    // শেষের কিছু অপ্রয়োজনীয় ক্যারেক্টার কেটে ফেলা (যেমন কমা বা ব্র্যাকেট)
    urls.add(m[0].replace(/[,;)]+$/, ''));
  }

  // ৩. নরমালাইজ করা (// দিয়ে শুরু হলে https: যোগ করা)
  return Array.from(urls).map(u => u.startsWith('//') ? `https:${u}` : u);
}

export async function handleDebugRoutes(path: string): Promise<Response | null> {
  const jsonHeaders = { 'Content-Type': 'application/json' };

  // 1. TMDB Debug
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

  // 2. Tooniboy Dynamic (TMDB -> Search -> Scrape)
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
      
      if (!slug) return new Response(JSON.stringify({ error: 'Slug not found', title }), { headers: jsonHeaders });

      const tooniboyUrl = type === 'tv'
        ? `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`
        : `https://tooniboy.xyz/movies/${slug}/`;

      const rawHtml = await fetchWithScraper(tooniboyUrl);
      const rawUrls = extractAllUrls(rawHtml);

      return new Response(JSON.stringify({ 
        title, slug, tooniboyUrl, 
        total_urls_found: rawUrls.length,
        raw_urls: rawUrls 
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // 3. Tooniboy Direct Scrape (Bypass TMDB)
  if (path.startsWith('/debug/tooniboy/scrap/')) {
    const parts = path.split('/').filter(p => p);
    const type = parts[3]; 
    const slug = parts[4]; 
    
    if (!type || !slug) return new Response(JSON.stringify({ error: 'Invalid format' }), { headers: jsonHeaders });

    const tooniboyUrl = `https://tooniboy.xyz/${type}/${slug}/`;

    try {
      const rawHtml = await fetchWithScraper(tooniboyUrl);
      const rawUrls = extractAllUrls(rawHtml);

      return new Response(JSON.stringify({ 
        tooniboyUrl, 
        total_urls_found: rawUrls.length,
        raw_urls: rawUrls 
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // 4. Reanime Debug
  if (path.startsWith('/debug/reanime/')) {
    const parts = path.split('/').filter(p => p);
    const anilistId = parts[2];
    const episode = parts[3];

    try {
      const url = `https://reanime.cz/api/flix/${anilistId}/${episode}`;
      const rawText = await fetchWithScraper(url);
      let parsedData = null;
      try { parsedData = JSON.parse(rawText); } catch (e) {}

      const filteredStreams = await getReanimeStreams(anilistId, episode);

      return new Response(JSON.stringify({ 
        anilistId, episode,
        raw_response: parsedData || rawText,
        filtered_streams: filteredStreams
      }, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  return null; 
}
