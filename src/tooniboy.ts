import { TooniboySearchResponse, StreamLink } from './types';
import { getMatchScore, fetchWithTimeout } from './utils';

// 🎯 Search API তে হিট করার কমন হেডার (Cloudflare bypass)
const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://tooniboy.xyz/',
};

// 🎯 Direct Fetch দিয়ে Search করা
async function searchDirect(query: string): Promise<TooniboySearchResponse | null> {
  try {
    // Apostrophe, !, (, ) encode করা (encodeURIComponent এগুলো encode করে না)
    const encodedQuery = encodeURIComponent(query)
      .replace(/'/g, '%27')
      .replace(/!/g, '%21')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29');

    const searchUrl = `https://tooniboy.xyz/search/all?q=${encodedQuery}`;
    const res = await fetchWithTimeout(searchUrl, { headers: BROWSER_HEADERS }, 8000);

    if (!res.ok) {
      console.log(`[TOONIBOY] Direct fetch failed with status ${res.status}`);
      return null;
    }

    const text = await res.text();
    
    // যদি HTML পেজ আসে (Cloudflare challenge), তাহলে null রিটার্ন
    if (text.trim().startsWith('<')) {
      console.log(`[TOONIBOY] Got HTML instead of JSON (Cloudflare block?)`);
      return null;
    }

    const json = JSON.parse(text) as TooniboySearchResponse;
    if (!json.data || json.data.length === 0) return null;
    return json;
  } catch (e: any) {
    console.log(`[TOONIBOY] Direct fetch error: ${e.message}`);
    return null;
  }
}

// 🎯 Scraper API দিয়ে Search করা (Fallback)
async function searchViaScraper(
  query: string,
  scraperApiKey: string
): Promise<TooniboySearchResponse | null> {
  try {
    const encodedQuery = encodeURIComponent(query)
      .replace(/'/g, '%27')
      .replace(/!/g, '%21')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29');

    const targetUrl = `https://tooniboy.xyz/search/all?q=${encodedQuery}`;
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      targetUrl
    )}&x-api-key=${scraperApiKey}&browser=false&proxy_type=residential`;

    const res = await fetchWithTimeout(scraperUrl, {}, 15000);
    if (!res.ok) {
      console.log(`[TOONIBOY] Scraper fetch failed: ${res.status}`);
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

// 🎯 Public: Slug Resolver (Direct → Scraper Fallback)
export async function getTooniboySlug(
  title: string,
  scraperApiKey?: string
): Promise<string | null> {
  console.log(`[TOONIBOY] Searching for: ${title}`);

  // Step 1: Direct fetch চেষ্টা
  let result = await searchDirect(title);

  // Step 2: Direct ফেইল করলে Scraper API দিয়ে চেষ্টা
  if (!result && scraperApiKey) {
    console.log(`[TOONIBOY] Direct failed, trying Scraper API...`);
    result = await searchViaScraper(title, scraperApiKey);
  }

  if (!result || !result.data || result.data.length === 0) {
    console.log(`[TOONIBOY] No results for: ${title}`);
    return null;
  }

  // Step 3: Fuzzy Match করে সেরা result বেছে নাও
  let bestMatch = result.data[0];
  let bestScore = 0;

  for (const item of result.data) {
    const score = getMatchScore(title, item.title);
    console.log(`[TOONIBOY] Candidate: "${item.title}" | Score: ${score.toFixed(1)}`);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  console.log(`[TOONIBOY] Best: "${bestMatch.title}" | Score: ${bestScore.toFixed(1)}`);

  if (bestScore < 30) {
    console.log(`[TOONIBOY] Score too low (<30), rejecting`);
    return null;
  }

  const slugMatch = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
  const slug = slugMatch ? slugMatch[1] : null;
  console.log(`[TOONIBOY] Extracted slug: ${slug}`);
  return slug;
}

// 🎯 Episode Page Scraper (Embed Links)
export async function scrapeTooniboyLinks(
  url: string,
  scraperApiKey: string
): Promise<StreamLink[]> {
  try {
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      url
    )}&x-api-key=${scraperApiKey}&browser=false&proxy_type=residential`;

    const res = await fetchWithTimeout(scraperUrl, {}, 15000);
    if (!res.ok) {
      console.log(`[SCRAPE] Failed to fetch episode page: ${res.status}`);
      return [];
    }

    const html = await res.text();
    const regex = /data-src="(https?:\/\/[^"]+)"/g;
    const links: StreamLink[] = [];
    const seen = new Set<string>();
    let match;

    while ((match = regex.exec(html)) !== null) {
      const link = match[1];
      if (seen.has(link)) continue;

      if (
        !link.includes('embed') &&
        !link.includes('player') &&
        !link.includes('video')
      ) {
        continue;
      }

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
