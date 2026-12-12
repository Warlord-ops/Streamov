import { TooniboySearchResponse, StreamLink } from './types';
import { fetchWithScraper, fetchWithFlowda } from './scraper';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://tooniboy.xyz/',
};

// 🎯 URL নরমালাইজার (Flowda এবং Scraper এর লিংক মেলানোর জন্য)
function normalizeUrl(url: string): string {
  // '?' এর পরের অংশ বাদ দেওয়া, শেষের '/' বাদ দেওয়া এবং ছোট হাতের অক্ষরে রূপান্তর
  return url.split('?')[0].replace(/\/$/, '').replace(/&amp;/g, '&').toLowerCase();
}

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
    // 🎯 ১. প্যারালালি স্ক্র্যাপার (HTML) এবং Flowda (Non-Embeds) কে হিট করা
    const [html, flowdaLinks] = await Promise.all([
      fetchWithScraper(url),
      fetchWithFlowda(url)
    ]);

    // 🎯 ২. Flowda থেকে পাওয়া লিংকগুলোকে Normalize করে একটি Set-এ রাখা (ফাস্ট চেকিং এর জন্য)
    const flowdaSet = new Set(flowdaLinks.map(normalizeUrl));

    // 🎯 ৩. HTML থেকে সব লিংক বের করা (iframe, script, data-src, href সবকিছু)
    const rawUrls = new Set<string>();
    
    // Attribute থেকে লিংক
    const attrRegex = /(?:src|data-src|data-lazy-src|data-lzy-src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      if (m[1].startsWith('http') || m[1].startsWith('//')) rawUrls.add(m[1]);
    }
    
    // Raw Text থেকে লিংক
    const rawRegex = /https?:\/\/[^\s"'<>\\]+/g;
    while ((m = rawRegex.exec(html)) !== null) {
      rawUrls.add(m[0].replace(/[,;)]+$/, '')); // শেষের অপ্রয়োজনীয় ক্যারেক্টার বাদ
    }

    const links: StreamLink[] = [];
    const seen = new Set<string>();

    // 🔥 সাবডোমেইন ফিল্টার লিস্ট (নামকরণের জন্য)
    const ignorePrefixes = ['www', 'embed', 'cdn', 'player', 'stream', 'api', 'go', 'video', 'play'];

    // 🎯 ৪. Set Theory + Light Filter লজিক
    for (let link of rawUrls) {
      if (link.startsWith('//')) link = `https:${link}`;
      
      // 🔥 Set Theory: Flowda যে লিংক দিয়েছে (নন-এম্বেড/ডাউনলোড), সেটা বাদ
      if (flowdaSet.has(normalizeUrl(link))) continue;

      // ডুপ্লিকেট চেক
      if (seen.has(link)) continue;

      // 🚨 Light Filter (শুধু অত্যন্ত জরুরি জিনিসগুলো)
      if (link.includes('tooniboy.xyz')) continue; // নিজেদের ডোমেইন
      if (link.match(/\.(jpg|jpeg|png|webp|gif|svg|js|css|ico)(\?|$)/i)) continue; // ছবি/ফাইল
      
      // 🔥 রুবি স্পেসিফিক ফিক্স: /e/ (embed) থাকতে হবে, /d/ (download) বাদ যাবে
      if ((link.includes('rubystm') || link.includes('streamruby')) && !link.includes('/e/')) continue;

      seen.add(link);

      // 🎯 ৫. ডাইনামিক সার্ভার নেম
      let serverName = 'Server';
      try {
        const domain = new URL(link).hostname.replace('www.', '');
        
        // চেনা সার্ভারের নাম ম্যাপিং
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
           // 🌟 নতুন সার্ভারের জন্য স্মার্ট নেমিং
           let parts = domain.split('.');
           let mainPart = parts[0];
           
           // যদি প্রথম অংশটা 'embed', 'cdn' ইত্যাদি হয়, তবে পরের অংশটা নেবে
           if (ignorePrefixes.includes(mainPart) && parts.length > 1) {
             mainPart = parts[1];
           }
           
           // হাইফেন থাকলে স্পেস করা এবং ফার্স্ট লেটার বড় করা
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
