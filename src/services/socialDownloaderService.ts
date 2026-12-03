/**
 * Social Media Media Resolution Engine
 * Handles silent background resolution for TikTok, Instagram, Facebook,
 * YouTube, X/Twitter, and other social media video downloads.
 */

export interface MediaDownloadOption {
  id: string;
  label: string;
  quality: string;
  url: string;
  type: 'video' | 'audio' | 'image';
  size?: string;
  ext?: string;
}

export interface SocialDownloadResult {
  success: boolean;
  platform: string;
  title: string;
  thumbnail: string;
  author?: string;
  duration?: string;
  downloads: MediaDownloadOption[];
  previewVideoUrl?: string;
  error?: string;
}

const PRIMARY_API = 'https://api.ikyyxd.my.id/download/all-in-one';
const DAVID_CYRIL_BASE = 'https://apis.davidcyriltech.my.id';
const DAVID_CYRIL_KEY = 'dc_live_StN6vUfPUWD51DmXqxBu6tj7snF9Ni4O';

/**
 * Detect social platform from URL
 */
export function detectPlatform(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('tiktok.com') || lower.includes('douyin')) return 'TikTok';
  if (lower.includes('instagram.com') || lower.includes('instagr.am')) return 'Instagram';
  if (lower.includes('facebook.com') || lower.includes('fb.watch') || lower.includes('fb.me')) return 'Facebook';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'X (Twitter)';
  if (lower.includes('threads.net')) return 'Threads';
  if (lower.includes('pinterest.com') || lower.includes('pin.it')) return 'Pinterest';
  if (lower.includes('snapchat.com')) return 'Snapchat';
  if (lower.includes('reddit.com')) return 'Reddit';
  return 'Social Media';
}

/**
 * Format file sizes cleanly when APIs return byte counts
 */
function formatBytes(bytes?: number | string): string | undefined {
  if (bytes === undefined || bytes === null || bytes === '') return undefined;
  if (typeof bytes === 'string' && /[a-zA-Z]/.test(bytes)) return bytes;
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Normalize relative TikWM paths or broken legacy domains
 */
function normalizeMediaUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let u = rawUrl.trim();
  if (u.startsWith('/video/') || u.startsWith('/music/')) {
    u = `https://www.tikwm.com${u}`;
  }
  return u;
}

/**
 * Skip known broken proxy URLs that return Access Denied HTML pages
 */
function isKnownBrokenProxyUrl(u: string): boolean {
  return (
    u.includes('apis.davidcyril.name.ng/download/proxy') ||
    u.includes('apis.davidcyriltech.my.id/download/proxy')
  );
}

/**
 * Normalizes different API response formats into a standard SocialDownloadResult
 */
