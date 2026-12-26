import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';

const BASE = 'https://ai.hardstonepte.ltd';
const CONFIG_BASE = 'https://hardstonepte.ltd';
const BUCKET = 'stn2_hs_us';
const PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAo+yvc35R8VPsfy1ScmQap+vVg/IYTcZCiJP5iiIo0HFLBrfDhwZ30wpvQ8lpezTN3exdZU3edIspp+weCgifbjFEyI7/Ecce7GTYXZyLncBrjzvO6IohPnaz/hx7+Uy6eNw8DNk15sxcJrQeSOULtOWJJ8dJ2IbR1eRIp0PXwJeXqdfoT52WzT/FaNzwh7sWmt4Zl8cw9o9JvdTqdU3WsCsdqsOXWIgyP/UIFWM+uu7P1xJ/DY40nMokHlG+fDdiT0us5Vu4LNUt3Er8OOZynnOESSQUocSvpb9UOcK5SurLCjWsk0RnQY2RBQluBnC9isJK5RC9FyK/5ezjmaQ1hQIDAQAB';

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent': 'okhttp/4.12.0',
  'Content-Type': 'application/json; charset=utf-8',
  platform: 'android',
  version: '137001',
  pkg: 'photoeditor.aiart.animefilter.snapai',
};

export const FALLBACK_STYLES = [
  '3d',
  'watercolor',
  'comic',
  'chibi',
  'vintage',
  'fairy',
  'elf',
  'ninja',
  'pirate',
  'gothic',
  'uniform',
  'wedding',
  'beach',
  'galaxy',
  'hanfu',
  'business',
  'pop',
  'white',
  'rainbow',
  'flower',
  'sakura',
  'Miyazaki',
  'Afro',
];

export const RETAKE_STYLES = ['Calm', 'Smile', 'Surprise', 'Sad', 'Funny'];

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per file
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function safeUnlink(filePath?: string | null) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getToken(uid: string): string {
  const mid = crypto.createHash('md5').update(uid + 'META-INF/CERT.RSA').digest('hex');
  const cipher = crypto.createCipheriv(
    'aes-128-cbc',
    Buffer.from('kpqLnvKWkZnwy1#3'),
    Buffer.from('LnvKW-Zn2f#3kpq@')
  );
  return Buffer.concat([cipher.update(mid), cipher.final()]).toString('hex');
}

async function signedPost(pathname: string, body: Record<string, any>): Promise<any> {
  const uid = crypto.randomUUID();
  const key = crypto.randomUUID().replace(/-/g, '');
  const cipher = crypto.createCipheriv(
    'aes-128-cbc',
    Buffer.from(key.slice(0, 16)),
    Buffer.from(key.slice(16, 32))
  );
  const data = Buffer.concat([cipher.update(JSON.stringify(body)), cipher.final()]).toString(
    'base64'
  );
  const ki = crypto
    .publicEncrypt(
      {
        key: `-----BEGIN PUBLIC KEY-----\n${PUBLIC_KEY}\n-----END PUBLIC KEY-----`,
        padding: crypto.constants.RSA_PKCS1_PADDING,
      },
      Buffer.from(key)
    )
    .toString('base64');

  const response = await fetch(BASE + pathname, {
    method: 'POST',
    headers: {
      ...DEFAULT_HEADERS,
      uid,
      token: getToken(uid),
      '--v2-time': String(Date.now()),
    },
    body: JSON.stringify({ rv: 1, ki, data }),
    signal: AbortSignal.timeout(180000),
  });

  const rawText = await response.text();
  let res: any;
  try {
    res = JSON.parse(rawText);
  } catch {
    throw new Error(`Invalid upstream response (${response.status})`);
  }

  if (typeof res?.data === 'string' && res.data) {
    const decipher = crypto.createDecipheriv(
      'aes-128-cbc',
      Buffer.from(key.slice(0, 16)),
      Buffer.from(key.slice(16, 32))
    );
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(res.data, 'base64')),
      decipher.final(),
    ]).toString();
    res.data = JSON.parse(decrypted);
  }

  return res;
}

