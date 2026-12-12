import { getTMDBInfo } from './tmdb';
import { getTooniboySlug, scrapeTooniboyLinks } from './tooniboy';
import { getReanimeStreams } from './reanime';

export async function handleDebugRoutes(path: string): Promise<Response | null> {
  const jsonHeaders = { 'Content-Type': 'application/json' };

  // 1. TMDB Test: /debug/tmdb/tv/123876
  if (path.startsWith('/debug/tmdb/')) {
    const parts = path.split('/').filter(p => p);
    const type = parts[2] as 'tv' | 'movie';
    const tmdbId = parts[3];
    try {
      const data = await getTMDBInfo(tmdbId, type);
      return new Response(JSON.stringify(data, null, 2), { headers: jsonHeaders });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: jsonHeaders });
    }
  }

  // 2. Tooniboy Search Test: /debug/search/Komi%20Cant%20Communicate
  if (path.startsWith('/debug/search/')) {
    const query = decodeURIComponent(path.replace('/debug/search/', ''));
    const slug = await getTooniboySlug(query);
    return new Response(JSON.stringify({ query, slug, found: !!slug }, null, 2), { headers: jsonHeaders });
  }

  // 3. Tooniboy Scrape Test: /debug/scrape/komi-cant-communicate/1/1
  if (path.startsWith('/debug/scrape/')) {
    const parts = path.split('/').filter(p => p);
    const slug = parts[2];
    const season = parts[3] || '1';
    const episode = parts[4] || '1';
    const tooniboyUrl = `https://tooniboy.xyz/episode/${slug}-${season}x${episode}/`;
    const streams = await scrapeTooniboyLinks(tooniboyUrl);
    return new Response(JSON.stringify({ tooniboy_url: tooniboyUrl, streams_count: streams.length, streams }, null, 2), { headers: jsonHeaders });
  }

  // 4. Reanime Test: /debug/reanime/178788/1
  if (path.startsWith('/debug/reanime/')) {
    const parts = path.split('/').filter(p => p);
    const anilistId = parts[2];
    const episode = parts[3];
    const streams = await getReanimeStreams(anilistId, episode);
    return new Response(JSON.stringify({ anilistId, episode, streams_count: streams.length, streams }, null, 2), { headers: jsonHeaders });
  }

  return null; // ডিবাগ রাউট না হলে null রিটার্ন করবে
}
