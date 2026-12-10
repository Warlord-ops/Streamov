import { TooniboySearchResponse, StreamLink } from './types';
import { getMatchScore, fetchWithTimeout } from './utils';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://tooniboy.xyz/',
};

function encodeQuery(query: string): string {
  return encodeURIComponent(query)
    .replace(/'/g, '%27')
    .replace(/!/g, '%21')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

async function searchDirect(query: string): Promise<TooniboySearchResponse | null> {
  try {
    const searchUrl = `https://tooniboy.xyz/search/all?q=${encodeQuery(query)}`;
    const res = await fetchWithTimeout(searchUrl, { headers: BROWSER_HEADERS }, 8000);

    if (!res.ok) {
      console.log(`[TOONIBOY] Direct fetch status ${res.status}`);
      return null;
    }

    const text = await res.text();
    if (text.trim().startsWith('<')) {
      console.log(`[TOONIBOY] Got HTML instead of JSON`);
      return null;
    }

    const json = JSON.parse(text) as TooniboySearchResponse;
    if (!json.data || json.data.length === 0) return null;
    return json;
  } catch (e: any) {
    console.log(`[TOONIBOY] Direct error: ${e.message}`);
    return null;
  }
}

async function searchViaScraper(
  query: string,
  scraperApiKey: string
): Promise<TooniboySearchResponse | null> {
  try {
    const targetUrl = `https://tooniboy.xyz/search/all?q=${encodeQuery(query)}`;
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      targetUrl
    )}&x-api-key=${scraperApiKey}&browser=false&proxy_type=residential`;

    const res = await fetchWithTimeout(scraperUrl, {}, 15000);
    if (!res.ok) {
      console.log(`[TOONIBOY] Scraper search status ${res.status}`);
      return null;
    }

    const text = await res.text();
    const json = JSON.parse(text) as TooniboySearchResponse;
    if (!json.data || json.data.length === 0) return null;
    return json;
  } catch (e: any) {
    console.log(`[TOONIBOY] Scraper error: ${e.message}`);
    return null;
  }
}

export async function getTooniboySlug(
  title: string,
  scraperApiKey?: string
): Promise<string | null> {
  console.log(`[TOONIBOY] Searching: "${title}"`);

  let result = await searchDirect(title);

  if (!result && scraperApiKey) {
    console.log(`[TOONIBOY] Direct failed, trying Scraper...`);
    result = await searchViaScraper(title, scraperApiKey);
  }

  if (!result || !result.data || result.data.length === 0) {
    console.log(`[TOONIBOY] No results`);
    return null;
  }

  let bestMatch = result.data[0];
  let bestScore = 0;

  for (const item of result.data) {
    const score = getMatchScore(title, item.title);
    console.log(`[TOONIBOY] "${item.title}" → ${score.toFixed(1)}`);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  if (bestScore < 30) {
    console.log(`[TOONIBOY] Score too low: ${bestScore}`);
    return null;
  }

  const slugMatch = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
  const slug = slugMatch ? slugMatch[1] : null;
  console.log(`[TOONIBOY] Slug: ${slug}`);
  return slug;
}

export async function scrapeTooniboyLinks(
  url: string,
  scraperApiKey: string
): Promise<StreamLink[]> {
  try {
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      url
    )}&x-api-key=${scraperApiKey}&browser=false&proxy_type=residential`;

    console.log(`[SCRAPE] Fetching: ${url}`);
    const res = await fetchWithTimeout(scraperUrl, {}, 20000);

    if (!res.ok) {
      console.log(`[SCRAPE] Scraper API status ${res.status}`);
      return [];
    }

    const html = await res.text();
    console.log(`[SCRAPE] HTML length: ${html.length}`);

    const regex = /data-src="(https?:\/\/[^"]+)"/g;
    const links: StreamLink[] = [];
    const seen = new Set<string>();
    let match;

    while ((match = regex.exec(html)) !== null) {
      const link = match[1];

      // 🎯 Filter: শুধু ভিডিও সার্ভার URL রাখব, ইমেজ/থাম্বনেইল বাদ
      if (seen.has(link)) continue;
      if (link.match(/\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/i)) continue;
      if (link.includes('/image/')) continue;
      if (link.includes('image.tmdb.org')) continue;
      if (link.includes('animesalt.cx/wp-content/uploads')) continue;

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
      } catch {
        serverName = 'Server';
      }

      links.push({ server: serverName, url: link });
    }

    console.log(`[SCRAPE] Found ${links.length} streams`);
    return links;
  } catch (e: any) {
    console.log(`[SCRAPE] Error: ${e.message}`);
    return [];
  }
}
