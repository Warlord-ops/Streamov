import { CONFIG } from './config';

// 🎯 আপডেট: options প্যারামিটার যুক্ত করা হয়েছে যাতে POST রিকোয়েস্ট পাঠানো যায়
async function fetchWithTimeout(url: string, timeoutMs = 15000, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

// 🕷️ ৪টি AI Scraper থেকে HTML আনা
export async function fetchWithScraper(targetUrl: string): Promise<string> {
  const enc = encodeURIComponent(targetUrl);
  
  const providers = [
    // ScrapingAnt
    () => {
      const key = CONFIG.SCRAPERS.ant[Math.floor(Math.random() * CONFIG.SCRAPERS.ant.length)];
      return `https://api.scrapingant.com/v2/general?url=${enc}&x-api-key=${key}&browser=false&proxy_type=residential`;
    },
    // ZenRows
    () => {
      const key = CONFIG.SCRAPERS.zenrows[Math.floor(Math.random() * CONFIG.SCRAPERS.zenrows.length)];
      return `https://api.zenrows.com/v1/?apikey=${key}&url=${enc}&premium_proxy=true&js_render=false`;
    },
    // WebScraping.AI
    () => {
      const key = CONFIG.SCRAPERS.webscraping[Math.floor(Math.random() * CONFIG.SCRAPERS.webscraping.length)];
      return `https://api.webscraping.ai/html?api_key=${key}&url=${enc}&proxy=residential&js=false`;
    },
    // scrape.do
    () => {
      const key = CONFIG.SCRAPERS.scrapedo[Math.floor(Math.random() * CONFIG.SCRAPERS.scrapedo.length)];
      return `https://api.scrape.do/?token=${key}&url=${enc}`;
    }
  ];

  const shuffledProviders = providers.sort(() => Math.random() - 0.5);

  for (const getUrl of shuffledProviders) {
    try {
      const url = getUrl();
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        const text = await res.text();
        if (text && !text.includes('API token is wrong') && !text.includes('Invalid API key')) {
          return text;
        }
      }
    } catch (e) {
      // এরর হলে পরের প্রোভাইডারে চলে যাবে
    }
  }

  throw new Error('All scrapers failed');
}

// 🚀 Flowda API থেকে শুধু নন-এম্বেড লিংক বের করা (র্যান্ডম Key রোটেশন)
export async function fetchWithFlowda(targetUrl: string): Promise<string[]> {
  // কী-গুলো র‍্যান্ডমলি শাফল করে নিচ্ছি
  const keys = [...CONFIG.FLOWDA_KEYS].sort(() => Math.random() - 0.5);

  for (const key of keys) {
    try {
      const res = await fetchWithTimeout('https://openapi.flowda.ai/v1/extract', 10000, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          url: targetUrl,
          formats: ["links"]
        })
      });

      if (res.ok) {
        const data = await res.json();
        // API রেসপন্স ফরম্যাট হ্যান্ডেল করা
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.links)) return data.links;
        if (data && Array.isArray(data.data)) return data.data;
      }
    } catch (e) {
      // এরর বা লিমিট শেষ হলে পরের Key তে চলে যাবে
    }
  }
  
  console.log('[FLOWDA] All keys failed or limit reached');
  return []; // সব ফেইল করলে খালি অ্যারে
}
