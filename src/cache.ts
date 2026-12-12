import { redisGet, redisSet } from './redis';
import { StreamLink } from './types';

// 🚨 ক্যাশ ভার্সন: কোড আপডেট করলে ভার্সন বাড়াবেন (যেমন v3, v4) যাতে পুরনো ডেটা ইগনোর হয়
const CACHE_VERSION = 'v3';
const CACHE_TTL = 604800; // ৭ দিন

interface TmdbCacheData {
  title: string;
  slug: string | null;
  scrapedStreams: StreamLink[];
}

interface AniCacheData {
  scrapedStreams: StreamLink[];
}

// 🎯 TMDB / Tooniboy Cache
export async function getTmdbCache(tmdbId: string, season: string, episode: string): Promise<TmdbCacheData | null> {
  const key = `tmdb:${CACHE_VERSION}:${tmdbId}:${season}:${episode}`;
  const cached = await redisGet(key);
  return cached ? JSON.parse(cached) : null;
}

export async function setTmdbCache(tmdbId: string, season: string, episode: string, data: TmdbCacheData): Promise<void> {
  const key = `tmdb:${CACHE_VERSION}:${tmdbId}:${season}:${episode}`;
  await redisSet(key, JSON.stringify(data), CACHE_TTL);
}

// 🎯 AniList / Reanime Cache
export async function getAniCache(anilistId: string, episode: string): Promise<AniCacheData | null> {
  const key = `ani:${CACHE_VERSION}:${anilistId}:${episode}`;
  const cached = await redisGet(key);
  return cached ? JSON.parse(cached) : null;
}

export async function setAniCache(anilistId: string, episode: string, data: AniCacheData): Promise<void> {
  const key = `ani:${CACHE_VERSION}:${anilistId}:${episode}`;
  await redisSet(key, JSON.stringify(data), CACHE_TTL);
}
