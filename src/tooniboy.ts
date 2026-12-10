import { TooniboySearchResponse, StreamLink } from './types';
import { getMatchScore, fetchWithTimeout } from './utils';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://tooniboy.xyz/',
};

// 🎯 Query variations: full title → 3 words → 2 words → 1 word
function generateQueryVariations(title: string): string[] {
  const variations: string[] = [];
  const words = title.split(/\s+/).filter((w) => w.length > 0);

  // From longest to shortest (progressive truncation)
  for (let i = words.length; i >= 1; i--) {
    const truncated = words.slice(0, i).join(' ');
    
    // With original punctuation
    variations.push(truncated);
    
    // Without apostrophes (Komi Can't → Komi Cant)
    const noApos = truncated.replace(/['']/g, '');
    if (noApos !== truncated) variations.push(noApos);
  }

  // Deduplicate while preserving order
  return [...new Set(variations)].filter((q) => q.length > 0);
}

// 🎯 Match Tooniboy's own frontend behavior (plain encodeURIComponent)
function encodeQuery(query: string): string {
  return encodeURIComponent(query);
}

async function searchDirect(query: string): Promise<TooniboySearchResponse | null> {
  try {
    const searchUrl = `https://tooniboy.xyz/search/all?q=${encodeQuery(query)}`;
    const res = await fetchWithTimeout(searchUrl, { headers: BROWSER_HEADERS }, 8000);

    if (!res.ok) {
      console.log(`[DIRECT] "${query}" → HTTP ${res.status}`);
      return null;
    }

    const text = await res.text();
    if (text.trim().startsWith('<')) {
      console.log(`[DIRECT] "${query}" → HTML (blocked)`);
      return null;
    }

    const json = JSON.parse(text) as TooniboySearchResponse;
    const count = json.data?.length || 0;
    console.log(`[DIRECT] "${query}" → ${count} results`);

    return count > 0 ? json : null;
  } catch (e: any) {
    console.log(`[DIRECT] "${query}" error: ${e.message}`);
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
      console.log(`[SCRAPER-SEARCH] "${query}" → HTTP ${res.status}`);
      return null;
    }

    const text = await res.text();
    if (text.trim().startsWith('<')) {
      console.log(`[SCRAPER-SEARCH] "${query}" → HTML`);
      return null;
    }

    const json = JSON.parse(text) as TooniboySearchResponse;
    const count = json.data?.length || 0;
    console.log(`[SCRAPER-SEARCH] "${query}" → ${count} results`);

    return count > 0 ? json : null;
  } catch (e: any) {
    console.log(`[SCRAPER-SEARCH] "${query}" error: ${e.message}`);
    return null;
  }
}

function extractSlug(
  originalTitle: string,
  result: TooniboySearchResponse
): string | null {
  let bestMatch = result.data[0];
  let bestScore = 0;

  for (const item of result.data) {
    const score = getMatchScore(originalTitle, item.title);
    console.log(`[MATCH] "${item.title}" → ${score.toFixed(1)}`);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  if (bestScore < 25) {
    console.log(`[MATCH] Score too low: ${bestScore.toFixed(1)}`);
    return null;
  }

  const slugMatch = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
  const slug = slugMatch ? slugMatch[1] : null;
  console.log(`[MATCH] ✓ Best: "${bestMatch.title}" → ${slug}`);
  return slug;
}

export async function getTooniboySlug(
  title: string,
  scraperApiKey?: string
): Promise<string | null> {
  console.log(`\n[TOONIBOY] ═══ Searching for: "${title}" ═══`);

  const queries = generateQueryVariations(title);
  console.log(`[TOONIBOY] Will try ${queries.length} variations:`, queries);

  for (let i = 0; i < queries.length; i++) {
    const query = queries[i];
    console.log(`\n[TOONIBOY] ─── Attempt ${i + 1}/${queries.length}: "${query}" ───`);

    // Try scraper first (more reliable for Cloudflare)
    if (scraperApiKey) {
      const scrapedResult = await searchViaScraper(query, scraperApiKey);
      if (scrapedResult) {
        const slug = extractSlug(title, scrapedResult);
        if (slug) {
          console.log(`[TOONIBOY] ✅ FOUND via scraper: "${query}" → ${slug}`);
          return slug;
        }
      }
    }

    // Fallback to direct
    const directResult = await searchDirect(query);
    if (directResult) {
      const slug = extractSlug(title, directResult);
      if (slug) {
        console.log(`[TOONIBOY] ✅ FOUND via direct: "${query}" → ${slug}`);
        return slug;
      }
    }
  }

  console.log(`[TOONIBOY] ❌ No slug found after all ${queries.length} attempts`);
  return null;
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
      console.log(`[SCRAPE] HTTP ${res.status}`);
      return [];
    }

    const html = await res.text();
    console.log(`[SCRAPE] HTML: ${html.length} bytes`);

    const regex = /data-src="(https?:\/\/[^"]+)"/g;
    const links: StreamLink[] = [];
    const seen = new Set<string>();
    let match;

    while ((match = regex.exec(html)) !== null) {
      const link = match[1];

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
      } catch {
        serverName = 'Server';
      }

      links.push({ server: serverName, url: link });
    }

    console.log(`[SCRAPE] ${links.length} streams found`);
    return links;
  } catch (e: any) {
    console.log(`[SCRAPE] Error: ${e.message}`);
    return [];
  }
}
