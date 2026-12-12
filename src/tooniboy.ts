import { TooniboySearchResponse, StreamLink } from './types';
import { fetchWithScraper, fetchWithFlowda } from './scraper';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://tooniboy.xyz/',
};

function normalizeUrl(url: string): string {
  return url.split('?')[0].replace(/\/$/, '').replace(/&amp;/g, '&').toLowerCase();
}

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
    const [html, flowdaLinks] = await Promise.all([
      fetchWithScraper(url),
      fetchWithFlowda(url)
    ]);

    const flowdaSet = new Set(flowdaLinks.map(normalizeUrl));
    const rawUrls = new Set<string>();
    
    const attrRegex = /(?:src|data-src|data-lazy-src|data-lzy-src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      if (m[1].startsWith('http') || m[1].startsWith('//')) rawUrls.add(m[1]);
    }
    const rawRegex = /https?:\/\/[^\s"'<>\\]+/g;
    while ((m = rawRegex.exec(html)) !== null) {
      rawUrls.add(m[0].replace(/[,;)]+$/, ''));
    }

    const links: StreamLink[] = [];
    const seen = new Set<string>();

    const ignorePrefixes = ['www', 'embed', 'cdn', 'player', 'stream', 'api', 'go', 'video', 'play'];
    
    // 🚫 জাঙ্ক, অ্যাড এবং সোশ্যাল মিডিয়া ডোমেইন ব্ল্যাকলিস্ট
    const junkDomains = [
      'facebook.com', 'twitter.com', 'youtube.com', 'googletagmanager.com', 
      'google-analytics.com', 'w3.org', 'ogp.me', 'one.one.one.one', 'araplhn.org',
      'cloudflareinsights.com', 'slothcaama.com', 'bondeddarkenedswerve.com', 'openx.xyz'
    ];

    for (let link of rawUrls) {
      if (link.startsWith('//')) link = `https:${link}`;
      
      // 🔥 Set Theory: Flowda এর লিংক বাদ দেওয়া
      if (flowdaSet.has(normalizeUrl(link))) continue;
      if (seen.has(link)) continue;

      // 🚨 ১. বেসিক ফিল্টার
      if (link === 'https://' || link.length < 15) continue;
      if (link.includes('tooniboy.xyz')) continue; 
      
      // 🚨 ২. স্ট্যাটিক ফাইল এবং জাঙ্ক ডোমেইন ফিল্টার
      if (link.match(/\.(jpg|jpeg|png|webp|gif|svg|js|css|ico|xml|json)(\/|\?|$)/i)) continue;
      if (junkDomains.some(d => link.includes(d))) continue;
      
      // 🚨 ৩. ডাউনলোড পাথ ফিল্টার
      if (link.includes('/file/') || link.includes('/dl/') || link.includes('/download/') || link.includes('download.')) continue;
      
      // 🚨 ৪. রুবি স্পেসিফিক ফিক্স: শুধু /e/ থাকতে হবে
      if ((link.includes('rubystm') || link.includes('streamruby')) && !link.includes('/e/')) continue;

      seen.add(link);

      let serverName = 'Server';
      try {
        const domain = new URL(link).hostname.replace('www.', '');
        
        if (domain.includes('abyss')) serverName = 'Abyss';
        else if (domain.includes('vidmoly')) serverName = 'Vidmoly';
        else if (domain.includes('filesforever')) serverName = 'Filesforever';
        else if (domain.includes('cloudy')) serverName = 'Cloudy';
        else if (domain.includes('strmup')) serverName = 'Strmup';
        else if (domain.includes('turbonewvid')) serverName = 'Turbo';
        else if (domain.includes('ravok')) serverName = 'Ravok';
        else if (domain.includes('blakite')) serverName = 'Blakite';
        else if (domain.includes('rubystm') || domain.includes('streamruby')) serverName = 'Ruby';
        else if (domain.includes('hdplay')) serverName = 'HDPlay';
        else {
           let parts = domain.split('.');
           let mainPart = parts[0];
           if (ignorePrefixes.includes(mainPart) && parts.length > 1) {
             mainPart = parts[1];
           }
           serverName = mainPart.replace(/-/g, ' ');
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
