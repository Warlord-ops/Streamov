import { StreamLink } from './types';

export function getTmdbEmbeds(
  tmdbId: string,
  type: 'tv' | 'movie',
  season: string,
  episode: string
): StreamLink[] {
  const path = type === 'tv' ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
  
  return [
    { server: 'Vidwave', url: `https://embed.vidwave.sbs/${path}`, source: 'embed' },
    { server: '1Embed', url: `https://1embed.lol/${path}`, source: 'embed' },
    { server: 'Embedmaster', url: `https://embedmaster.link/${path}`, source: 'embed' },
    { server: 'Embedwave', url: `https://embedwave.cc/embed/${path}`, source: 'embed' },
  ];
}

export function getAnimeEmbeds(anilistId: string, episode: string): StreamLink[] {
  const embeds: StreamLink[] = [];
  
  // Vidwave (Hindi)
  embeds.push({
    server: 'Vidwave Hindi',
    url: `https://embed.vidwave.sbs/anime/hindi/${anilistId}/${episode}`,
    source: 'embed',
  });

  // Anixo (3 Servers x Sub/Dub)
  for (let i = 1; i <= 3; i++) {
    embeds.push({
      server: `Anixo VS-${i} Sub`,
      url: `https://anixo.buzz/embed/ani/${anilistId}/${episode}?track=sub&server=${i}`,
      source: 'embed',
      type: 'sub'
    });
    embeds.push({
      server: `Anixo VS-${i} Dub`,
      url: `https://anixo.buzz/embed/ani/${anilistId}/${episode}?track=dub&server=${i}`,
      source: 'embed',
      type: 'dub'
    });
  }
  
  return embeds;
}