function normalizeApiResponse(data: any, originalUrl: string): SocialDownloadResult | null {
  if (!data) return null;

  // Extract root object (handle array responses like aiov2)
  const rawRoot = data.result || data.data || data;
  const root = Array.isArray(rawRoot) ? rawRoot[0] : rawRoot;
  if (!root || typeof root !== 'object') return null;

  const platform = root.source || root.platform || detectPlatform(originalUrl);
  const title =
    root.title ||
    root.caption ||
    root.desc ||
    root.description ||
    root.name ||
    `${platform} Video`;

  const rawThumb =
    root.thumbnail ||
    root.thumb ||
    root.cover ||
    root.origin_cover ||
    root.image ||
    root.poster ||
    root.preview ||
    root.avatar ||
    '';
  const thumbnail =
    typeof rawThumb === 'string' && rawThumb.startsWith('/')
      ? `https://www.tikwm.com${rawThumb}`
      : String(rawThumb || '');

  const author =
    (typeof root.author === 'string'
      ? root.author
      : root.author?.nickname || root.author?.unique_id || root.author?.name) ||
    root.creator ||
    root.user ||
    undefined;

  const duration = root.duration || root.time || undefined;

  const downloads: MediaDownloadOption[] = [];

  const pushOption = (opt: MediaDownloadOption) => {
    const clean = normalizeMediaUrl(opt.url);
    if (!clean || !clean.startsWith('http') || isKnownBrokenProxyUrl(clean)) return;
    if (downloads.some((d) => d.url === clean)) return;
    const defaultExt = opt.type === 'audio' ? 'mp3' : opt.type === 'image' ? 'jpg' : 'mp4';
    downloads.push({
      ...opt,
      url: clean,
      ext: opt.ext || defaultExt,
    });
  };

  // Format 1: Medias array (standard all-in-one response)
  if (Array.isArray(root.medias)) {
    root.medias.forEach((m: any, idx: number) => {
      if (m?.url) {
        const type = m.type === 'audio' ? 'audio' : m.type === 'image' ? 'image' : 'video';
        pushOption({
          id: `media_${idx}`,
          label: m.quality || m.resolution || (type === 'audio' ? 'MP3 Audio' : `Video Option ${idx + 1}`),
          quality: m.quality || m.resolution || (type === 'audio' ? 'Audio' : 'HD'),
          url: m.url,
          type,
          size: formatBytes(m.formattedSize || m.size),
          ext: m.extension || undefined,
        });
      }
    });
  }

  // Format 2: Direct download object (e.g. { hd, sd, audio, video })
  if (root.download && typeof root.download === 'object') {
    if (root.download.hd || root.download.high_quality) {
      pushOption({
        id: 'dl_hd',
        label: 'Video HD (No Watermark)',
        quality: '1080p / 720p HD',
        url: root.download.hd || root.download.high_quality,
        type: 'video',
        ext: 'mp4',
      });
    }
    if (root.download.sd || root.download.low_quality) {
      pushOption({
        id: 'dl_sd',
        label: 'Video SD (Standard)',
        quality: '480p SD',
        url: root.download.sd || root.download.low_quality,
        type: 'video',
        ext: 'mp4',
      });
    }
    if (root.download.audio || root.download.music || root.download.mp3) {
      pushOption({
        id: 'dl_audio',
        label: 'Audio (MP3)',
        quality: 'Original Sound',
        url: root.download.audio || root.download.music || root.download.mp3,
        type: 'audio',
        ext: 'mp3',
      });
    }
  }

  // Format 2a: Plural downloads object (e.g. Facebook: { hd: { quality, url }, sd: { quality, url } })
  if (root.downloads && typeof root.downloads === 'object') {
    if (Array.isArray(root.downloads)) {
      root.downloads.forEach((d: any, idx: number) => {
        if (d?.url) {
          pushOption({
            id: `dl_arr_${idx}`,
            label: d.label || d.quality || `Video Option ${idx + 1}`,
            quality: d.quality || 'HD',
            url: d.url,
            type: d.type === 'audio' ? 'audio' : 'video',
            size: formatBytes(d.size),
            ext: d.ext || (d.type === 'audio' ? 'mp3' : 'mp4'),
          });
        }
      });
    } else {
      const hdEntry = root.downloads.hd;
      const sdEntry = root.downloads.sd;
      const hdUrl = typeof hdEntry === 'string' ? hdEntry : hdEntry?.url;
      const sdUrl = typeof sdEntry === 'string' ? sdEntry : sdEntry?.url;

      if (hdUrl) {
        pushOption({
          id: 'dl_fb_hd',
          label: 'Video HD (720p / 1080p)',
          quality: hdEntry?.quality || 'HD',
          url: hdUrl,
          type: 'video',
          size: formatBytes(hdEntry?.size),
          ext: 'mp4',
        });
      }
      if (sdUrl) {
        pushOption({
          id: 'dl_fb_sd',
          label: 'Video SD (Fast Download)',
          quality: sdEntry?.quality || 'SD',
          url: sdUrl,
          type: 'video',
          size: formatBytes(sdEntry?.size),
          ext: 'mp4',
        });
      }
    }
  }

  // Format 2b: TikWM direct format (hdplay, play, wmplay)
  if (root.hdplay || root.play) {
    if (root.hdplay) {
      pushOption({
        id: 'dl_tik_hd',
        label: 'Video HD (No Watermark)',
        quality: '1080p / 720p HD',
        url: root.hdplay,
        type: 'video',
        size: formatBytes(root.hd_size),
        ext: 'mp4',
      });
    }
    if (root.play) {
      pushOption({
        id: 'dl_tik_sd',
        label: 'Video Standard (No Watermark)',
        quality: 'HD MP4',
        url: root.play,
        type: 'video',
        size: formatBytes(root.size),
        ext: 'mp4',
      });
    }
  }

  // Format 3: Direct video links in root (ytmp4 uses download_url, aiov2 uses video_download)
  const directCandidates = [
    root.download_url,
    root.video,
    root.video_url,
    root.video_download,
    root.url,
  ];
  for (const mainUrl of directCandidates) {
    if (typeof mainUrl === 'string' && mainUrl.startsWith('http') && !isKnownBrokenProxyUrl(mainUrl)) {
      const isAudio = root.type === 'audio' || root.format === 'mp3';
      pushOption({
        id: 'dl_primary',
        label: isAudio ? 'Download Audio (MP3)' : `Direct Video Download${root.quality ? ` (${root.quality})` : ''}`,
        quality: root.quality || (isAudio ? 'MP3 Audio' : 'Original HD'),
        url: mainUrl,
        type: isAudio ? 'audio' : 'video',
        ext: root.format || (isAudio ? 'mp3' : 'mp4'),
      });
      break;
    }
  }

  // Format 4: Audio link
  const audioUrl = root.music || root.audio || root.music_url || root.music_info?.play;
  if (audioUrl && typeof audioUrl === 'string') {
    pushOption({
      id: 'dl_music',
      label: 'Download Audio (MP3)',
      quality: 'MP3 Audio',
      url: audioUrl,
      type: 'audio',
      ext: 'mp3',
    });
  }

  // Format 5: Array of image slides (e.g. TikTok / Instagram photo carousel)
  if (Array.isArray(root.images)) {
    root.images.forEach((imgUrl: string, idx: number) => {
      if (typeof imgUrl === 'string' && imgUrl.startsWith('http')) {
        pushOption({
          id: `img_${idx}`,
          label: `Photo Slide ${idx + 1}`,
          quality: 'HD Image',
          url: imgUrl,
          type: 'image',
          ext: 'jpg',
        });
      }
    });
  }

  if (downloads.length === 0) {
    return null;
  }

  const previewVideoUrl = downloads.find((d) => d.type === 'video')?.url || undefined;

  return {
    success: true,
    platform,
    title: String(title),
    thumbnail,
    author: author ? String(author) : undefined,
    duration: duration ? String(duration) : undefined,
    downloads,
    previewVideoUrl,
  };
}

