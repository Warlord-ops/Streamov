import { ReanimeResponse, StreamLink } from './types';
import { fetchWithScraper } from './scraper';

export async function getReanimeStreams(anilistId: string, episode: string): Promise<StreamLink[]> {
  const url = `https://reanime.cz/api/flix/${anilistId}/${episode}`;
  let text = '';

  try {
    // ১. প্রথমে ডাইরেক্ট চেষ্টা (ফাস্ট)
    const res = await fetch(url);
    if (res.ok) text = await res.text();
  } catch (e) {}

  if (!text || text.trim().startsWith('<')) {
    try {
      // ২. ফেইল করলে স্ক্র্যাপার দিয়ে চেষ্টা
      text = await fetchWithScraper(url);
    } catch (e) {
      return [];
    }
  }

  try {
    const json = JSON.parse(text) as ReanimeResponse;
    if (!json.success || !json.servers) return [];

    const streams: StreamLink[] = [];

    for (const s of json.servers) {
      // v প্যারামিটার চেক করা
      const urlObj = new URL(s.dataLink);
      const v = urlObj.searchParams.get('v');

      // v=1 (HD-1) এবং v=2 (HD-2) ছাড়া বাকি সব (যেমন v=3 hardsub) বাদ
      if (v !== '1' && v !== '2') continue;

      // a=0 (Sub) অথবা a=1 (Dub) অ্যাপেন্ড করা
      const a = s.dataType === 'dub' ? '1' : '0';
      const finalUrl = `${s.dataLink}&a=${a}`;
      
      const serverName = `HD-${v}`;

      streams.push({
        server: serverName,
        url: finalUrl,
        source: 'reanime',
        type: s.dataType
      });
    }

    return streams;
  } catch (e) {
    return [];
  }
}
