import { Buffer } from 'node:buffer';
import { Readable } from 'node:stream';

const BASE_URL = (process.env.ANIME_UPSTREAM_BASE || 'https://anibatch.moe').replace(/\/+$/, '');
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
const TIMEOUT = 20000;
const MAX_BODY = 15 * 1024 * 1024;

const FILE_CT_RE = /video|audio|octet-stream|zip|rar|matroska|binary|force-download/i;
const M3U8_RE = /mpegurl|m3u8/i;
const TYPE_RE = /(TV Series|Movie|ONA|OVA|Special)/;
const STATUS_RE = /(Tamat|Ongoing|Upcoming)/;
const SPECIAL_RE = /ova|ona|oad|special|movie|extra|bonus|recap/;
const SPECIAL_TOKEN_RE = /^(ova|ona|oad|special|sp|movie|extra|bonus|recap)[-_. ]*(\d+(?:\.\d+)?)?$/i;

const BASE_HEADERS: Record<string, string> = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9,id;q=0.8',
  'sec-ch-ua': '"Chromium";v="147", "Not.A/Brand";v="8"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'user-agent': USER_AGENT,
};

const pick = (...vals: any[]) => {
  for (const v of vals) if (v !== undefined && v !== null && v !== '') return v;
  return '';
};

function decodeHtml(str: any): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  };
  return String(str ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (full, ent) => {
    if (ent[0] === '#') {
      const hex = ent[1] === 'x' || ent[1] === 'X';
      try {
        return String.fromCodePoint(parseInt(ent.slice(hex ? 2 : 1), hex ? 16 : 10));
      } catch {
        return '';
      }
    }
    const v = named[ent.toLowerCase()];
    return v !== undefined ? v : full;
  });
}