/**
 * Primary Download Resolver
 * Attempts internal proxy first, then platform-specific & fallback APIs
 */
export async function resolveSocialMediaDownload(url: string): Promise<SocialDownloadResult> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) {
    return {
      success: false,
      platform: 'Unknown',
      title: '',
      thumbnail: '',
      downloads: [],
      error: 'Tafadhali weka link ya video unayotaka kupakua.',
    };
  }

  try {
    new URL(cleanUrl);
  } catch (e) {
    return {
      success: false,
      platform: 'Unknown',
      title: '',
      thumbnail: '',
      downloads: [],
      error: 'Link uliyoweka siyo sahihi. Tafadhali weka link kamili inayoanza na https://',
    };
  }

  const platform = detectPlatform(cleanUrl);

  // Step 1: Query server-side proxy route (/api/downloader)
  try {
    const proxyRes = await fetch(`/api/downloader?url=${encodeURIComponent(cleanUrl)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json, text/plain, */*',
      },
    });

    if (proxyRes.ok) {
      const text = await proxyRes.text();
      if (text && !text.trim().startsWith('<')) {
        try {
          const parsed = JSON.parse(text);
          const normalized = normalizeApiResponse(parsed, cleanUrl);
          if (normalized) {
            return normalized;
          }
        } catch (e) {
          // ignore parse error
        }
      }
    }
  } catch (e) {
    // Proxy unavailable, continue to client fallbacks
  }

  // Step 2: Platform-specific direct fallbacks (works even on static/production builds)
  const fallbackEndpoints: string[] = [];

  if (platform === 'TikTok') {
    fallbackEndpoints.push(`https://www.tikwm.com/api/?url=${encodeURIComponent(cleanUrl)}&hd=1`);
  } else if (platform === 'Facebook') {
    fallbackEndpoints.push(`${DAVID_CYRIL_BASE}/facebook?url=${encodeURIComponent(cleanUrl)}`);
  } else if (platform === 'YouTube') {
    fallbackEndpoints.push(`${DAVID_CYRIL_BASE}/download/ytmp4?url=${encodeURIComponent(cleanUrl)}`);
    fallbackEndpoints.push(`${DAVID_CYRIL_BASE}/download/ytmp3?url=${encodeURIComponent(cleanUrl)}`);
  } else if (platform === 'Instagram') {
    fallbackEndpoints.push(`${DAVID_CYRIL_BASE}/instagram?url=${encodeURIComponent(cleanUrl)}`);
  }

  fallbackEndpoints.push(`${PRIMARY_API}?url=${encodeURIComponent(cleanUrl)}`);
  fallbackEndpoints.push(`${DAVID_CYRIL_BASE}/download/aio?url=${encodeURIComponent(cleanUrl)}`);

  for (const endpoint of fallbackEndpoints) {
    try {
      const fbRes = await fetch(endpoint, {
        method: 'GET',
        headers: endpoint.includes('davidcyril')
          ? {
              'X-API-Key': DAVID_CYRIL_KEY,
              Accept: 'application/json, text/plain, */*',
            }
          : {
              Accept: 'application/json, text/plain, */*',
            },
      });

      if (fbRes.ok) {
        const text = await fbRes.text();
        if (text && !text.trim().startsWith('<')) {
          const parsed = JSON.parse(text);
          if (
            parsed &&
            (parsed.code === 0 ||
              parsed.status === true ||
              parsed.success === true ||
              parsed.result ||
              parsed.data)
          ) {
            const normalized = normalizeApiResponse(parsed, cleanUrl);
            if (normalized) {
              return normalized;
            }
          }
        }
      }
    } catch (e) {
      // try next fallback
    }
  }

  return {
    success: false,
    platform,
    title: '',
    thumbnail: '',
    downloads: [],
    error: 'Imeshindwa kupata faili la video kutoka kwenye link hii. Tafadhali hakikisha akaunti na post ni ya wazi (Public) na ujaribu tena.',
  };
}
