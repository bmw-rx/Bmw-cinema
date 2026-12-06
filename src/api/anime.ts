/**
 * BMW CINEMA Anime Streaming & Catalog Service
 * Uses internal server proxy so all external origins remain hidden.
 */

export interface AnimeItem {
  slug: string;
  title: string;
  alternative_titles: string[];
  poster: string;
  banner: string;
  format: string;
  status: string;
  year: number | string;
  season: string;
  episodes: number | string;
  available_episodes: number[];
  genres: string[];
  score: number | string;
  popularity: number | string;
  duration: number | string;
  studios: string[];
  country: string;
  synopsis: string;
}

export interface AnimeCatalogResponse {
  total: number;
  page: number;
  pages: number;
  items: AnimeItem[];
}

export interface AnimeEpisode {
  episode: number | string;
  token: string;
  label: string;
  title?: string;
  is_special: boolean;
}

export interface AnimeDetail {
  slug: string;
  title: string;
  poster: string;
  banner: string;
  type?: string;
  year?: string;
  rating?: number;
  status?: string;
  episode_count?: number;
  sinopsis?: string;
  genres?: string[];
  info?: Record<string, string>;
  episodes: AnimeEpisode[];
  total_episodes: number;
}

export interface AnimeServerOption {
  id: string;
  name: string;
  quality: string;
  label: string;
  recommended: boolean;
  can_download: boolean;
  episode: number | string | null;
}

export interface AnimePlayback {
  ok: boolean;
  mode: 'video' | 'hls' | 'iframe' | 'unavailable';
  serverId: string;
  serverLabel: string;
  quality: string;
  mediaUrl?: string;
  iframeUrl?: string;
  message?: string;
}

export interface AnimeWatchResponse {
  slug: string;
  episode: string;
  servers: AnimeServerOption[];
  playback: AnimePlayback;
}

export interface AnimeDownloadResponse {
  ready: boolean;
  filename: string;
  downloadUrl?: string;
  message?: string;
}

async function fetchAnimeApi<T>(pathWithQuery: string): Promise<T> {
  const res = await fetch(`/api/anime/${pathWithQuery}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Unable to load anime content right now.');
  }
  const text = await res.text();
  if (!text || text.trim().startsWith('<')) {
    throw new Error('Invalid anime service response.');
  }
  return JSON.parse(text) as T;
}

export async function fetchAnimeCatalog(params: {
  q?: string;
  page?: number;
  genre?: string;
  status?: string;
  format?: string;
  sort?: string;
} = {}): Promise<AnimeCatalogResponse> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  if (params.genre) sp.set('genre', params.genre);
  if (params.status) sp.set('status', params.status);
  if (params.format) sp.set('format', params.format);
  if (params.sort) sp.set('sort', params.sort);
  return fetchAnimeApi<AnimeCatalogResponse>(`catalog?${sp.toString()}`);
}

export async function fetchAnimeDetail(slug: string): Promise<AnimeDetail> {
  return fetchAnimeApi<AnimeDetail>(`detail?slug=${encodeURIComponent(slug)}`);
}

export async function fetchAnimeWatch(
  slug: string,
  ep: string,
  sid?: string
): Promise<AnimeWatchResponse> {
  const sp = new URLSearchParams({ slug, ep });
  if (sid) sp.set('sid', sid);
  return fetchAnimeApi<AnimeWatchResponse>(`watch?${sp.toString()}`);
}

export async function fetchAnimeDownload(
  slug: string,
  ep: string,
  sid: string,
  title?: string
): Promise<AnimeDownloadResponse> {
  const sp = new URLSearchParams({ slug, ep, sid });
  if (title) sp.set('title', title);
  return fetchAnimeApi<AnimeDownloadResponse>(`download?${sp.toString()}`);
}
