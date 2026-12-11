export interface Env {
  // এখানে এখন কোনো Key নেই, সব config.ts তে হার্ডকোড করা আছে
}

// TMDB API রেসপন্স
export interface TMDBResponse {
  id: number;
  name?: string;
  title?: string;
}

// Tooniboy সার্চ রেসপন্স
export interface TooniboySearchResponse {
  count: number;
  data: Array<{
    title: string;
    type: string;
    url: string;
  }>;
}

// প্লেয়ারে দেখানোর জন্য স্ট্যান্ডার্ড Stream লিংক
export interface StreamLink {
  server: string;
  url: string;
  source: 'tooniboy' | 'reanime' | 'embed';
  type?: 'sub' | 'dub'; // AniList route এর জন্য প্রয়োজন
}

// Reanime API রেসপন্স
export interface ReanimeServer {
  $id: string;
  serverName: string;
  dataLink: string;
  dataType: 'sub' | 'dub';
  softsub: boolean;
  hardsub: boolean;
}

export interface ReanimeResponse {
  success: boolean;
  servers: ReanimeServer[];
}
