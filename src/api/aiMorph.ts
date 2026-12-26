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

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  const trimmed = text.trim();
  if (contentType.includes('text/html') || trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<')) {
    throw new Error(
      'Seva ya AI haijapatikana kwenye link hii. Tafadhali fungua programu kupitia seva yenye backend kisha jaribu tena.'
    );
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Majibu ya seva hayako sahihi (${res.status}). Tafadhali jaribu tena.`);
  }
  if (!res.ok || data?.status === false) {
    throw new Error(data?.error || `Ombi limeshindwa (${res.status}).`);
  }
  return data as T;
}

export async function fetchAiStyles(): Promise<StylesResponse> {
  const res = await fetch('/api/styles');
  return handleJsonResponse<StylesResponse>(res);
}

export async function fetchVideoStyles(): Promise<StylesResponse> {
  const res = await fetch('/api/video-styles');
  return handleJsonResponse<StylesResponse>(res);
}

export async function fetchChatPresets(): Promise<ChatPresetsResponse> {
  const res = await fetch('/api/chat-presets');
  return handleJsonResponse<ChatPresetsResponse>(res);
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
  const res = await fetch('/api/aimorph', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
}

export async function submitEnhance(photo: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  const res = await fetch('/api/enhance', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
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
  const res = await fetch('/api/edit-chat', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
}

export async function submitRemoveObject(photo: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  const res = await fetch('/api/remove-object', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
}

export async function submitInpaint(photo: File, mask: File): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('mask', mask);
  const res = await fetch('/api/inpaint', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
}

export async function submitRetake(photo: File, expression: string): Promise<ImageJobResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('expression', expression);
  const res = await fetch('/api/retake', { method: 'POST', body: form });
  return handleJsonResponse<ImageJobResult>(res);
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
  const res = await fetch('/api/generate-video', { method: 'POST', body: form });
  return handleJsonResponse<VideoStartResult>(res);
}

export async function submitVideoCustom(
  photo: File,
  prompt: string
): Promise<VideoStartResult> {
  const form = new FormData();
  form.append('photo', photo);
  form.append('prompt', prompt);
  const res = await fetch('/api/generate-video-custom', { method: 'POST', body: form });
  return handleJsonResponse<VideoStartResult>(res);
}

export async function queryVideoTask(taskId: string): Promise<VideoQueryResult> {
  const res = await fetch(`/api/query-video/${encodeURIComponent(taskId.trim())}`);
  return handleJsonResponse<VideoQueryResult>(res);
}
