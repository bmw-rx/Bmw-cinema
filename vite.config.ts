import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  searchAnimeCatalog,
  getAnimeDetail,
  watchAnimeEpisode,
  getAnimeDownloadUrl,
  pipeAnimeMedia,
  pipeAnimeImage,
} from './server/animeEngine';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'logo.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/?v=2',
          name: 'BMW CINEMA - Movies & Series',
          short_name: 'BMWCinema',
          description: 'The premier movie streaming and download platform featuring 4K & HD titles, live football scores, and ultra-fast direct downloads.',
          theme_color: '#0d0d0d',
          background_color: '#0d0d0d',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png?v=2',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/image\.tmdb\.org\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'tmdb-images-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'social-downloader-proxy',
        configureServer(server) {
          const registerMiddlewares = (middlewares: any) => {
            middlewares.use('/api/downloader', async (req: any, res: any) => {
              try {
                const urlObj = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
                const targetUrl = urlObj.searchParams.get('url');
                if (!targetUrl) {
                  res.statusCode = 400;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ success: false, error: 'URL parameter is required' }));
                  return;
                }

                const lowerTarget = targetUrl.toLowerCase();
                const dcHeaders = {
                  'X-API-Key': 'dc_live_StN6vUfPUWD51DmXqxBu6tj7snF9Ni4O',
                  Accept: 'application/json, text/plain, */*',
                };

                // 1. TikTok: Use TikWM HD first (reliable real MP4 streams)
                if (lowerTarget.includes('tiktok.com') || lowerTarget.includes('douyin')) {
                  try {
                    const tikRes = await fetch(
                      `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}&hd=1`
                    );
                    const tikText = await tikRes.text();
                    if (tikText && !tikText.trim().startsWith('<')) {
                      const tikData = JSON.parse(tikText);
                      if (tikData.code === 0 && tikData.data) {
                        res.statusCode = 200;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(tikText);
                        return;
                      }
                    }
                  } catch (e) {
                    // fall through
                  }
                }

                // 2. Facebook: Use David Cyril Facebook endpoint (returns downloads.hd / downloads.sd)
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
                        res.statusCode = 200;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(fbText);
                        return;
                      }
                    }
                  } catch (e) {
                    // fall through
                  }
                }

                // 3. YouTube: Use David Cyril ytmp4 endpoint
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
                        res.statusCode = 200;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(ytText);
                        return;
                      }
                    }
                  } catch (e) {
                    // fall through
                  }
                }

                // 4. Instagram: Use David Cyril Instagram endpoint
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
                        res.statusCode = 200;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(igText);
                        return;
                      }
                    }
                  } catch (e) {
                    // fall through
                  }
                }

                // 5. Try primary requested all-in-one API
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
                      res.statusCode = 200;
                      res.setHeader('Content-Type', 'application/json');
                      res.end(text);
                      return;
                    }
                  }
                } catch (e) {
                  // fall through
                }

                // 6. Try David Cyril aio fallback
                const fallbackApi = `https://apis.davidcyriltech.my.id/download/aio?url=${encodeURIComponent(targetUrl)}`;
                const fbRes = await fetch(fallbackApi, { headers: dcHeaders });
                const fbText = await fbRes.text();
                res.statusCode = fbRes.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(fbText);
              } catch (err: any) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: false, error: err?.message || 'Proxy error' }));
              }
            });

            // 4. Force-download attachment stream proxy with real media validation
            middlewares.use('/api/download-file', async (req: any, res: any) => {
              try {
                const urlObj = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
                const targetUrl = urlObj.searchParams.get('url');
                let filename = urlObj.searchParams.get('filename') || 'video.mp4';
                filename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
                if (!filename.includes('.')) {
                  filename += '.mp4';
                }

                if (!targetUrl) {
                  res.statusCode = 400;
                  res.end('Missing url parameter');
                  return;
                }

                const lowerUrl = targetUrl.toLowerCase();
                let referer = '';
                if (lowerUrl.includes('tiktok') || lowerUrl.includes('tikwm')) {
                  referer = 'https://www.tiktok.com/';
                } else if (lowerUrl.includes('instagram') || lowerUrl.includes('cdninstagram')) {
                  referer = 'https://www.instagram.com/';
                } else if (lowerUrl.includes('fbcdn') || lowerUrl.includes('facebook') || lowerUrl.includes('snapcdn')) {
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
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Upstream media unavailable' }));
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
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Upstream returned HTML instead of media' }));
                  return;
                }

                // Read the first chunk to ensure upstream did not return HTML masquerading as video/mp4
                const reader = remoteRes.body.getReader();
                const firstRead = await reader.read();
                const firstChunk = firstRead.value;

                if (!firstChunk || firstChunk.length === 0) {
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Empty media stream' }));
                  return;
                }

                const headSnippet = Buffer.from(firstChunk.slice(0, 96)).toString('utf8').trimStart().toLowerCase();
                if (
                  headSnippet.startsWith('<!doctype') ||
                  headSnippet.startsWith('<html') ||
                  headSnippet.startsWith('<head') ||
                  headSnippet.startsWith('{')
                ) {
                  try {
                    await reader.cancel();
                  } catch {}
                  res.statusCode = 502;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: 'Upstream blocked media access' }));
                  return;
                }

                // Determine accurate MIME type matching extension so mobile OS saves a real Video/Audio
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
              } catch (err: any) {
                res.statusCode = 500;
                res.end('Download proxy error');
              }
            });
            // 5. Server-side Football data proxy (hides upstream source from client)
            middlewares.use('/api/sports', async (req: any, res: any) => {
              try {
                const reqUrl = req.url || '/';
                const upstreamBase = 'https://live-novascore.officialhectormanuel.workers.dev/api';
                const targetUrl = `${upstreamBase}${reqUrl.startsWith('/') ? reqUrl : `/${reqUrl}`}`;

                const upstreamRes = await fetch(targetUrl, {
                  method: 'GET',
                  headers: { Accept: 'application/json' },
                });

                const text = await upstreamRes.text();
                res.statusCode = upstreamRes.status;
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Cache-Control', 'no-store');
                res.end(text);
              } catch (err: any) {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ ok: false, error: 'Unable to reach sports data service' }));
              }
            });
            // 6. Server-side Anime catalog, stream, and media proxy (keeps upstream private)
            middlewares.use('/api/anime', async (req: any, res: any) => {
              try {
                const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
                const subPath = urlObj.pathname.replace(/^\/+/, '');

                if (subPath === 'img') {
                  const t = urlObj.searchParams.get('t') || '';
                  await pipeAnimeImage(t, res);
                  return;
                }

                if (subPath === 'media') {
                  const slug = urlObj.searchParams.get('slug') || '';
                  const ep = urlObj.searchParams.get('ep') || '';
                  const sid = urlObj.searchParams.get('sid') || '';
                  const asDownload = urlObj.searchParams.get('download') === '1';
                  const fn = urlObj.searchParams.get('fn') || undefined;
                  await pipeAnimeMedia(slug, ep, sid, req.headers || {}, res, asDownload, fn);
                  return;
                }

                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Cache-Control', 'no-store');

                if (subPath === 'catalog') {
                  const data = await searchAnimeCatalog({
                    q: urlObj.searchParams.get('q') || '',
                    page: Number(urlObj.searchParams.get('page') || 1),
                    genre: urlObj.searchParams.get('genre') || undefined,
                    status: urlObj.searchParams.get('status') || undefined,
                    format: urlObj.searchParams.get('format') || undefined,
                    sort: urlObj.searchParams.get('sort') || undefined,
                  });
                  res.statusCode = 200;
                  res.end(JSON.stringify(data));
                  return;
                }

                if (subPath === 'detail') {
                  const slug = urlObj.searchParams.get('slug') || '';
                  const data = await getAnimeDetail(slug);
                  res.statusCode = 200;
                  res.end(JSON.stringify(data));
                  return;
                }

                if (subPath === 'watch') {
                  const slug = urlObj.searchParams.get('slug') || '';
                  const ep = urlObj.searchParams.get('ep') || '1';
                  const sid = urlObj.searchParams.get('sid') || undefined;
                  const data = await watchAnimeEpisode(slug, ep, sid);
                  res.statusCode = 200;
                  res.end(JSON.stringify(data));
                  return;
                }

                if (subPath === 'download') {
                  const slug = urlObj.searchParams.get('slug') || '';
                  const ep = urlObj.searchParams.get('ep') || '1';
                  const sid = urlObj.searchParams.get('sid') || '';
                  const title = urlObj.searchParams.get('title') || undefined;
                  const data = await getAnimeDownloadUrl(slug, ep, sid, title);
                  res.statusCode = 200;
                  res.end(JSON.stringify(data));
                  return;
                }

                res.statusCode = 404;
                res.end(JSON.stringify({ error: 'Unknown anime route' }));
              } catch (err: any) {
                res.statusCode = 502;
                if (!res.headersSent) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify({ error: 'Anime service temporarily unavailable' }));
              }
            });
          };

          registerMiddlewares(server.middlewares);
        },
        configurePreviewServer(server) {
          server.middlewares.use('/api/anime', async (req: any, res: any) => {
            try {
              const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
              const subPath = urlObj.pathname.replace(/^\/+/, '');
              if (subPath === 'img') {
                await pipeAnimeImage(urlObj.searchParams.get('t') || '', res);
                return;
              }
              if (subPath === 'media') {
                await pipeAnimeMedia(
                  urlObj.searchParams.get('slug') || '',
                  urlObj.searchParams.get('ep') || '',
                  urlObj.searchParams.get('sid') || '',
                  req.headers || {},
                  res,
                  urlObj.searchParams.get('download') === '1',
                  urlObj.searchParams.get('fn') || undefined
                );
                return;
              }
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Cache-Control', 'no-store');
              if (subPath === 'catalog') {
                res.statusCode = 200;
                res.end(
                  JSON.stringify(
                    await searchAnimeCatalog({
                      q: urlObj.searchParams.get('q') || '',
                      page: Number(urlObj.searchParams.get('page') || 1),
                      genre: urlObj.searchParams.get('genre') || undefined,
                      status: urlObj.searchParams.get('status') || undefined,
                      format: urlObj.searchParams.get('format') || undefined,
                      sort: urlObj.searchParams.get('sort') || undefined,
                    })
                  )
                );
                return;
              }
              if (subPath === 'detail') {
                res.statusCode = 200;
                res.end(JSON.stringify(await getAnimeDetail(urlObj.searchParams.get('slug') || '')));
                return;
              }
              if (subPath === 'watch') {
                res.statusCode = 200;
                res.end(
                  JSON.stringify(
                    await watchAnimeEpisode(
                      urlObj.searchParams.get('slug') || '',
                      urlObj.searchParams.get('ep') || '1',
                      urlObj.searchParams.get('sid') || undefined
                    )
                  )
                );
                return;
              }
              if (subPath === 'download') {
                res.statusCode = 200;
                res.end(
                  JSON.stringify(
                    await getAnimeDownloadUrl(
                      urlObj.searchParams.get('slug') || '',
                      urlObj.searchParams.get('ep') || '1',
                      urlObj.searchParams.get('sid') || '',
                      urlObj.searchParams.get('title') || undefined
                    )
                  )
                );
                return;
              }
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Unknown anime route' }));
            } catch {
              res.statusCode = 502;
              if (!res.headersSent) res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Anime service temporarily unavailable' }));
            }
          });
          server.middlewares.use('/api/sports', async (req: any, res: any) => {
            try {
              const reqUrl = req.url || '/';
              const upstreamBase = 'https://live-novascore.officialhectormanuel.workers.dev/api';
              const targetUrl = `${upstreamBase}${reqUrl.startsWith('/') ? reqUrl : `/${reqUrl}`}`;
              const upstreamRes = await fetch(targetUrl, {
                method: 'GET',
                headers: { Accept: 'application/json' },
              });
              const text = await upstreamRes.text();
              res.statusCode = upstreamRes.status;
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Cache-Control', 'no-store');
              res.end(text);
            } catch {
              res.statusCode = 502;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: 'Unable to reach sports data service' }));
            }
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          movies: path.resolve(__dirname, 'movies.html'),
          movie: path.resolve(__dirname, 'movie.html'),
          tvshows: path.resolve(__dirname, 'tvshows.html'),
          search: path.resolve(__dirname, 'search.html'),
          football: path.resolve(__dirname, 'football.html'),
          downloader: path.resolve(__dirname, 'downloader.html'),
          channel: path.resolve(__dirname, 'channel.html'),
          auth: path.resolve(__dirname, 'auth.html'),
          admin: path.resolve(__dirname, 'admin.html'),
          anime: path.resolve(__dirname, 'anime.html'),
          whatsappbot: path.resolve(__dirname, 'whatsapp-bot.html'),
          whatsappbotDirect: path.resolve(__dirname, 'whatsappbot.html'),
          adult: path.resolve(__dirname, 'adult.html'),
          apps: path.resolve(__dirname, 'apps.html'),
        },
      },
    },
  };
});