const cleanLabel = (s: any) =>
  decodeHtml(String(s ?? '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

const escapeRe = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const uniq = <T,>(arr: T[]): T[] => [...new Set(arr)];

function sanitizeFilename(name: string): string {
  return String(name ?? '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 160)
    .trim();
}

const IMG_KEY = Buffer.from(process.env.ANIME_IMG_SECRET || 'bmw-cinema-internal-media-key-2026', 'utf8');

function xorBytes(input: Buffer): Buffer {
  const out = Buffer.alloc(input.length);
  for (let i = 0; i < input.length; i++) {
    out[i] = input[i] ^ IMG_KEY[i % IMG_KEY.length];
  }
  return out;
}

export function encodeImgToken(rawUrl: string): string {
  if (!rawUrl) return '';
  return `/api/anime/img?t=${xorBytes(Buffer.from(rawUrl, 'utf8')).toString('base64url')}`;
}

export function decodeImgToken(token: string): string {
  try {
    const decoded = xorBytes(Buffer.from(token, 'base64url')).toString('utf8');
    if (/^https?:\/\//i.test(decoded)) return decoded;
  } catch {
    // invalid token
  }
  return '';
}

// Per-host cookie jar
const jars = new Map<string, Map<string, string>>();

function cookieFor(url: string): string {
  try {
    const j = jars.get(new URL(url).hostname);
    return j ? [...j].map(([k, v]) => `${k}=${v}`).join('; ') : '';
  } catch {
    return '';
  }
}

function storeCookies(url: string, headers: Headers) {
  try {
    const getSetCookie = (headers as any).getSetCookie;
    const list: string[] =
      typeof getSetCookie === 'function'
        ? getSetCookie.call(headers)
        : [headers.get('set-cookie')].filter((x): x is string => Boolean(x));
    if (!list.length) return;
    const host = new URL(url).hostname;
    const j = jars.get(host) || new Map<string, string>();
    for (const c of list) {
      const kv = c.split(';')[0];
      const i = kv.indexOf('=');
      if (i > 0) j.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
    }
    jars.set(host, j);
  } catch {
    // ignore invalid url
  }
}

async function readText(res: Response): Promise<{ text: string; truncated: boolean }> {
  if (!res.body) return { text: await res.text(), truncated: false };
  const reader = res.body.getReader();
  const dec = new TextDecoder('utf-8');
  let text = '';
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    text += dec.decode(value, { stream: true });
    if (size > MAX_BODY) {
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
  }
  return { text: text + dec.decode(), truncated };
}

interface RequestResult {
  status: number;
  data: string;
  headers: Headers;
  finalUrl: string;
  isFile: boolean;
}

async function upstreamRequest(
  urlOrPath: string,
  o: { method?: string; referer?: string; headers?: Record<string, string>; maxRedirects?: number } = {}
): Promise<RequestResult> {
  let method = o.method || 'GET';
  let current = /^https?:\/\//i.test(urlOrPath) ? urlOrPath : BASE_URL + urlOrPath;
  const maxRedirects = o.maxRedirects ?? 5;

  for (let i = 0; i <= maxRedirects; i++) {
    const headers: Record<string, string> = {
      ...BASE_HEADERS,
      referer: o.referer || BASE_URL + '/',
      ...(o.headers || {}),
    };
    const ck = cookieFor(current);
    if (ck) headers.cookie = ck;

    const res = await fetch(current, {
      method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
    });

    storeCookies(current, res.headers);

    const ct = res.headers.get('content-type') || '';
    const cd = res.headers.get('content-disposition');
    const location = res.headers.get('location');
    const isRedir = [301, 302, 303, 307, 308].includes(res.status);

    if (isRedir && location) {
      current = new URL(location, current).href;
      method = 'GET';
      await res.body?.cancel().catch(() => {});
      continue;
    }

    if (!isRedir && (cd !== null || FILE_CT_RE.test(ct))) {
      await res.body?.cancel().catch(() => {});
      return { status: res.status, data: '', headers: res.headers, finalUrl: current, isFile: true };
    }

    const { text } = await readText(res);
    return { status: res.status, data: text, headers: res.headers, finalUrl: current, isFile: false };
  }
  throw new Error('Upstream redirect limit exceeded');
}

let sessionPromise: Promise<any> | null = null;
function ensureSession() {
  if (!sessionPromise) {
    sessionPromise = upstreamRequest('/api/site-scripts').catch(() => {
      sessionPromise = null;
    });
  }
  return sessionPromise;
}

async function getPage(pathStr: string, referer?: string): Promise<RequestResult> {
  await ensureSession();
  const r = await upstreamRequest(pathStr, { referer });
  if (r.status !== 200) throw new Error(`Status ${r.status}`);
  return r;
}

/* ----------------------------- RSC & HTML Parsers ----------------------------- */

function extractRscText(html: string): string {
  const re = /rsc\.push\(("(?:[^"\\]|\\.)*")\)/g;
  let m: RegExpExecArray | null;
  let text = '';
  while ((m = re.exec(html)) !== null) {
    try {
      text += JSON.parse(m[1]);
    } catch {
      // skip
    }
  }
  return text;
}

function scanBalanced(text: string, start: number, open: string, close: string): number {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractArray(text: string, key: string): any[] {
  const k = text.indexOf(key);
  if (k < 0) return [];
  const start = text.indexOf('[', k);
  if (start < 0) return [];
  const end = scanBalanced(text, start, '[', ']');
  if (end < 0) return [];
  try {
    const arr = JSON.parse(text.substring(start, end + 1));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function extractObjectsContaining(text: string, name: string): any[] {
  const key = `"${name}"`;
  const out: any[] = [];
  const seen = new Set<string>();
  let from = 0;
  for (;;) {
    const idx = text.indexOf(key, from);
    if (idx < 0) break;
    from = idx + key.length;
    let start = text.lastIndexOf('{', idx);
    for (let tries = 0; start >= 0 && tries < 12; tries++, start = text.lastIndexOf('{', start - 1)) {
      const end = scanBalanced(text, start, '{', '}');
      if (end < idx) continue;
      try {
        const o = JSON.parse(text.slice(start, end + 1));
        if (o && typeof o === 'object' && name in o) {
          const sig = JSON.stringify(o);
          if (!seen.has(sig)) {
            seen.add(sig);
            out.push(o);
          }
          break;
        }
      } catch {
        // try outer brace
      }
    }
  }
  return out;
}

function extractStreams(html: string): any[] {
  const text = extractRscText(html);
  const arr = extractArray(text, '"streams":[');
  return arr.length ? arr : extractObjectsContaining(text, 'playUrl');
}

const getAttr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attrs || '');
  return m ? decodeHtml(m[1]).trim() : '';
};

const epToken = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const isNumericToken = (t: string) => /^\d+(?:\.\d+)?$/.test(t);

function sanitizeEpLabel(label: string, token: string): string {
  const cleaned = cleanLabel(label);
  if (!cleaned || /muat ulang|reload|refresh/i.test(cleaned)) {
    return isNumericToken(token) ? `E${token}` : token.toUpperCase();
  }
  return cleaned;
}

export interface AnimeEpisodeItem {
  episode: number | string;
  token: string;
  label: string;
  title?: string;
  is_special: boolean;
}

function parseEpisodeList(html: string, slug: string): AnimeEpisodeItem[] {
  const sl = escapeRe(slug);
  const list = new Map<string, { token: string; label: string; title: string }>();

  const add = (token: string, label: string, title: string) => {
    if (!token) return;
    const key = token.toLowerCase();
    const ex = list.get(key) || { token, label: '', title: '' };
    if (label && !ex.label) ex.label = label;
    if (title && !ex.title) ex.title = title;
    list.set(key, ex);
  };

  const hrefRe = new RegExp(`href="[^"]*?/play/${sl}/ep-([^"?#/]+)`, 'i');
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am: RegExpExecArray | null;
  while ((am = aRe.exec(html)) !== null) {
    const h = hrefRe.exec(am[1]);
    if (!h) continue;
    const inner = cleanLabel(am[2]);
    const attrTitle = getAttr(am[1], 'title') || getAttr(am[1], 'aria-label');
    const short = inner && inner.length <= 30;
    add(
      epToken(decodeHtml(h[1])),
      short ? inner : '',
      attrTitle || (short ? '' : inner.slice(0, 120))
    );
  }

  const flat = html.replace(/\\\//g, '/');
  const looseRe = new RegExp(`/play/${sl}/ep-([^"'\\\\?#/\\s<>&]+)`, 'gi');
  let lm: RegExpExecArray | null;
  while ((lm = looseRe.exec(flat)) !== null) add(epToken(lm[1]), '', '');

  const rscEps = extractArray(extractRscText(html), '"episodes":[');
  for (const o of rscEps) {
    if (!o || typeof o !== 'object') continue;
    const tok = String(pick(o.slug, o.token, o.number, o.episode, o.ep)).toLowerCase();
    const ex = list.get(tok);
    if (!ex) continue;
    if (!ex.title) ex.title = String(pick(o.title, o.name, o.judul));
    if (!ex.label) ex.label = String(pick(o.label, o.displayName));
  }

  const episodes: AnimeEpisodeItem[] = [...list.values()].map(({ token, label, title }) => {
    const n = isNumericToken(token) ? Number(token) : null;
    const lbl = sanitizeEpLabel(label, token);
    const cleanTitle =
      title && !/muat ulang|reload/i.test(title)
        ? title
        : n !== null
          ? `Episode ${n}`
          : lbl;
    return {
      episode: n !== null ? n : token,
      token,
      label: lbl,
      title: cleanTitle,
      is_special: n === null || !/^E?\d+$/i.test(lbl),
    };
  });

  if (episodes.every((e) => typeof e.episode === 'number')) {
    episodes.sort((a, b) => Number(a.episode) - Number(b.episode));
  }
  return episodes;
}

function normStatus(status: string): string {
  const s = String(status || '').trim();
  if (/tamat|finished|completed/i.test(s)) return 'Completed';
  if (/ongoing|airing|sedang/i.test(s)) return 'Ongoing';
  if (/upcoming|soon/i.test(s)) return 'Upcoming';
  return s;
}

function translateInfoKey(k: string): string {
  const map: Record<string, string> = {
    Tipe: 'Format',
    Status: 'Status',
    Episode: 'Episodes',
    'Tahun rilis': 'Release Year',
    Rating: 'Score',
    Studio: 'Studio',
    Durasi: 'Duration',
    Musim: 'Season',
    Negara: 'Country',
  };
  return map[k] || k;
}

/* ----------------------------- Public Clean API ----------------------------- */

export interface AnimeCatalogItem {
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

export async function searchAnimeCatalog(opts: {
  q?: string;
  page?: number;
  genre?: string;
  status?: string;
  format?: string;
  sort?: string;
}): Promise<{
  total: number;
  page: number;
  pages: number;
  items: AnimeCatalogItem[];
}> {
  await ensureSession();
  const q = String(opts.q ?? '').trim();
  const pageN = Math.max(1, Number(opts.page) || 1);
  const sp = new URLSearchParams();
  sp.set('q', q);
  if (opts.sort) sp.set('sort', opts.sort);
  if (opts.genre) sp.set('genre', opts.genre);
  if (opts.status) sp.set('status', opts.status);
  if (opts.format) sp.set('format', opts.format);
  if (pageN > 1) sp.set('page', String(pageN));

  const qs = sp.toString();
  const r = await upstreamRequest(`/api/catalog?${qs}`, {
    referer: `${BASE_URL}/?${qs}`,
    headers: { accept: '*/*' },
  });
  if (r.status !== 200) throw new Error(`Catalog unavailable (${r.status})`);

  const j = JSON.parse(r.data);
  const list: any[] = [j.anime, j.items, j.results, j.data].find(Array.isArray) || [];
  const abs = (u: string) => {
    if (!u) return '';
    try {
      return new URL(u, BASE_URL).href;
    } catch {
      return String(u);
    }
  };

  const items: AnimeCatalogItem[] = list.map((a) => ({
    slug: pick(a.slug),
    title: pick(a.title, a.name),
    alternative_titles: Array.isArray(a.alternativeTitles) ? a.alternativeTitles.slice(0, 4) : [],
    poster: encodeImgToken(abs(pick(a.poster, a.image))),
    banner: encodeImgToken(abs(pick(a.banner))),
    format: pick(a.format, a.type),
    status: normStatus(pick(a.status)),
    year: pick(a.year),
    season: pick(a.season),
    episodes: pick(a.episodes, a.episodeCount, a.totalEpisodes),
    available_episodes: Array.isArray(a.availableEpisodes) ? a.availableEpisodes : [],
    genres: Array.isArray(a.genres) ? a.genres : [],
    score: pick(a.score),
    popularity: pick(a.popularity),
    duration: pick(a.duration),
    studios: Array.isArray(a.studios) ? a.studios : [],
    country: pick(a.country),
    synopsis: pick(a.synopsis),
  }));

  return {
    total: Number(pick(j.total, j.count, 0)) || 0,
    page: Number(pick(j.page, 1)) || 1,
    pages: Number(pick(j.pages, j.totalPages, 1)) || 1,
    items,
  };
}

export interface AnimeDetailResult {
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
  episodes: AnimeEpisodeItem[];
  total_episodes: number;
}

export async function getAnimeDetail(slugInput: string): Promise<AnimeDetailResult> {
  const slug = String(slugInput || '').trim().replace(/^\/+|\/+$/g, '');
  if (!slug) throw new Error('Anime slug required');

  const r = await getPage(`/play/${slug}`);
  const html = r.data;
  const detail: AnimeDetailResult = {
    slug,
    title: slug,
    poster: '',
    banner: '',
    episodes: [],
    total_episodes: 0,
  };

  const t = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  if (t) detail.title = cleanLabel(t[1]);
  const banner = html.match(/https:\/\/[^"'\s]+\/assets\/anime-data\/images\/banners\/[^"'\s]+/);
  if (banner) detail.banner = encodeImgToken(banner[0]);
  const poster = html.match(/https:\/\/[^"'\s]+\/assets\/anime-data\/images\/posters\/[^"'\s]+/);
  if (poster) detail.poster = encodeImgToken(poster[0]);

  const type = html.match(TYPE_RE);
  if (type) detail.type = type[1];
  const year = html.match(/·\s*(\d{4})/);
  if (year) detail.year = year[1];
  const rating = html.match(/(\d+\.?\d*)\s*\/\s*10/);
  if (rating) detail.rating = parseFloat(rating[1]);
  const status = html.match(STATUS_RE);
  if (status) detail.status = normStatus(status[1]);
  const epCount = html.match(/(\d+)\s*episode/i);
  if (epCount) detail.episode_count = parseInt(epCount[1], 10);
  const sin = html.match(/Tentang anime[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);
  if (sin) detail.sinopsis = cleanLabel(sin[1]);

  const info: Record<string, string> = {};
  const infoRe = /<dt[^>]*>([^<]+)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi;
  let im: RegExpExecArray | null;
  while ((im = infoRe.exec(html)) !== null) {
    const key = translateInfoKey(decodeHtml(im[1]).trim());
    const val = cleanLabel(im[2]);
    if (key && val) info[key] = key === 'Status' ? normStatus(val) : val;
  }
  if (Object.keys(info).length) detail.info = info;

  const genres: string[] = [];
  const genreRe = /\/genres\/[^"']+">([^<]+)</gi;
  let gm: RegExpExecArray | null;
  while ((gm = genreRe.exec(html)) !== null) genres.push(decodeHtml(gm[1]).trim());
  if (genres.length) detail.genres = uniq(genres);

  const episodes = parseEpisodeList(html, slug);
  detail.episodes = episodes;
  detail.total_episodes = episodes.length;

  if (info['Format']) detail.type = info['Format'];
  if (info['Status']) detail.status = info['Status'];
  if (info['Episodes'] && /^\d+$/.test(info['Episodes'])) {
    detail.episode_count = parseInt(info['Episodes'], 10);
  }
  if (info['Release Year']) detail.year = info['Release Year'];
  if (info['Score']) {
    const rm = info['Score'].match(/(\d+\.?\d*)/);
    if (rm) detail.rating = parseFloat(rm[1]);
  }

  return detail;
}

/* ----------------------------- Streams & Anonymized Server Cache ----------------------------- */

interface InternalServerRecord {
  id: string;
  name: string;
  quality: string;
  label: string;
  mode: string;
  episode: number | string | null;
  recommended: boolean;
  can_download: boolean;
  embedUrl: string;
}

export interface PublicAnimeServer {
  id: string;
  name: string;
  quality: string;
  label: string;
  recommended: boolean;
  can_download: boolean;
  episode: number | string | null;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const serverListCache = new Map<string, CacheEntry<InternalServerRecord[]>>();
const resolvedMediaCache = new Map<string, CacheEntry<{ streamUrl?: string; iframeUrl?: string; type: string; dlUrl?: string; filename?: string }>>();

function normEp(v: any): string | null {
  if (v === null || v === undefined || v === '' || v === '$undefined') return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v).toLowerCase();
}

const canon = (v: any) => String(v ?? '').toLowerCase().replace(/[^a-z0-9.]+/g, '');

function urlEpisodeParam(s: any): string | null {
  try {
    return new URL(pick(s.playUrl, s.url)).searchParams.get('episode');
  } catch {
    return null;
  }
}

function pickStreams(all: any[], episode: string | null): any[] {
  const want = normEp(episode);
  const epKey = (s: any) => normEp(s.episode);
  const typeOf = (s: any) => canon(`${s.episodeType ?? ''} ${s.kind ?? ''}`);

  if (want !== null) {
    const sp = SPECIAL_TOKEN_RE.exec(String(episode).trim());
    if (sp) {
      const type = sp[1].toLowerCase();
      const num = sp[2] !== undefined ? String(Number(sp[2])) : null;
      const typed = all.filter((s) => typeOf(s).includes(type));
      const matched = num === null ? typed : typed.filter((s) => epKey(s) === num);
      if (matched.length) return matched;
    }

    const exact = all.filter((s) => epKey(s) === want);
    if (exact.length) {
      const regular = exact.filter((s) => !SPECIAL_RE.test(typeOf(s)));
      return regular.length ? regular : exact;
    }

    const cw = canon(episode);
    const isNumeric = Number.isFinite(Number(want));
    const byField = all.filter((s) => {
      const p = urlEpisodeParam(s);
      if (p !== null && canon(p) === cw) return true;
      if (isNumeric) return false;
      return Object.values(s).some(
        (v) => (typeof v === 'string' || typeof v === 'number') && canon(v) === cw
      );
    });
    if (byField.length) return byField;

    if (!isNumeric) {
      const noNum = all.filter((s) => epKey(s) === null);
      if (noNum.length) return noNum;
    }
    return [];
  }

  const keys = uniq(all.map(epKey).filter((k): k is string => k !== null));
  if (keys.length > 1) {
    const nums = keys.map(Number).filter(Number.isFinite);
    const first = nums.length ? String(Math.min(...nums)) : keys[0];
    return all.filter((s) => epKey(s) === first);
  }
  const noEp = all.filter((s) => epKey(s) === null);
  return noEp.length ? noEp : all;
}

function anonymizeServerName(rawName: string, provider: string, index: number): string {
  const combined = `${rawName} ${provider}`.toLowerCase();
  if (combined.includes('mega')) return 'Cloud Mirror';
  if (combined.includes('gdrive') || combined.includes('google')) return 'Drive HD';
  if (combined.includes('anibatch') || combined.includes('otaku') || combined.includes('nime')) {
    const numMatch = rawName.match(/\d+/);
    return numMatch ? `BMW Stream ${numMatch[0]}` : `BMW Direct`;
  }
  return rawName ? rawName.replace(/animebatchplay/gi, 'BMW Stream') : `Stream ${index + 1}`;
}

async function getInternalServers(slug: string, ep: string): Promise<InternalServerRecord[]> {
  const cacheKey = `${slug}::${ep || 'default'}`;
  const cached = serverListCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const pagePath = `/play/${slug}${ep ? `/ep-${encodeURIComponent(ep)}` : ''}`;
  const r = await getPage(pagePath);
  const html = r.data;

  const optLabel: Record<string, { label: string; recommended: boolean }> = {};
  const optRe = /<option[^>]*\bvalue="([^"]*)"([^>]*)>([\s\S]*?)<\/option>/gi;
  let m: RegExpExecArray | null;
  while ((m = optRe.exec(html)) !== null) {
    optLabel[m[1]] = {
      label: cleanLabel(m[3]),
      recommended: /rekomendasi/i.test(String(m[2]) + String(m[3])),
    };
  }

  const picked = pickStreams(extractStreams(html), ep || null);
  const records: InternalServerRecord[] = picked.map((s, idx) => {
    const o = optLabel[s.id] || { label: '', recommended: false };
    const first = String(pick(o.label)).split('·')[0].trim();
    const rawName = first || pick(s.label);
    const cleanName = anonymizeServerName(rawName, pick(s.provider), idx);
    const quality = pick(s.quality) || 'HD';
    const epNorm = normEp(s.episode);
    const epVal = epNorm !== null ? (Number.isFinite(Number(epNorm)) ? Number(epNorm) : String(s.episode)) : null;

    return {
      id: pick(s.id),
      name: cleanName,
      quality,
      label: `${cleanName} · ${quality}`,
      mode: pick(s.mode) || 'embed',
      episode: epVal,
      recommended: Boolean(o.recommended),
      can_download: Boolean(s.canDownload),
      embedUrl: pick(s.playUrl, s.url),
    };
  });

  serverListCache.set(cacheKey, {
    value: records,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return records;
}

export async function getPublicServers(slug: string, ep: string): Promise<PublicAnimeServer[]> {
  const servers = await getInternalServers(slug, ep);
  return servers.map(({ id, name, quality, label, recommended, can_download, episode }) => ({
    id,
    name,
    quality,
    label,
    recommended,
    can_download,
    episode,
  }));
}

async function probeMediaFast(
  url: string,
  referer: string
): Promise<{ type: 'video' | 'hls' | 'not_ready' | 'other'; url: string }> {
  const r = await upstreamRequest(url, {
    referer,
    headers: { accept: '*/*', range: 'bytes=0-0' },
  });

  const ct = (r.headers.get('content-type') || '').split(';')[0];
  const body = r.data || '';

  if (r.isFile || (r.status >= 200 && r.status < 300 && /video|matroska|octet-stream/i.test(ct))) {
    return { type: 'video', url: r.finalUrl };
  }
  if (M3U8_RE.test(ct) || /^\s*#EXTM3U/.test(body)) {
    return { type: 'hls', url: r.finalUrl };
  }
  if (r.status === 502 || /belum tersedia/i.test(body)) {
    return { type: 'not_ready', url: r.finalUrl };
  }
  return { type: 'other', url: r.finalUrl };
}

export interface WatchPlaybackResult {
  ok: boolean;
  mode: 'video' | 'hls' | 'iframe' | 'unavailable';
  serverId: string;
  serverLabel: string;
  quality: string;
  mediaUrl?: string;
  iframeUrl?: string;
  message?: string;
}

async function resolveSingleServer(
  slug: string,
  ep: string,
  server: InternalServerRecord
): Promise<WatchPlaybackResult> {
  const epUrl = `${BASE_URL}/play/${slug}${ep ? `/ep-${encodeURIComponent(ep)}` : ''}`;
  const mediaKey = `${slug}::${ep}::${server.id}`;

  const cached = resolvedMediaCache.get(mediaKey);
  if (cached && cached.expiresAt > Date.now()) {
    const val = cached.value;
    if (val.type === 'video' || val.type === 'hls') {
      return {
        ok: true,
        mode: val.type,
        serverId: server.id,
        serverLabel: server.label,
        quality: server.quality,
        mediaUrl: `/api/anime/media?slug=${encodeURIComponent(slug)}&ep=${encodeURIComponent(ep)}&sid=${encodeURIComponent(server.id)}`,
      };
    }
    if (val.iframeUrl) {
      return {
        ok: true,
        mode: 'iframe',
        serverId: server.id,
        serverLabel: server.label,
        quality: server.quality,
        iframeUrl: val.iframeUrl,
      };
    }
  }

  if (!server.embedUrl) {
    return {
      ok: false,
      mode: 'unavailable',
      serverId: server.id,
      serverLabel: server.label,
      quality: server.quality,
      message: 'Stream unavailable on this server.',
    };
  }

  try {
    const r = await upstreamRequest(server.embedUrl, { referer: epUrl });
    const body = r.data || '';

    // 1. Check direct video data-src (native stream)
    const ds = body.match(/\bdata-src="([^"]+)"/i);
    if (ds) {
      const streamUrl = new URL(decodeHtml(ds[1]), r.finalUrl).href;
      const probed = await probeMediaFast(streamUrl, r.finalUrl);
      if (probed.type === 'video' || probed.type === 'hls') {
        resolvedMediaCache.set(mediaKey, {
          value: { streamUrl: probed.url, type: probed.type },
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        return {
          ok: true,
          mode: probed.type,
          serverId: server.id,
          serverLabel: server.label,
          quality: server.quality,
          mediaUrl: `/api/anime/media?slug=${encodeURIComponent(slug)}&ep=${encodeURIComponent(ep)}&sid=${encodeURIComponent(server.id)}`,
        };
      }
    }

    // 2. Check direct video file links in body
    const linkRe = /https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4|mkv)(?=[?#&"'\s<>\\]|$)[^"'\s<>\\]*/gi;
    const found = body.replace(/\\\//g, '/').match(linkRe);
    if (found && found[0]) {
      const directUrl = found[0];
      const isHls = /\.m3u8/i.test(directUrl);
      resolvedMediaCache.set(mediaKey, {
        value: { streamUrl: directUrl, type: isHls ? 'hls' : 'video' },
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
      return {
        ok: true,
        mode: isHls ? 'hls' : 'video',
        serverId: server.id,
        serverLabel: server.label,
        quality: server.quality,
        mediaUrl: `/api/anime/media?slug=${encodeURIComponent(slug)}&ep=${encodeURIComponent(ep)}&sid=${encodeURIComponent(server.id)}`,
      };
    }

    // 3. Check external embed iframe (e.g. Cloud Mirror / Mega)
    const iframe = body.match(/<iframe[^>]*src="([^"]+)"/i);
    if (iframe) {
      const iframeUrl = decodeHtml(iframe[1]);
      if (!iframeUrl.includes('anibatch') && !iframeUrl.includes('nimegami')) {
        resolvedMediaCache.set(mediaKey, {
          value: { iframeUrl, type: 'iframe' },
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        return {
          ok: true,
          mode: 'iframe',
          serverId: server.id,
          serverLabel: server.label,
          quality: server.quality,
          iframeUrl,
        };
      }
    }
  } catch {
    // fall through to unavailable
  }

  return {
    ok: false,
    mode: 'unavailable',
    serverId: server.id,
    serverLabel: server.label,
    quality: server.quality,
    message: 'This server is currently busy. Try selecting another stream server.',
  };
}

export async function watchAnimeEpisode(
  slug: string,
  ep: string,
  requestedSid?: string
): Promise<{
  slug: string;
  episode: string;
  servers: PublicAnimeServer[];
  playback: WatchPlaybackResult;
}> {
  const servers = await getInternalServers(slug, ep);
  const publicServers: PublicAnimeServer[] = servers.map(
    ({ id, name, quality, label, recommended, can_download, episode }) => ({
      id,
      name,
      quality,
      label,
      recommended,
      can_download,
      episode,
    })
  );

  if (!servers.length) {
    return {
      slug,
      episode: ep,
      servers: [],
      playback: {
        ok: false,
        mode: 'unavailable',
        serverId: '',
        serverLabel: '',
        quality: '',
        message: 'No stream servers are currently available for this episode.',
      },
    };
  }

  // If user specifically picked a server, resolve that one directly
  if (requestedSid) {
    const target = servers.find((s) => s.id === requestedSid) || servers[0];
    const playback = await resolveSingleServer(slug, ep, target);
    return { slug, episode: ep, servers: publicServers, playback };
  }

  // Auto-select best working server: prioritize Direct Original / recommended / 720p / Cloud Mirror
  const prioritized = [...servers].sort((a, b) => {
    const score = (s: InternalServerRecord) => {
      let sc = 0;
      if (s.recommended) sc += 3;
      if (/720p|1080p|original/i.test(s.quality)) sc += 2;
      if (/cloud mirror/i.test(s.name)) sc += 2;
      if (/bmw direct/i.test(s.name)) sc += 4;
      return sc;
    };
    return score(b) - score(a);
  });

  // Probe in batches of 3 until we find a working stream (prefers native video over iframe)
  let firstIframe: WatchPlaybackResult | null = null;
  for (let i = 0; i < prioritized.length; i += 3) {
    const batch = prioritized.slice(i, i + 3);
    const results = await Promise.all(batch.map((s) => resolveSingleServer(slug, ep, s)));
    const nativeHit = results.find((r) => r.ok && (r.mode === 'video' || r.mode === 'hls'));
    if (nativeHit) {
      return { slug, episode: ep, servers: publicServers, playback: nativeHit };
    }
    if (!firstIframe) {
      firstIframe = results.find((r) => r.ok && r.mode === 'iframe') || null;
    }
  }

  if (firstIframe) {
    return { slug, episode: ep, servers: publicServers, playback: firstIframe };
  }

  return {
    slug,
    episode: ep,
    servers: publicServers,
    playback: {
      ok: false,
      mode: 'unavailable',
      serverId: servers[0].id,
      serverLabel: servers[0].label,
      quality: servers[0].quality,
      message: 'Servers are currently unavailable for this episode. Try another episode or quality.',
    },
  };
}

export async function getAnimeDownloadUrl(
  slug: string,
  ep: string,
  sid: string,
  title?: string
): Promise<{
  ready: boolean;
  filename: string;
  downloadUrl?: string;
  message?: string;
}> {
  const servers = await getInternalServers(slug, ep);
  const server = servers.find((s) => s.id === sid) || servers.find((s) => s.can_download) || servers[0];
  if (!server) {
    return { ready: false, filename: 'episode.mp4', message: 'Download server unavailable.' };
  }

  const epUrl = `${BASE_URL}/play/${slug}${ep ? `/ep-${encodeURIComponent(ep)}` : ''}`;
  const cleanTitle = sanitizeFilename(title || slug.replace(/-(?:sub-indo|batch)$/i, '').replace(/-/g, ' '));
  const epLbl = /^\d+$/.test(ep) ? `E${ep.padStart(2, '0')}` : ep.toUpperCase();
  const baseFilename = `${cleanTitle} - ${epLbl} (${server.quality}).mp4`;

  // 1. Try resolving official download endpoint
  if (server.can_download) {
    try {
      const dlRes = await upstreamRequest(`/api/download/${slug}/${server.id}`, { referer: epUrl });
      if (dlRes.isFile && dlRes.finalUrl) {
        const mediaKey = `${slug}::${ep}::${server.id}`;
        const existing = resolvedMediaCache.get(mediaKey)?.value || { type: 'video' };
        resolvedMediaCache.set(mediaKey, {
          value: { ...existing, dlUrl: dlRes.finalUrl, filename: baseFilename },
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        return {
          ready: true,
          filename: baseFilename,
          downloadUrl: `/api/anime/media?slug=${encodeURIComponent(slug)}&ep=${encodeURIComponent(ep)}&sid=${encodeURIComponent(server.id)}&download=1&fn=${encodeURIComponent(baseFilename)}`,
        };
      }
    } catch {
      // fall through to stream fallback
    }
  }

  // 2. Fallback: resolve native stream file URL for direct download
  const resolved = await resolveSingleServer(slug, ep, server);
  if (resolved.ok && resolved.mode === 'video') {
    return {
      ready: true,
      filename: baseFilename,
      downloadUrl: `/api/anime/media?slug=${encodeURIComponent(slug)}&ep=${encodeURIComponent(ep)}&sid=${encodeURIComponent(server.id)}&download=1&fn=${encodeURIComponent(baseFilename)}`,
    };
  }

  return {
    ready: false,
    filename: baseFilename,
    message: 'Direct file download is not ready for this quality. Try Original or another server.',
  };
}

export async function pipeAnimeMedia(
  slug: string,
  ep: string,
  sid: string,
  reqHeaders: Record<string, string | string[] | undefined>,
  res: any,
  asDownload: boolean,
  customFilename?: string
) {
  const mediaKey = `${slug}::${ep}::${sid}`;
  let cached = resolvedMediaCache.get(mediaKey)?.value;

  if (!cached || (!cached.streamUrl && !cached.dlUrl)) {
    const servers = await getInternalServers(slug, ep);
    const server = servers.find((s) => s.id === sid);
    if (!server) {
      res.statusCode = 404;
      res.end('Stream not found');
      return;
    }
    await resolveSingleServer(slug, ep, server);
    cached = resolvedMediaCache.get(mediaKey)?.value;
  }

  const targetUrl = asDownload ? cached?.dlUrl || cached?.streamUrl : cached?.streamUrl || cached?.dlUrl;
  if (!targetUrl) {
    res.statusCode = 502;
    res.end('Stream unavailable');
    return;
  }

  const headers: Record<string, string> = {
    ...BASE_HEADERS,
    accept: '*/*',
    referer: BASE_URL + '/',
  };
  const ck = cookieFor(targetUrl);
  if (ck) headers.cookie = ck;

  const rangeHeader = reqHeaders['range'];
  if (typeof rangeHeader === 'string' && rangeHeader) {
    headers['range'] = rangeHeader;
  }

  const upstreamRes = await fetch(targetUrl, {
    method: 'GET',
    headers,
    redirect: 'follow',
  });

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    res.statusCode = upstreamRes.status || 502;
    res.end('Media stream unavailable');
    return;
  }

  const ct = upstreamRes.headers.get('content-type') || 'video/mp4';
  const cr = upstreamRes.headers.get('content-range');
  const cl = upstreamRes.headers.get('content-length');
  const ar = upstreamRes.headers.get('accept-ranges') || 'bytes';

  res.statusCode = upstreamRes.status;
  res.setHeader('Content-Type', ct.includes('text/plain') ? 'video/mp4' : ct);
  res.setHeader('Accept-Ranges', ar);
  if (cr) res.setHeader('Content-Range', cr);
  if (cl) res.setHeader('Content-Length', cl);
  res.setHeader('Cache-Control', 'no-store');

  if (asDownload) {
    const safeFn = sanitizeFilename(customFilename || cached?.filename || 'anime_episode.mp4') || 'anime_episode.mp4';
    res.setHeader('Content-Disposition', `attachment; filename="${safeFn}"`);
  }

  if (!upstreamRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstreamRes.body as any);
  nodeStream.on('error', () => {
    try {
      res.end();
    } catch {}
  });
  res.on('close', () => {
    try {
      nodeStream.destroy();
    } catch {}
  });
  nodeStream.pipe(res);
}

export async function pipeAnimeImage(token: string, res: any) {
  const imageUrl = decodeImgToken(token);
  if (!imageUrl) {
    res.statusCode = 400;
    res.end('Invalid image');
    return;
  }

  const upstreamRes = await fetch(imageUrl, {
    headers: {
      'user-agent': USER_AGENT,
      referer: BASE_URL + '/',
      accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
  });

  if (!upstreamRes.ok || !upstreamRes.body) {
    res.statusCode = 404;
    res.end('Image not found');
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', upstreamRes.headers.get('content-type') || 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const nodeStream = Readable.fromWeb(upstreamRes.body as any);
  nodeStream.on('error', () => {
    try {
      res.end();
    } catch {}
  });
  nodeStream.pipe(res);
}
