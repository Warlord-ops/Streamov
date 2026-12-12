import { CONFIG } from './config';

async function fetchWithTimeout(url: string, timeoutMs = 15000, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function fetchWithScraper(targetUrl: string): Promise<string> {
  const enc = encodeURIComponent(targetUrl);
  
  const providers = [
    () => {
      const key = CONFIG.SCRAPERS.ant[Math.floor(Math.random() * CONFIG.SCRAPERS.ant.length)];
      return `https://api.scrapingant.com/v2/general?url=${enc}&x-api-key=${key}&browser=false&proxy_type=residential`;
    },
    () => {
      const key = CONFIG.SCRAPERS.zenrows[Math.floor(Math.random() * CONFIG.SCRAPERS.zenrows.length)];
      return `https://api.zenrows.com/v1/?apikey=${key}&url=${enc}&premium_proxy=true&js_render=false`;
    },
    () => {
      const key = CONFIG.SCRAPERS.webscraping[Math.floor(Math.random() * CONFIG.SCRAPERS.webscraping.length)];
      return `https://api.webscraping.ai/html?api_key=${key}&url=${enc}&proxy=residential&js=false`;
    },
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
    } catch (e) {}
  }
  throw new Error('All scrapers failed');
}

// 🚀 Flowda API Parser (Fetching raw links from data.outputs.links)
export async function fetchWithFlowda(targetUrl: string): Promise<string[]> {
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
          formats: ["links"] // শুধু লিংক ফরম্যাট, প্রম্পট বা স্কিমা ছাড়া
        })
      });

      if (res.ok) {
        const text = await res.text();
        
        try {
          const data = JSON.parse(text);
          
          // 🎯 Flowda-র সঠিক রেসপন্স স্ট্রাকচার: data.outputs.links
          if (data?.data?.outputs?.links && Array.isArray(data.data.outputs.links)) {
            return data.data.outputs.links;
          }
          // অন্যান্য ফরম্যাটের জন্য ফলব্যাক
          if (data?.outputs?.links && Array.isArray(data.outputs.links)) {
            return data.outputs.links;
          }
          if (data?.data && Array.isArray(data.data)) {
            return data.data;
          }
          if (Array.isArray(data)) {
            return data;
          }
        } catch (e) {
          // প্লেইন টেক্সট হলে
          return text.split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
        }
      }
    } catch (e) {}
  }
  console.log('[FLOWDA] All keys failed or limit reached');
  return [];
}
