import { TooniboySearchResponse, StreamLink } from './types';
import { getMatchScore, fetchWithTimeout } from './utils';

export async function getTooniboySlug(title: string): Promise<string | null> {
  try {
    const searchUrl = `https://tooniboy.xyz/search/all?q=${encodeURIComponent(title)}`;
    const res = await fetchWithTimeout(searchUrl, {}, 8000);
    if (!res.ok) return null;

    const json = (await res.json()) as TooniboySearchResponse;
    if (!json.data || json.data.length === 0) return null;

    let bestMatch = json.data[0];
    let bestScore = 0;

    for (const item of json.data) {
      const score = getMatchScore(title, item.title);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = item;
      }
    }

    if (bestScore < 30) return null;

    const slugMatch = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
    return slugMatch ? slugMatch[1] : null;
  } catch {
    return null;
  }
}

export async function scrapeTooniboyLinks(
  url: string,
  scraperApiKey: string
): Promise<StreamLink[]> {
  try {
    const scraperUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(
      url
    )}&x-api-key=${scraperApiKey}&browser=false&proxy_type=residential`;

    const res = await fetchWithTimeout(scraperUrl, {}, 15000);
    if (!res.ok) return [];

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

    return links;
  } catch {
    return [];
  }
}