async function uploadImageToStorage(
  photoPath: string,
  prefix = 'snap_img2img/upload/'
): Promise<string> {
  const date = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const rawExt = path.extname(photoPath).slice(1).toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt || 'jpg';
  const name = `${prefix}${date}/${crypto.randomUUID()}_0.${ext}`;
  const fileBytes = fs.readFileSync(photoPath);

  const contentType =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const res = await fetch(
    `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o?name=${encodeURIComponent(name)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: fileBytes,
      signal: AbortSignal.timeout(120000),
    }
  );

  if (!res.ok) {
    throw new Error(`Image upload failed (${res.status})`);
  }

  const data = (await res.json()) as { name?: string };
  if (!data?.name) {
    throw new Error('Image upload returned no storage path');
  }
  return data.name;
}

const MEDIA_KEY = Buffer.from(
  process.env.AI_MEDIA_SECRET || 'bmw-cinema-ai-media-shield-2026',
  'utf8'
);

function xorMediaBytes(input: Buffer): Buffer {
  const out = Buffer.alloc(input.length);
  for (let i = 0; i < input.length; i++) {
    out[i] = input[i] ^ MEDIA_KEY[i % MEDIA_KEY.length];
  }
  return out;
}

function encodeMediaToken(rawUrl: string): string {
  if (!rawUrl) return '';
  return `/api/ai-media?t=${xorMediaBytes(Buffer.from(rawUrl, 'utf8')).toString('base64url')}`;
}

function decodeMediaToken(token: string): string {
  try {
    const decoded = xorMediaBytes(Buffer.from(token, 'base64url')).toString('utf8');
    if (/^https?:\/\//i.test(decoded)) return decoded;
  } catch {
    // invalid token
  }
  return '';
}

function normalizeBucketUrl(value: string): string {
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  return `https://storage.googleapis.com/${BUCKET}/${value.replace(/^\/+/, '')}`;
}

async function waitForImageResult(res: any, feature: string) {
  if (res?.response !== 'ok') {
    throw new Error(`${feature} imeshindwa. Tafadhali jaribu tena baadaye.`);
  }
  const rawPaths = Array.isArray(res.data?.image_url)
    ? res.data.image_url
    : res.data?.image_url
      ? [res.data.image_url]
      : [];

  const upstreamUrls = rawPaths.map((p: string) => normalizeBucketUrl(String(p))).filter(Boolean);
  if (upstreamUrls.length === 0) {
    throw new Error(`${feature} haikurudisha picha yoyote.`);
  }

  for (let i = 0; i < 40; i++) {
    try {
      const check = await fetch(upstreamUrls[0], {
        method: 'HEAD',
        signal: AbortSignal.timeout(20000),
      });
      if (check.status === 200) {
        const proxiedUrls = upstreamUrls.map((u: string) => encodeMediaToken(u));
        return {
          task_id: res.data?.task_id || '',
          result: proxiedUrls[0],
          results: proxiedUrls,
        };
      }
    } catch {
      // Retry polling
    }
    await sleep(3000);
  }

  throw new Error(`Muda umeisha kusubiri matokeo ya ${feature}. Jaribu tena.`);
}

async function pipeAiMedia(
  token: string,
  reqHeaders: IncomingMessage['headers'],
  res: ServerResponse
) {
  const targetUrl = decodeMediaToken(token);
  if (!targetUrl) {
    res.statusCode = 400;
    res.end('Invalid media');
    return;
  }

  const headers: Record<string, string> = {};
  if (typeof reqHeaders.range === 'string' && reqHeaders.range) {
    headers['range'] = reqHeaders.range;
  }

  const upstreamRes = await fetch(targetUrl, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(60000),
  });

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    res.statusCode = 502;
    res.end('Media unavailable');
    return;
  }

  res.statusCode = upstreamRes.status;
  res.setHeader('Content-Type', upstreamRes.headers.get('content-type') || 'application/octet-stream');
  const cr = upstreamRes.headers.get('content-range');
  const cl = upstreamRes.headers.get('content-length');
  const ar = upstreamRes.headers.get('accept-ranges');
  if (cr) res.setHeader('Content-Range', cr);
  if (cl) res.setHeader('Content-Length', cl);
  if (ar) res.setHeader('Accept-Ranges', ar);
  res.setHeader('Cache-Control', 'private, max-age=3600');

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

