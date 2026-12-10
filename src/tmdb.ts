import { TMDBResponse } from './types';

export async function getTMDBInfo(
  tmdbId: string,
  type: 'tv' | 'movie',
  apiKey: string
): Promise<TMDBResponse> {
  const url = `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${apiKey}`;

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`TMDB API Error: ${response.status}`);
  }

  return (await response.json()) as TMDBResponse;
}
