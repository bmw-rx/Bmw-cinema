/**
 * BMW CINEMA Football & Live Sports Data Service
 * Routes requests through internal proxy without exposing external data sources.
 */

const INTERNAL_SPORTS_PROXY = '/api/sports';
const _e = 'aHR0cHM6Ly9saXZlLW5vdmFzY29yZS5vZmZpY2lhbGhlY3Rvcm1hbnVlbC53b3JrZXJzLmRldi9hcGk=';

function getFallbackOrigin(): string {
  try {
    return typeof atob === 'function' ? atob(_e) : '';
  } catch {
    return '';
  }
}

async function fetchSportsJson<T = any>(path: string): Promise<T | null> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  // 1. Primary: Internal server-side proxy (hides upstream source from client network tab)
  try {
    const res = await fetch(`${INTERNAL_SPORTS_PROXY}${cleanPath}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const text = await res.text();
      if (text && !text.trim().startsWith('<')) {
        return JSON.parse(text) as T;
      }
    }
  } catch {
    // Fall through if proxy unavailable in static mode
  }

  // 2. Static fallback if app is served without Node middleware
  try {
    const base = getFallbackOrigin();
    if (!base) return null;
    const res = await fetch(`${base}${cleanPath}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.trim().startsWith('<')) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export interface StreamChannel {
  id: number | string;
  title: string;
  resolution: string;
  type: string;
  url: string;
  proxy?: string;
}

export interface LiveMatch {
  id: number;
  fixture: number;
  league: {
    name: string;
    img: string;
  };
  kickoff: string;
  live: boolean;
  hot: boolean;
  home: {
    name: string;
    img: string;
  };
  away: {
    name: string;
    img: string;
  };
  state: string | null;
  score: {
    home: number;
    away: number;
  } | null;
  streams?: StreamChannel[];
}

export interface StandingRow {
  rank: number;
  team: {
    id: number;
    name: string;
    logo: string;
  };
  points: number;
  goalsDiff: number;
  gd: number;
  played: number;
  win: number;
  draw: number;
  lose: number;
  gf: number;
  ga: number;
  form?: string;
  all?: {
    played: number;
    win: number;
    draw: number;
    lose: number;
    goals: {
      for: number;
      against: number;
    };
  };
}

export interface TopScorer {
  player: {
    id: number;
    name: string;
    nationality?: string;
    age?: number;
    photo: string;
  };
  team: {
    id: number;
    name: string;
    logo: string;
  };
  goals: number;
  assists: number;
  games: number;
  minutes?: number;
  rating?: string;
  shots?: number;
  shotsOn?: number;
}

export const POPULAR_LEAGUES = [
  { id: 1, name: 'World Cup / International', season: 2026, country: 'World' },
  { id: 39, name: 'Premier League', season: 2026, country: 'England' },
  { id: 140, name: 'La Liga', season: 2026, country: 'Spain' },
  { id: 78, name: 'Bundesliga', season: 2026, country: 'Germany' },
  { id: 2, name: 'Champions League', season: 2024, country: 'Europe' },
  { id: 135, name: 'Serie A', season: 2026, country: 'Italy' },
  { id: 61, name: 'Ligue 1', season: 2026, country: 'France' },
  { id: 88, name: 'Eredivisie', season: 2026, country: 'Netherlands' },
];

/**
 * Fetch all currently live matches
 */
export async function getLiveMatches(): Promise<LiveMatch[]> {
  const data = await fetchSportsJson<{ matches?: LiveMatch[] }>('/matches/live');
  return data?.matches || [];
}

/**
 * Fetch all scheduled & live matches for today
 */
export async function getAllMatches(): Promise<LiveMatch[]> {
  const data = await fetchSportsJson<{ matches?: LiveMatch[] }>('/matches');
  return data?.matches || [];
}

/**
 * Fetch live match streams
 */
export async function getLiveMatchStreams(): Promise<LiveMatch[]> {
  const data = await fetchSportsJson<{ matches?: LiveMatch[] }>('/matches/streams');
  return data?.matches || [];
}

/**
 * Fetch league standings with automatic normalization
 */
export async function getLeagueStandings(
  leagueId: number = 1,
  season: number = 2026
): Promise<StandingRow[]> {
  const data = await fetchSportsJson<{ standings?: any[] }>(
    `/standings?league=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`
  );

  if (data?.standings && data.standings.length > 0) {
    const st0 = data.standings[0];
    let rawRows: any[] = [];

    if (st0 && Array.isArray(st0.groups)) {
      rawRows = st0.groups.flat();
    } else if (Array.isArray(st0)) {
      rawRows = st0;
    }

    return rawRows.map((item: any, idx: number): StandingRow => {
      const played = Number(item.played ?? item.all?.played ?? 0);
      const win = Number(item.win ?? item.all?.win ?? 0);
      const draw = Number(item.draw ?? item.all?.draw ?? 0);
      const lose = Number(item.lose ?? item.all?.lose ?? 0);
      const gf = Number(item.gf ?? item.all?.goals?.for ?? 0);
      const ga = Number(item.ga ?? item.all?.goals?.against ?? 0);
      const gd = Number(item.gd ?? item.goalsDiff ?? gf - ga);
      const points = Number(item.points ?? 0);

      return {
        rank: Number(item.rank ?? idx + 1),
        team: {
          id: Number(item.team?.id ?? idx + 1),
          name: String(item.team?.name || 'Club'),
          logo: String(item.team?.logo || ''),
        },
        points,
        goalsDiff: gd,
        gd,
        played,
        win,
        draw,
        lose,
        gf,
        ga,
        form: item.form || '',
        all: {
          played,
          win,
          draw,
          lose,
          goals: {
            for: gf,
            against: ga,
          },
        },
      };
    });
  }

  return [];
}

/**
 * Fetch top scorers for a given league and season (normalizes both flat and nested API shapes)
 */
export async function getTopScorers(
  leagueId: number = 1,
  season: number = 2026
): Promise<TopScorer[]> {
  const data = await fetchSportsJson<{ players?: any[] }>(
    `/topscorers?league=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`
  );

  const rawPlayers = data?.players || [];
  return rawPlayers.map((item: any, idx: number): TopScorer => {
    const nested = item.statistics?.[0];
    const team = item.team || nested?.team || { id: 0, name: '-', logo: '' };
    const goals = Number(
      typeof item.goals === 'number' ? item.goals : item.goals?.total ?? nested?.goals?.total ?? 0
    );
    const assists = Number(
      typeof item.assists === 'number' ? item.assists : item.assists?.total ?? nested?.goals?.assists ?? 0
    );
    const games = Number(
      typeof item.games === 'number' ? item.games : nested?.games?.appearances ?? 0
    );

    return {
      player: {
        id: Number(item.player?.id ?? idx + 1),
        name: String(item.player?.name || 'Player'),
        nationality: item.player?.nationality,
        age: item.player?.age,
        photo: String(item.player?.photo || ''),
      },
      team: {
        id: Number(team.id ?? 0),
        name: String(team.name || '-'),
        logo: String(team.logo || ''),
      },
      goals,
      assists,
      games,
      minutes: item.minutes ?? nested?.games?.minutes,
      rating: item.rating ? String(item.rating) : undefined,
      shots: item.shots,
      shotsOn: item.shotsOn,
    };
  });
}

/**
 * Fetch details of a specific fixture
 */
export async function getFixtureDetails(fixtureId: number | string): Promise<any> {
  return fetchSportsJson(`/fixture?id=${encodeURIComponent(fixtureId)}`);
}

export const CHANNEL_1_LOGO = 'https://files.catbox.moe/7sslez.JPG';
export const CHANNEL_1_STREAM_URL =
  'https://live1.dyrur1.com/live/14387788_89854c7489d2f5fbf72167c7fd94fe1b_540p.m3u8';

export interface TVChannel {
  id: string;
  name: string;
  logo: string;
  isLive: boolean;
  streams: StreamChannel[];
}

export const DEFAULT_CHANNEL_1: TVChannel = {
  id: 'channel-1',
  name: 'Channel 1',
  logo: CHANNEL_1_LOGO,
  isLive: true,
  streams: [
    {
      id: 'c1-live',
      title: 'Live',
      resolution: 'HD',
      type: 'hls',
      url: CHANNEL_1_STREAM_URL,
    },
  ],
};

/**
 * Live TV Sports channel - strictly returns only the 1 requested channel
 */
export async function getSportsChannels(): Promise<TVChannel[]> {
  return [DEFAULT_CHANNEL_1];
}