// Simple in-memory config cache so dropdowns load instantaneously
let stylesCache: { data: any; expiresAt: number } | null = null;
let videoStylesCache: { data: any; expiresAt: number } | null = null;
let presetsCache: { data: any; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000;

export async function getStyles() {
  if (stylesCache && stylesCache.expiresAt > Date.now()) {
    return stylesCache.data;
  }
  const res = await fetch(`${CONFIG_BASE}/snapAi/avatar/home_config.json`, {
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Imeshindwa kupakia styles (${res.status})`);
  const data = (await res.json()) as any;
  const styles = new Set<string>();
  for (const category of data.category || []) {
    for (const item of category.items || []) {
      if ([0, 1, 3].includes(item.style_type) && item.style_id) {
        styles.add(String(item.style_id));
      }
    }
  }
  const payload = {
    status: true,
    total: styles.size,
    styles: [...styles].sort((a, b) => a.localeCompare(b)),
  };
  stylesCache = { data: payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

export async function getVideoStyles() {
  if (videoStylesCache && videoStylesCache.expiresAt > Date.now()) {
    return videoStylesCache.data;
  }
  const res = await fetch(`${CONFIG_BASE}/snapAi/video/video_config.json`, {
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Imeshindwa kupakia video styles (${res.status})`);
  const data = (await res.json()) as any;
  const styles = new Set<string>();
  for (const category of data.category || []) {
    for (const item of category.items || []) {
      if (item.styleName) styles.add(String(item.styleName));
    }
  }
  const payload = {
    status: true,
    total: styles.size,
    styles: [...styles].sort((a, b) => a.localeCompare(b)),
  };
  videoStylesCache = { data: payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

export async function getChatPresets() {
  if (presetsCache && presetsCache.expiresAt > Date.now()) {
    return presetsCache.data;
  }
  const res = await fetch(`${CONFIG_BASE}/snapAi/chatedit/chat_edit_config.json`, {
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Imeshindwa kupakia chat presets (${res.status})`);
  const data = (await res.json()) as any;
  const presets = (data.category || []).map((item: any) => ({
    style_id: String(item.style_id || ''),
    style_name: String(item.style_name || item.style_id || ''),
    prompt: String(item.prompt || ''),
  }));
  const payload = {
    status: true,
    total: presets.length,
    presets,
  };
  presetsCache = { data: payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

export async function runAiMorph(
  photoPath: string,
  style = '3d',
  strength = 50,
  gender = 'female',
  ratio = 99
) {
  const clampedStrength = Math.max(1, Math.min(100, Number(strength) || 50));
  const safeGender = gender === 'male' ? 'male' : 'female';
  const imageName = await uploadImageToStorage(photoPath);
  const res = await signedPost('/snap/img2img/v2/', {
    image_name: imageName,
    nb: BUCKET,
    style_id: style,
    strength: String(clampedStrength),
    bs: '4',
    ratio: ratio === 99 ? '' : ratio,
    is_first: '1',
    gender: safeGender,
  });
  const out = await waitForImageResult(res, 'AI Art');
  return { status: true, style, strength: clampedStrength, gender: safeGender, ...out };
}

export async function runEnhance(photoPath: string) {
  const imageName = await uploadImageToStorage(photoPath, 'snap_single_enhance/upload/');
  const res = await signedPost('/snap/single/enhance/v2/', {
    image_name: imageName,
    nb: BUCKET,
  });
  const out = await waitForImageResult(res, 'Enhance');
  return { status: true, ...out };
}

export async function runEditChat(
  photoPath: string,
  prompt: string,
  styleName = '',
  model = '2'
) {
  const imageName = await uploadImageToStorage(photoPath);
  const body: Record<string, any> = {
    image_name: imageName,
    nb: BUCKET,
    model,
    prompt,
  };
  if (styleName) body.style_name = styleName;
  const res = await signedPost('/snap/chat/edit/v2/', body);
  const out = await waitForImageResult(res, 'Chat Edit');
  return { status: true, prompt, style_name: styleName || null, ...out };
}

export async function runRemoveObject(photoPath: string) {
  const imageName = await uploadImageToStorage(photoPath);
  const res = await signedPost('/snap/eraser/predict/v2/', {
    image_name: imageName,
    nb: BUCKET,
    project: 'snap',
  });
  const out = await waitForImageResult(res, 'Remove Object');
  return { status: true, ...out };
}

export async function runInpaint(photoPath: string, maskPath: string) {
  const imageName = await uploadImageToStorage(photoPath, 'snap_inpaint/upload/');
  const maskName = await uploadImageToStorage(maskPath, 'snap_inpaint/upload/');
  const res = await signedPost('/snap/inpaint/v2/', {
    image_name: imageName,
    nb: BUCKET,
    mask_name: maskName,
  });
  const out = await waitForImageResult(res, 'Inpaint');
  return { status: true, ...out };
}

export async function runRetake(photoPath: string, expression = 'Calm', count = 1) {
  const safeExpression = RETAKE_STYLES.includes(expression) ? expression : 'Calm';
  const imageName = await uploadImageToStorage(photoPath, 'snap_retake/upload/');
  const res = await signedPost('/snap/klein/retake/v2/', {
    image_name: imageName,
    nb: BUCKET,
    style_name: safeExpression,
    bs: Math.max(1, Math.min(4, Number(count) || 1)),
  });
  const out = await waitForImageResult(res, 'Retake');
  return { status: true, expression: safeExpression, ...out };
}

export async function startVideoStyle(
  photoPath: string,
  style = 'With Snowman',
  gender = 'female'
) {
  const safeGender = gender === 'male' ? 'male' : 'female';
  const androidId = crypto.randomBytes(8).toString('hex');
  await signedPost('/snap/score/query/v3/', { android_id: androidId }).catch(() => {});
  const imageName = await uploadImageToStorage(photoPath, 'snap_ai_video/upload/');
  const res = await signedPost('/snap/video_generation/v3/', {
    android_id: androidId,
    score_cost: 0,
    image_name: imageName,
    is_free: '1',
    buy_token: 'is_free',
    product_id: 'is_free',
    style_name: style,
    gender: safeGender,
    nb: BUCKET,
  });
  if (res?.response !== 'ok' || !res?.data?.task_id) {
    throw new Error('Video imeshindwa kuanza. Tafadhali jaribu tena baadaye.');
  }
  return {
    status: true,
    style,
    gender: safeGender,
    task_id: String(res.data.task_id),
  };
}

export async function startVideoCustom(photoPath: string, prompt: string) {
  const androidId = crypto.randomBytes(8).toString('hex');
  await signedPost('/snap/score/query/v3/', { android_id: androidId }).catch(() => {});
  const imageName = await uploadImageToStorage(photoPath, 'snap_ai_video/upload/');
  const res = await signedPost('/snap/cus/video_generation/v3/', {
    android_id: androidId,
    score_cost: 0,
    image_name: imageName,
    is_free: '1',
    buy_token: 'is_free',
    product_id: 'is_free',
    prompt,
    nb: BUCKET,
  });
  if (res?.response !== 'ok' || !res?.data?.task_id) {
    throw new Error('Video imeshindwa kuanza. Tafadhali jaribu tena baadaye.');
  }
  return {
    status: true,
    prompt,
    task_id: String(res.data.task_id),
  };
}

export async function queryVideoStatus(taskId: string) {
  const cleanId = String(taskId || '').trim();
  if (!cleanId) throw new Error('task_id inahitajika.');
  const res = await signedPost('/snap/query/video_generation/v2/', { task_id: cleanId });
  if (res?.response !== 'ok') {
    throw new Error('Imeshindwa kuangalia hali ya video kwa sasa.');
  }
  const state = res.data || {};
  const rawVideoUrl =
    state.video_url || state.url || state.download_url || state.result_url || '';
  const proxiedVideoUrl = rawVideoUrl
    ? encodeMediaToken(normalizeBucketUrl(String(rawVideoUrl)))
    : '';
  // Strip raw upstream URLs/paths so client only receives safe fields and opaque proxy URL
  return {
    status: state.status ?? true,
    task_id: cleanId,
    ...(typeof state.progress === 'number' ? { progress: state.progress } : {}),
    ...(state.file_id ? { file_id: String(state.file_id) } : {}),
    ...(proxiedVideoUrl ? { video_url: proxiedVideoUrl } : {}),
  };
}

/* ----------------------------- Multipart Parser ----------------------------- */

interface ParsedMultipart {
  fields: Record<string, string>;
  files: Record<string, { filePath: string; originalName: string; mimeType: string; size: number }>;
}

function readRawBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Faili ni kubwa mno. Kiwango cha juu ni 15MB kwa kila picha.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function parseMultipart(req: IncomingMessage): Promise<ParsedMultipart> {
  const contentType = String(req.headers['content-type'] || '');
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) {
    throw new Error('Ombi linapaswa kuwa multipart/form-data.');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const raw = await readRawBody(req, MAX_UPLOAD_BYTES * 2 + 1024 * 1024);
  const boundaryBuf = Buffer.from(`--${boundary}`);

  ensureUploadsDir();
  const result: ParsedMultipart = { fields: {}, files: {} };

  let start = raw.indexOf(boundaryBuf);
  while (start !== -1) {
    const nextStart = raw.indexOf(boundaryBuf, start + boundaryBuf.length);
    if (nextStart === -1) break;

    let part = raw.subarray(start + boundaryBuf.length, nextStart);
    if (part.length >= 2 && part[0] === 0x0d && part[1] === 0x0a) {
      part = part.subarray(2);
    }
    if (part.length >= 2 && part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) {
      part = part.subarray(0, part.length - 2);
    }

    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd !== -1) {
      const headerStr = part.subarray(0, headerEnd).toString('utf8');
      const bodyBuf = part.subarray(headerEnd + 4);

      const nameMatch = headerStr.match(/name="([^"]+)"/i);
      const filenameMatch = headerStr.match(/filename="([^"]*)"/i);
      const ctMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i);

      if (nameMatch) {
        const fieldName = nameMatch[1];
        if (filenameMatch && filenameMatch[1]) {
          const originalName = filenameMatch[1];
          const rawExt = path.extname(originalName).toLowerCase();
          const mimeType = (ctMatch?.[1] || 'image/jpeg').trim().toLowerCase();
          const inferredExt =
            ALLOWED_EXTENSIONS.has(rawExt)
              ? rawExt
              : mimeType.includes('png')
                ? '.png'
                : mimeType.includes('webp')
                  ? '.webp'
                  : '.jpg';

          if (!mimeType.startsWith('image/') && !ALLOWED_EXTENSIONS.has(rawExt)) {
            throw new Error('Aina ya faili haikubaliki. Pakia picha (JPG, PNG, WEBP).');
          }
          if (bodyBuf.length > MAX_UPLOAD_BYTES) {
            throw new Error('Picha ni kubwa mno. Kiwango cha juu ni 15MB.');
          }

          const tempFileName = `${crypto.randomUUID()}${inferredExt}`;
          const tempFilePath = path.join(UPLOADS_DIR, tempFileName);
          fs.writeFileSync(tempFilePath, bodyBuf);

          result.files[fieldName] = {
            filePath: tempFilePath,
            originalName,
            mimeType,
            size: bodyBuf.length,
          };
        } else {
          result.fields[fieldName] = bodyBuf.toString('utf8').trim();
        }
      }
    }

    start = nextStart;
  }

  return result;
}

/* ----------------------------- Middleware Registration ----------------------------- */

function setCorsHeaders(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  if (res.headersSent) return;
  res.statusCode = statusCode;
  setCorsHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

const AIMORPH_ROUTES = new Set([
  '/api/styles',
  '/api/video-styles',
  '/api/chat-presets',
  '/api/aimorph',
  '/api/enhance',
  '/api/edit-chat',
  '/api/remove-object',
  '/api/inpaint',
  '/api/retake',
  '/api/generate-video',
  '/api/generate-video-custom',
]);

export function createAiMorphMiddleware() {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url || '/';
    let pathname = '/';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, `http://${req.headers.host || 'localhost'}`);
      pathname = parsedUrl.pathname.replace(/\/+$/, '');
    } catch {
      return next();
    }

    const isMediaProxy = pathname === '/api/ai-media';
    const isQueryVideo = pathname.startsWith('/api/query-video/');
    if (!AIMORPH_ROUTES.has(pathname) && !isQueryVideo && !isMediaProxy) {
      return next();
    }

    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const filesToClean: string[] = [];

    try {
      // Opaque media proxy route (hides upstream storage origin & bucket name)
      if (req.method === 'GET' && isMediaProxy) {
        const token = parsedUrl.searchParams.get('t') || '';
        await pipeAiMedia(token, req.headers || {}, res);
        return;
      }

      // GET routes
      if (req.method === 'GET' && pathname === '/api/styles') {
        const data = await getStyles();
        return sendJson(res, 200, data);
      }

      if (req.method === 'GET' && pathname === '/api/video-styles') {
        const data = await getVideoStyles();
        return sendJson(res, 200, data);
      }

      if (req.method === 'GET' && pathname === '/api/chat-presets') {
        const data = await getChatPresets();
        return sendJson(res, 200, data);
      }

      if (req.method === 'GET' && isQueryVideo) {
        const taskId = decodeURIComponent(pathname.slice('/api/query-video/'.length));
        if (!taskId) {
          return sendJson(res, 400, { status: false, error: 'task_id inahitajika.' });
        }
        const data = await queryVideoStatus(taskId);
        return sendJson(res, 200, data);
      }

      // POST upload routes
      if (req.method === 'POST') {
        const parsed = await parseMultipart(req);
        for (const f of Object.values(parsed.files)) {
          filesToClean.push(f.filePath);
        }

        const primaryPhoto = parsed.files.photo || parsed.files.image || parsed.files.file;
        if (!primaryPhoto) {
          return sendJson(res, 400, {
            status: false,
            error: 'Tafadhali pakia picha kwanza.',
          });
        }

        if (pathname === '/api/aimorph') {
          const style = parsed.fields.style || '3d';
          const strength = Number(parsed.fields.strength || 50);
          const gender = parsed.fields.gender || 'female';
          const result = await runAiMorph(primaryPhoto.filePath, style, strength, gender);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/enhance') {
          const result = await runEnhance(primaryPhoto.filePath);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/edit-chat') {
          const prompt = (parsed.fields.prompt || '').trim();
          const styleName = (parsed.fields.style_name || parsed.fields.preset || '').trim();
          if (!prompt && !styleName) {
            return sendJson(res, 400, {
              status: false,
              error: 'Tafadhali andika maelekezo (prompt) au chagua preset.',
            });
          }
          const result = await runEditChat(
            primaryPhoto.filePath,
            prompt || styleName,
            styleName
          );
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/remove-object') {
          const result = await runRemoveObject(primaryPhoto.filePath);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/inpaint') {
          const maskFile = parsed.files.mask;
          if (!maskFile) {
            return sendJson(res, 400, {
              status: false,
              error: 'Tafadhali pakia picha ya mask pia.',
            });
          }
          const result = await runInpaint(primaryPhoto.filePath, maskFile.filePath);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/retake') {
          const expression = parsed.fields.expression || 'Calm';
          const result = await runRetake(primaryPhoto.filePath, expression, 1);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/generate-video') {
          const style = parsed.fields.style || 'With Snowman';
          const gender = parsed.fields.gender || 'female';
          const result = await startVideoStyle(primaryPhoto.filePath, style, gender);
          return sendJson(res, 200, result);
        }

        if (pathname === '/api/generate-video-custom') {
          const prompt = (parsed.fields.prompt || '').trim();
          if (!prompt) {
            return sendJson(res, 400, {
              status: false,
              error: 'Tafadhali andika prompt ya video.',
            });
          }
          const result = await startVideoCustom(primaryPhoto.filePath, prompt);
          return sendJson(res, 200, result);
        }
      }

      return sendJson(res, 405, { status: false, error: 'Method hairuhusiwi.' });
    } catch (err: any) {
      const message =
        err?.name === 'TimeoutError'
          ? 'Seva imechukua muda mrefu kujibu. Tafadhali jaribu tena.'
          : err?.message || 'Hitilafu imetokea wakati wa kuchakata ombi.';
      return sendJson(res, 500, { status: false, error: message });
    } finally {
      for (const filePath of filesToClean) {
        safeUnlink(filePath);
      }
    }
  };
}
