export interface Env {
  TMDB_API_KEY: string;
  SCRAPER_API_KEY: string;
  CACHE_KV: KVNamespace;
}

export interface TMDBResponse {
  id: number;
  name?: string;
  title?: string;
  original_name?: string;
  original_title?: string;
  number_of_seasons?: number;
}

export interface TooniboySearchResponse {
  count: number;
  data: Array<{
    title: string;
    type: string;
    url: string;
  }>;
}

export interface StreamLink {
  server: string;
  url: string;
}
