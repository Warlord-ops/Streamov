import { TooniboySearchResponse, StreamLink } from './types';
import { getMatchScore, fetchWithTimeout } from './utils';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://tooniboy.xyz/',
};

function encodeQuery(q: string): string {
  return encodeURIComponent(q);
}

async function searchDirect(query: string): Promise<TooniboySearchResponse | null> {
  try {
    const url = `https://tooniboy.xyz/search/all?q=${encodeQuery(query)}`;
    const res = await fetchWithTimeout(url, { headers: BROWSER_HEADERS }, 6000);
    if (!res.ok) return null;
    const text = await res.text();
    if (text.trim().startsWith('<')) return null;
    const json = JSON.parse(text) as TooniboySearchResponse;
    return json.data?.length > 0 ? json : null;
  } catch { return null; }
}

async function searchViaScraper(
  query: string,
  apiKey: string
): Promise<TooniboySearchResponse | null> {
  try {
    const targetUrl = `https://tooniboy.xyz/search/all?q=${encodeQuery(query)}`;
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      targetUrl
    )}&x-api-key=${apiKey}&browser=false&proxy_type=residential`;

    const res = await fetchWithTimeout(scraperUrl, {}, 12000);
    if (!res.ok) return null;
    const text = await res.text();
    if (text.trim().startsWith('<')) return null;
    const json = JSON.parse(text) as TooniboySearchResponse;
    return json.data?.length > 0 ? json : null;
  } catch { return null; }
}

async function trySearch(
  query: string,
  apiKey?: string
): Promise<TooniboySearchResponse | null> {
  // Direct first (fast ~500ms)
  const direct = await searchDirect(query);
  if (direct) {
    console.log(`[SEARCH] "${query}" → direct OK`);
    return direct;
  }

  // Scraper fallback (~3-5s)
  if (apiKey) {
    const scraped = await searchViaScraper(query, apiKey);
    if (scraped) {
      console.log(`[SEARCH] "${query}" → scraper OK`);
      return scraped;
    }
  }

  console.log(`[SEARCH] "${query}" → ✗`);
  return null;
}

function extractSlug(title: string, result: TooniboySearchResponse): string | null {
  let bestMatch = result.data[0];
  let bestScore = 0;

  for (const item of result.data) {
    const score = getMatchScore(title, item.title);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  if (bestScore < 25) return null;

  const m = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
  if (!m) return null;
  console.log(`[MATCH] "${bestMatch.title}" (${bestScore.toFixed(0)}) → ${m[1]}`);
  return m[1];
}

export async function getTooniboySlug(
  title: string,
  apiKey?: string
): Promise<string | null> {
  console.log(`[SLUG] Searching: "${title}"`);
  const words = title.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return null;

  const firstWord = words[0];
  const fullTitle = title;

  // 🎯 Phase 1: Parallel [first word, full title] (both direct-first)
  const [firstWordResult, fullTitleResult] = await Promise.all([
    trySearch(firstWord, apiKey),
    fullTitle !== firstWord ? trySearch(fullTitle, apiKey) : Promise.resolve(null),
  ]);

  // Prefer full title match (more specific), then first word
  for (const result of [fullTitleResult, firstWordResult]) {
    if (result) {
      const slug = extractSlug(title, result);
      if (slug) return slug;
    }
  }

  // 🎯 Phase 2: More variations sequentially (rare fallback)
  const moreQueries: string[] = [];
  for (let i = words.length - 1; i >= 2; i--) {
    const q = words.slice(0, i).join(' ');
    if (q !== fullTitle && q !== firstWord) moreQueries.push(q);
  }

  for (const query of [...new Set(moreQueries)]) {
    const result = await trySearch(query, apiKey);
    if (result) {
      const slug = extractSlug(title, result);
      if (slug) return slug;
    }
  }

  return null;
}

export async function scrapeTooniboyLinks(
  url: string,
  apiKey: string
): Promise<StreamLink[]> {
  try {
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      url
    )}&x-api-key=${apiKey}&browser=false&proxy_type=residential`;

    console.log(`[SCRAPE] ${url}`);
    const res = await fetchWithTimeout(scraperUrl, {}, 20000);
    if (!res.ok) {
      console.log(`[SCRAPE] HTTP ${res.status}`);
      return [];
    }

    const html = await res.text();
    console.log(`[SCRAPE] HTML: ${html.length}b`);

    const regex = /data-src="(https?:\/\/[^"]+)"/g;
    const links: StreamLink[] = [];
    const seen = new Set<string>();
    let m;

    while ((m = regex.exec(html)) !== null) {
      const link = m[1];
      if (seen.has(link)) continue;
      if (link.match(/\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/i)) continue;
      if (link.includes('/image/')) continue;
      if (link.includes('image.tmdb.org')) continue;
      if (link.includes('wp-content/uploads')) continue;

      seen.add(link);

      let serverName = 'Server';
      try {
        const domain = new URL(link).hostname;
        if (domain.includes('abyss')) serverName = 'Abyss';
        else if (domain.includes('vidmoly')) serverName = 'Vidmoly';
        else if (domain.includes('filesforever')) serverName = 'Filesforever';
        else if (domain.includes('cloudy')) serverName = 'Cloudy';
        else if (domain.includes('strmup')) serverName = 'Strmup';
        else if (domain.includes('turbonewvid')) serverName = 'Turbo';
        else if (domain.includes('ravok')) serverName = 'Ravok';
        else if (domain.includes('blakite')) serverName = 'Blakite';
        else serverName = domain.split('.')[0];
      } catch {}

      links.push({ server: serverName, url: link });
    }

    console.log(`[SCRAPE] ${links.length} streams`);
    return links;
  } catch (e: any) {
    console.log(`[SCRAPE] ${e.message}`);
    return [];
  }
}
