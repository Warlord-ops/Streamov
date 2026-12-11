import { TooniboySearchResponse, StreamLink } from './types';
import { fetchWithScraper } from './scraper';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://tooniboy.xyz/',
};

// Fuzzy Match Score
function getMatchScore(title1: string, title2: string): number {
  const t1 = title1.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const t2 = title2.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  if (t1 === t2) return 100;
  const words1 = new Set(t1.split(/\s+/).filter(w => w.length > 0));
  const words2 = new Set(t2.split(/\s+/).filter(w => w.length > 0));
  if (words1.size === 0 || words2.size === 0) return 0;
  let inter = 0;
  for (const w of words1) { if (words2.has(w)) inter++; }
  return (inter / Math.max(words1.size, words2.size)) * 100;
}

async function trySearch(query: string): Promise<TooniboySearchResponse | null> {
  const url = `https://tooniboy.xyz/search/all?q=${encodeURIComponent(query)}`;
  try {
    // ১. প্রথমে ডাইরেক্ট ফাস্ট চেষ্টা
    const res = await fetch(url, { headers: BROWSER_HEADERS });
    if (res.ok) {
      const text = await res.text();
      if (!text.trim().startsWith('<')) {
        const json = JSON.parse(text);
        if (json.data?.length > 0) return json;
      }
    }
  } catch (e) {}

  try {
    // ২. ফেইল করলে স্ক্র্যাপার দিয়ে চেষ্টা
    const text = await fetchWithScraper(url);
    if (!text.trim().startsWith('<')) {
      const json = JSON.parse(text);
      if (json.data?.length > 0) return json;
    }
  } catch (e) {}
  return null;
}

export async function getTooniboySlug(title: string): Promise<string | null> {
  const words = title.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return null;

  const firstWord = words[0];
  // 병렬 (Parallel) সার্চ
  const [firstRes, fullRes] = await Promise.all([
    trySearch(firstWord),
    title !== firstWord ? trySearch(title) : Promise.resolve(null)
  ]);

  for (const result of [fullRes, firstRes]) {
    if (result) {
      let bestMatch = result.data[0];
      let bestScore = 0;
      for (const item of result.data) {
        const score = getMatchScore(title, item.title);
        if (score > bestScore) { bestScore = score; bestMatch = item; }
      }
      if (bestScore >= 25) {
        const m = bestMatch.url.match(/\/(?:series|movies)\/([^\/]+)/);
        if (m) return m[1];
      }
    }
  }
  return null;
}

export async function scrapeTooniboyLinks(url: string): Promise<StreamLink[]> {
  try {
    const html = await fetchWithScraper(url);
    const regex = /data-src="(https?:\/\/[^"]+)"/g;
    const links: StreamLink[] = [];
    const seen = new Set<string>();
    let m;

    while ((m = regex.exec(html)) !== null) {
      const link = m[1];
      if (seen.has(link)) continue;
      
      // 🚫 ফিল্টারিং (ছবি, অ্যাড, ডাউনলোড বাদ দেওয়া)
      if (link.match(/\.(jpg|jpeg|png|webp|gif|svg|js|css)(\?|$)/i)) continue;
      if (link.includes('/image/') || link.includes('image.tmdb.org')) continue;
      if (link.includes('doubleclick') || link.includes('adsystem')) continue;
      if (link.includes('/d/') || link.includes('/download/')) continue; // ডাউনলোড লিংক বাদ

      seen.add(link);

      let serverName = 'Server';
      try {
        const domain = new URL(link).hostname.replace('www.', '');
        
        // স্মার্ট ডাইনামিক নেমিং
        if (domain.includes('abyss')) serverName = 'Abyss';
        else if (domain.includes('vidmoly')) serverName = 'Vidmoly';
        else if (domain.includes('filesforever')) serverName = 'Filesforever';
        else if (domain.includes('cloudy')) serverName = 'Cloudy';
        else if (domain.includes('strmup')) serverName = 'Strmup';
        else if (domain.includes('turbonewvid')) serverName = 'Turbo';
        else if (domain.includes('ravok')) serverName = 'Ravok';
        else if (domain.includes('blakite')) serverName = 'Blakite';
        else if (domain.includes('rubystm') || domain.includes('streamruby')) {
           // রুবি ফিক্স: শুধু এম্বেড (/e/) নেবে
           if (!link.includes('/e/')) continue;
           serverName = 'Ruby';
        } 
        else {
           // অচেনা সার্ভারের ক্ষেত্রে ডোমেইনের প্রথম অংশকে Capitalize করা
           serverName = domain.split('.')[0];
           serverName = serverName.charAt(0).toUpperCase() + serverName.slice(1);
        }
      } catch {}

      links.push({ server: serverName, url: link, source: 'tooniboy' });
    }
    return links;
  } catch (e) {
    return [];
  }
}
