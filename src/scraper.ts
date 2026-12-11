import { CONFIG } from './config';

async function fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function fetchWithScraper(targetUrl: string): Promise<string> {
  const enc = encodeURIComponent(targetUrl);
  
  // ৪টি স্ক্র্যাপারের জন্য আলাদা ফাংশন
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

  // অ্যারে শাফল (Shuffle) করা হচ্ছে যাতে র‍্যান্ডমভাবে ট্রাই করে
  const shuffledProviders = providers.sort(() => Math.random() - 0.5);

  for (const getUrl of shuffledProviders) {
    try {
      const url = getUrl();
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        const text = await res.text();
        // চেক করা হচ্ছে রেসপন্সে কোনো ইনভ্যালিড কি বা ব্লকড এরর আছে কি না
        if (text && !text.includes('API token is wrong') && !text.includes('Invalid API key')) {
          return text;
        }
      }
    } catch (e) {
      // এরর হলে চুপচাপ পরের প্রোভাইডারে চলে যাবে
    }
  }

  throw new Error('All scrapers failed');
}
