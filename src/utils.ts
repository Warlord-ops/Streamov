export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 10000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export function getMatchScore(title1: string, title2: string): number {
  const t1 = title1.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const t2 = title2.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  if (t1 === t2) return 100;
  const words1 = new Set(t1.split(/\s+/).filter(w => w.length > 0));
  const words2 = new Set(t2.split(/\s+/).filter(w => w.length > 0));
  if (words1.size === 0 || words2.size === 0) return 0;
  let inter = 0;
  for (const w of words1) {
    if (words2.has(w)) inter++;
  }
  return (inter / Math.max(words1.size, words2.size)) * 100;
}
