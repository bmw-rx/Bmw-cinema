import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAiMorphMiddleware } from './server/aiMorphEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // 0. CORS & health check (supports single-service and separate frontend/backend on Render)
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: true,
      ok: true,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // 1. Social media downloader lookup proxy
  app.use('/api/downloader', async (req, res) => {
    try {
      const urlObj = new URL(req.originalUrl || req.url || '', `http://${req.headers.host || 'localhost'}`);
      const targetUrl = urlObj.searchParams.get('url');
      if (!targetUrl) {
        res.status(400).json({ success: false, error: 'URL parameter is required' });
        return;
      }

      const lowerTarget = targetUrl.toLowerCase();
      const dcApiKey =
        process.env.DAVID_CYRIL_API_KEY || 'dc_live_StN6vUfPUWD51DmXqxBu6tj7snF9Ni4O';
      const dcHeaders = {
        'X-API-Key': dcApiKey,
        Accept: 'application/json, text/plain, */*',
      };

      // TikTok
      if (lowerTarget.includes('tiktok.com') || lowerTarget.includes('douyin')) {
        try {
          const tikRes = await fetch(
            `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}&hd=1`
          );
          const tikText = await tikRes.text();
          if (tikText && !tikText.trim().startsWith('<')) {
            const tikData = JSON.parse(tikText);
            if (tikData.code === 0 && tikData.data) {
              res.status(200).type('application/json').send(tikText);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // Facebook
      if (
        lowerTarget.includes('facebook.com') ||
        lowerTarget.includes('fb.watch') ||
        lowerTarget.includes('fb.me')
      ) {
        try {
          const fbRes = await fetch(
            `https://apis.davidcyriltech.my.id/facebook?url=${encodeURIComponent(targetUrl)}`,
            { headers: dcHeaders }
          );
          const fbText = await fbRes.text();
          if (fbRes.ok && fbText && !fbText.trim().startsWith('<')) {
            const fbData = JSON.parse(fbText);
            if (fbData.success && fbData.result) {
              res.status(200).type('application/json').send(fbText);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // YouTube
      if (lowerTarget.includes('youtube.com') || lowerTarget.includes('youtu.be')) {
        try {
          const ytRes = await fetch(
            `https://apis.davidcyriltech.my.id/download/ytmp4?url=${encodeURIComponent(targetUrl)}`,
            { headers: dcHeaders }
          );
          const ytText = await ytRes.text();
          if (ytRes.ok && ytText && !ytText.trim().startsWith('<')) {
            const ytData = JSON.parse(ytText);
            if (ytData.success && ytData.result?.download_url) {
              res.status(200).type('application/json').send(ytText);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // Instagram
      if (lowerTarget.includes('instagram.com') || lowerTarget.includes('instagr.am')) {
        try {
          const igRes = await fetch(
            `https://apis.davidcyriltech.my.id/instagram?url=${encodeURIComponent(targetUrl)}`,
            { headers: dcHeaders }
          );
          const igText = await igRes.text();
          if (igRes.ok && igText && !igText.trim().startsWith('<')) {
            const igData = JSON.parse(igText);
            if (igData.success && igData.result) {
              res.status(200).type('application/json').send(igText);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // Primary all-in-one API
      try {
        const primaryApi = `https://api.ikyyxd.my.id/download/all-in-one?url=${encodeURIComponent(targetUrl)}`;
        const apiRes = await fetch(primaryApi, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'application/json, text/plain, */*',
          },
        });
        const text = await apiRes.text();
        if (apiRes.ok && text && !text.trim().startsWith('<')) {
          const data = JSON.parse(text);
          if (data.status !== false && !String(data.error || '').includes('Blocked')) {
            res.status(200).type('application/json').send(text);
            return;
          }
        }
      } catch {
        // fall through
      }

      // Fallback all-in-one API
      const fallbackApi = `https://apis.davidcyriltech.my.id/download/aio?url=${encodeURIComponent(targetUrl)}`;
      const fbRes = await fetch(fallbackApi, { headers: dcHeaders });
      const fbText = await fbRes.text();
      res.status(fbRes.status).type('application/json').send(fbText);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Proxy error' });
    }
  });

  // 2. Force-download attachment stream proxy with media validation
  app.use('/api/download-file', async (req, res) => {
    try {
      const urlObj = new URL(req.originalUrl || req.url || '', `http://${req.headers.host || 'localhost'}`);
      const targetUrl = urlObj.searchParams.get('url');
      let filename = urlObj.searchParams.get('filename') || 'video.mp4';
      filename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      if (!filename.includes('.')) {
        filename += '.mp4';
      }

      if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
        res.status(400).send('Invalid url parameter');
        return;
      }

      const lowerUrl = targetUrl.toLowerCase();
      let referer = '';
      if (lowerUrl.includes('tiktok') || lowerUrl.includes('tikwm')) {
        referer = 'https://www.tiktok.com/';
      } else if (lowerUrl.includes('instagram') || lowerUrl.includes('cdninstagram')) {
        referer = 'https://www.instagram.com/';
      } else if (
        lowerUrl.includes('fbcdn') ||
        lowerUrl.includes('facebook') ||
        lowerUrl.includes('snapcdn')
      ) {
        referer = 'https://www.facebook.com/';
      }

      const fetchHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: '*/*',
      };
      if (referer) {
        fetchHeaders['Referer'] = referer;
      }

      const isHeadProbe = req.method === 'HEAD';
      if (isHeadProbe) {
        fetchHeaders['Range'] = 'bytes=0-1023';
      }

      const remoteRes = await fetch(targetUrl, {
        method: 'GET',
        headers: fetchHeaders,
        redirect: 'follow',
      });

      if (!remoteRes.ok || !remoteRes.body) {
        res.status(502).json({ error: 'Upstream media unavailable' });
        return;
      }

      const rawContentType = (remoteRes.headers.get('content-type') || '').toLowerCase();
      if (
        rawContentType.includes('text/html') ||
        rawContentType.includes('application/json') ||
        rawContentType.includes('text/plain')
      ) {
        try {
          await remoteRes.body.cancel();
        } catch {}
        res.status(502).json({ error: 'Upstream returned HTML instead of media' });
        return;
      }

      const reader = remoteRes.body.getReader();
      const firstRead = await reader.read();
      const firstChunk = firstRead.value;

      if (!firstChunk || firstChunk.length === 0) {
        res.status(502).json({ error: 'Empty media stream' });
        return;
      }

      const headSnippet = Buffer.from(firstChunk.slice(0, 96))
        .toString('utf8')
        .trimStart()
        .toLowerCase();
      if (
        headSnippet.startsWith('<!doctype') ||
        headSnippet.startsWith('<html') ||
        headSnippet.startsWith('<head') ||
        headSnippet.startsWith('{')
      ) {
        try {
          await reader.cancel();
        } catch {}
        res.status(502).json({ error: 'Upstream blocked media access' });
        return;
      }

      const lowerFile = filename.toLowerCase();
      let finalContentType = rawContentType;
      if (
        !finalContentType ||
        finalContentType.includes('octet-stream') ||
        finalContentType.includes('binary')
      ) {
        if (lowerFile.endsWith('.mp3') || lowerFile.endsWith('.m4a')) {
          finalContentType = 'audio/mpeg';
        } else if (lowerFile.endsWith('.jpg') || lowerFile.endsWith('.jpeg')) {
          finalContentType = 'image/jpeg';
        } else if (lowerFile.endsWith('.png')) {
          finalContentType = 'image/png';
        } else if (lowerFile.endsWith('.webp')) {
          finalContentType = 'image/webp';
        } else {
          finalContentType = 'video/mp4';
        }
      }

      const contentLength = remoteRes.headers.get('content-length');
      res.statusCode = 200;
      res.setHeader('X-Download-Proxy', '1');
      res.setHeader('Content-Type', finalContentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (!isHeadProbe && contentLength) {
        res.setHeader('Content-Length', contentLength);
      }

      if (isHeadProbe) {
        try {
          await reader.cancel();
        } catch {}
        res.end();
        return;
      }

      res.write(Buffer.from(firstChunk));
      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              const ok = res.write(Buffer.from(value));
              if (!ok) {
                await new Promise<void>((resolve) => res.once('drain', resolve));
              }
            }
          }
        } catch {
          // ignore stream close errors
        } finally {
          res.end();
        }
      };
      pump();
    } catch {
      res.status(500).send('Download proxy error');
    }
  });

  // 3. Football data proxy (hides upstream source from client)
  app.use('/api/sports', async (req, res) => {
    try {
      const reqUrl = req.url || '/';
      const upstreamBase = 'https://live-novascore.officialhectormanuel.workers.dev/api';
      const targetUrl = `${upstreamBase}${reqUrl.startsWith('/') ? reqUrl : `/${reqUrl}`}`;

      const upstreamRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      const text = await upstreamRes.text();
      res.status(upstreamRes.status);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.send(text);
    } catch {
      res.status(502).json({ ok: false, error: 'Unable to reach sports data service' });
    }
  });

  // 4. AI Studio backend endpoints (raw stream middleware — mounted before any body parser)
  app.use(createAiMorphMiddleware());

  // 4b. AI Humanize / ZeroGPT proxy (strictly server-side; hides upstream source and strips metadata)
  const BLOCKED_META_KEYS = new Set([
    'creator',
    'author',
    'powered_by',
    'poweredby',
    'source',
    'endpoint',
    'api',
    'api_url',
    'website',
    'owner',
    'dev',
    'developer',
    'contact',
  ]);

  const sanitizePublicPayload = (value: unknown): unknown => {
    if (typeof value === 'string') {
      if (/ikyyxd|davidcyril|officialhectormanuel|hardstone|snapai/i.test(value)) {
        return '';
      }
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => sanitizePublicPayload(item));
    }
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (BLOCKED_META_KEYS.has(k.toLowerCase())) continue;
        const cleanVal = sanitizePublicPayload(v);
        if (cleanVal !== undefined) out[k] = cleanVal;
      }
      return out;
    }
    return value;
  };

  const handleHumanizeRequest = async (rawText: unknown, res: express.Response) => {
    try {
      const q = String(rawText || '').trim();
      if (!q) {
        res.status(400).json({ status: false, error: 'Tafadhali weka maandishi kwanza.' });
        return;
      }
      if (q.length > 10000) {
        res
          .status(400)
          .json({ status: false, error: 'Maandishi ni marefu mno (kiwango cha juu herufi 10,000).' });
        return;
      }

      const upstreamRes = await fetch(
        `https://api.ikyyxd.my.id/ai/zerogpt?q=${encodeURIComponent(q)}`,
        {
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'application/json, text/plain, */*',
          },
          signal: AbortSignal.timeout(30000),
        }
      );

      const text = await upstreamRes.text();
      if (!text || text.trim().startsWith('<')) {
        res.status(502).json({
          status: false,
          error: 'Huduma ya ukaguzi wa maandishi haijibu inavyotakiwa kwa sasa. Jaribu tena baadaye.',
        });
        return;
      }

      let rawJson: any;
      try {
        rawJson = JSON.parse(text);
      } catch {
        res.status(200).json({
          status: true,
          query: q,
          data: { result: sanitizePublicPayload(text.trim()) },
        });
        return;
      }

      const rawErr = String(rawJson?.error || rawJson?.message || '');
      if (
        !upstreamRes.ok ||
        rawJson?.status === false ||
        rawJson?.success === false ||
        /blocked|forbidden|rate.?limit/i.test(rawErr)
      ) {
        res.status(502).json({
          status: false,
          error:
            'Huduma ya AI Humanize / ZeroGPT haipatikani kwa sasa kutoka kwenye seva hii. Tafadhali jaribu tena baadaye.',
        });
        return;
      }

      const payload = rawJson?.data ?? rawJson?.result ?? rawJson;
      const cleanData =
        typeof payload === 'string'
          ? { result: sanitizePublicPayload(payload) }
          : sanitizePublicPayload(payload);

      res.status(200).json({
        status: true,
        query: q,
        data: cleanData,
      });
    } catch (err: any) {
      const msg =
        err?.name === 'TimeoutError'
          ? 'Seva imechukua muda mrefu kujibu. Tafadhali jaribu tena.'
          : 'Imeshindwa kufikia huduma ya AI Humanize kwa sasa.';
      res.status(502).json({ status: false, error: msg });
    }
  };

  app.get('/api/humanize', (req, res) => {
    void handleHumanizeRequest(req.query.q, res);
  });

  app.post('/api/humanize', express.json({ limit: '1mb' }), (req, res) => {
    void handleHumanizeRequest(req.body?.q ?? req.body?.text, res);
  });

  // 5. Strict JSON 404 for any unmatched /api/* route (never fall through to HTML 200)
  app.use('/api', (_req, res) => {
    res.status(404).json({ status: false, error: 'Huduma ya API haipatikani.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));

    // Resolve clean multi-page routes (e.g. /ai -> dist/ai.html, /movies -> dist/movies.html)
    app.get('*', (req, res) => {
      const cleanPath = (req.path || '/').replace(/^\/+|\/+$/g, '');
      if (cleanPath && /^[a-zA-Z0-9_-]+$/.test(cleanPath)) {
        const candidateHtml = path.join(distDir, `${cleanPath}.html`);
        if (fs.existsSync(candidateHtml)) {
          res.sendFile(candidateHtml);
          return;
        }
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BMW Cinema server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
