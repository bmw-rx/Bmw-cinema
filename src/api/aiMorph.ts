/**
 * BMW AI Studio Client
 * Uses internal server routes only.
 */

export interface ChatPreset {
  style_id: string;
  style_name: string;
  prompt: string;
}

export interface StylesResponse {
  status: boolean;
  total: number;
  styles: string[];
}

export interface ChatPresetsResponse {
  status: boolean;
  total: number;
  presets: ChatPreset[];
}

export interface ImageJobResult {
  status: boolean;
  task_id?: string;
  result: string;
  results: string[];
  style?: string;
  strength?: number;
  gender?: string;
  expression?: string;
  prompt?: string;
  style_name?: string | null;
  error?: string;
}

export interface VideoStartResult {
  status: boolean;
  task_id: string;
  style?: string;
  gender?: string;
  prompt?: string;
  error?: string;
}

export interface VideoQueryResult {
  status: boolean | string;
  task_id: string;
  file_id?: string;
  video_url?: string;
  url?: string;
  download_url?: string;
  result_url?: string;
  progress?: number;
  error?: string;
  [key: string]: any;
}

export const RETAKE_EXPRESSIONS = ['Calm', 'Smile', 'Surprise', 'Sad', 'Funny'] as const;

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(pathname: string): string {
  return `${API_BASE}${pathname}`;
}

function resolveMediaUrl(raw?: string): string {
  if (!raw) return '';
  if (raw.startsWith('/api/') && API_BASE) {
    return `${API_BASE}${raw}`;
  }
  return raw;
}

async function safeFetch(
  pathname: string,
  init?: RequestInit,
  errorLabel?: string
): Promise<Response> {
  const url = apiUrl(pathname);
  const label = errorLabel || pathname.split('?')[0];
  try {
    return await fetch(url, init);
  } catch (err: any) {
    const detail = err?.message || 'Haiwezi kuwasiliana na seva.';
    throw new Error(
      `Network Error (${label}): ${detail}. Hakikisha seva ipo Live au mtandao upo sawa kisha jaribu tena.`
    );
  }
}

async function handleJsonResponse<T>(res: Response, endpoint: string): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  const trimmed = text.trim();

  if (
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<')
  ) {
    throw new Error(
      `HTTP ${res.status} (${contentType || 'text/html'}): Seva imerudisha HTML (index.html) badala ya JSON kwenye ${endpoint}. Kwenye Render, hakikisha app hii ni "Web Service" (Node.js) inayowasha server.ts — sio "Static Site".`
    );
  }

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    const snippet = trimmed.slice(0, 140) || 'empty response';
    throw new Error(`HTTP ${res.status}: Majibu si JSON sahihi (${endpoint}): ${snippet}`);
  }

  if (!res.ok || data?.status === false) {
    const serverErr = data?.error || data?.message || 'Ombi limeshindwa.';
    throw new Error(`HTTP ${res.status}: ${serverErr}`);
  }

  return data as T;
}

function normalizeImageResult(data: ImageJobResult): ImageJobResult {
  const result = resolveMediaUrl(data.result);
  const results = Array.isArray(data.results)
    ? data.results.map((u) => resolveMediaUrl(u)).filter(Boolean)
    : result
      ? [result]
      : [];
  return { ...data, result, results };
}

export async function fetchAiStyles(): Promise<StylesResponse> {
  const res = await safeFetch('/api/styles');
  return handleJsonResponse<StylesResponse>(res, '/api/styles');
}

export async function fetchVideoStyles(): Promise<StylesResponse> {
  const res = await safeFetch('/api/video-styles');
  return handleJsonResponse<StylesResponse>(res, '/api/video-styles');
}

export async function fetchChatPresets(): Promise<ChatPresetsResponse> {
  const res = await safeFetch('/api/chat-presets');
  return handleJsonResponse<ChatPresetsResponse>(res, '/api/chat-presets');
}

export async function submitAiArt(
  photo: File,
  style: string,
  strength: number,
  gender: string
): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('style', style);
  form.append('strength', String(strength));
  form.append('gender', gender);
  const res = await safeFetch('/api/aimorph', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/aimorph'));
}

export async function submitEnhance(photo: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  const res = await safeFetch('/api/enhance', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/enhance'));
}

export async function submitChatEdit(
  photo: File,
  prompt: string,
  styleName?: string
): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('prompt', prompt);
  if (styleName) form.append('style_name', styleName);
  const res = await safeFetch('/api/edit-chat', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/edit-chat'));
}

export async function submitRemoveObject(photo: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  const res = await safeFetch('/api/remove-object', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/remove-object'));
}

export async function submitInpaint(photo: File, mask: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('mask', mask);
  const res = await safeFetch('/api/inpaint', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/inpaint'));
}

export async function submitRetake(photo: File, expression: string): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('expression', expression);
  const res = await safeFetch('/api/retake', { method: 'POST', body: form });
  return normalizeImageResult(await handleJsonResponse<ImageJobResult>(res, '/api/retake'));
}

export async function submitVideoStyle(
  photo: File,
  style: string,
  gender: string
): Promise<VideoStartResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('style', style);
  form.append('gender', gender);
  const res = await safeFetch('/api/generate-video', { method: 'POST', body: form });
  return handleJsonResponse<VideoStartResult>(res, '/api/generate-video');
}

export async function submitVideoCustom(
  photo: File,
  prompt: string
): Promise<VideoStartResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('prompt', prompt);
  const res = await safeFetch('/api/generate-video-custom', { method: 'POST', body: form });
  return handleJsonResponse<VideoStartResult>(res, '/api/generate-video-custom');
}

export async function queryVideoTask(taskId: string): Promise<VideoQueryResult> {
  const endpoint = `/api/query-video/${encodeURIComponent(taskId.trim())}`;
  const res = await safeFetch(endpoint);
  const data = await handleJsonResponse<VideoQueryResult>(res, endpoint);
  return {
    ...data,
    ...(data.video_url ? { video_url: resolveMediaUrl(data.video_url) } : {}),
    ...(data.url ? { url: resolveMediaUrl(data.url) } : {}),
    ...(data.download_url ? { download_url: resolveMediaUrl(data.download_url) } : {}),
    ...(data.result_url ? { result_url: resolveMediaUrl(data.result_url) } : {}),
  };
}

export interface HumanizeResult {
  status: boolean;
  query: string;
  data: Record<string, any> | string;
  error?: string;
}

export async function submitHumanizeCheck(text: string): Promise<HumanizeResult> {
  const endpoint = '/api/humanize';
  const res = await safeFetch(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: text.trim() }),
    },
    endpoint
  );
  return handleJsonResponse<HumanizeResult>(res, endpoint);
}
