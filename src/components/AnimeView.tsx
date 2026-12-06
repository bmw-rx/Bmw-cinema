import React, { useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';
import {
  Sparkles,
  Search,
  Play,
  Star,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Tv,
  Film,
  Server,
  AlertCircle,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import {
  AnimeItem,
  AnimeDetail,
  AnimeEpisode,
  AnimeServerOption,
  AnimePlayback,
  fetchAnimeCatalog,
  fetchAnimeDetail,
  fetchAnimeWatch,
  fetchAnimeDownload,
} from '../api/anime';

const ANIME_GENRES = [
  '',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Supernatural',
];

export const AnimeView: React.FC = () => {
  // Catalog state
  const [items, setItems] = useState<AnimeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Selected Anime Detail + Player state
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [detail, setDetail] = useState<AnimeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [activeEpisode, setActiveEpisode] = useState<AnimeEpisode | null>(null);
  const [servers, setServers] = useState<AnimeServerOption[]>([]);
  const [playback, setPlayback] = useState<AnimePlayback | null>(null);
  const [streamLoading, setStreamLoading] = useState(false);

  // Download state
  const [downloading, setDownloading] = useState(false);
  const [downloadToast, setDownloadToast] = useState<{ ok: boolean; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const playerSectionRef = useRef<HTMLDivElement | null>(null);

  // Load Anime Catalog
  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAnimeCatalog({
          q: searchQuery.trim(),
          page,
          genre: selectedGenre || undefined,
          status: selectedStatus || undefined,
        });
        if (!active) return;
        setItems(res.items || []);
        setTotalPages(Math.max(1, res.pages || 1));
        setTotalCount(res.total || 0);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Unable to load anime catalog.');
      } finally {
        if (active) setLoading(false);
      }
    }

    const timer = setTimeout(loadCatalog, searchQuery ? 350 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedGenre, selectedStatus, page]);

  // Attach HLS.js if mode === 'hls'
  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    const videoEl = videoRef.current;
    if (!videoEl || !playback?.ok || playback.mode !== 'hls' || !playback.mediaUrl) {
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hls.loadSource(playback.mediaUrl);
      hls.attachMedia(videoEl);
      hlsRef.current = hls;
    } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = playback.mediaUrl;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [playback?.mode, playback?.mediaUrl, playback?.ok]);

  const loadEpisodeStream = async (slug: string, ep: AnimeEpisode, sid?: string) => {
    setActiveEpisode(ep);
    setStreamLoading(true);
    setDownloadToast(null);
    try {
      const res = await fetchAnimeWatch(slug, ep.token, sid);
      setServers(res.servers || []);
      setPlayback(res.playback);
    } catch {
      setServers([]);
      setPlayback({
        ok: false,
        mode: 'unavailable',
        serverId: '',
        serverLabel: '',
        quality: '',
        message: 'Unable to load stream for this episode right now.',
      });
    } finally {
      setStreamLoading(false);
    }
  };

  const handleOpenAnime = async (item: AnimeItem) => {
    setSelectedSlug(item.slug);
    setDetail(null);
    setDetailLoading(true);
    setDetailError(null);
    setActiveEpisode(null);
    setServers([]);
    setPlayback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const d = await fetchAnimeDetail(item.slug);
      setDetail(d);
      if (d.episodes && d.episodes.length > 0) {
        await loadEpisodeStream(d.slug, d.episodes[0]);
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Unable to load anime details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSelectEpisode = async (ep: AnimeEpisode) => {
    if (!detail) return;
    await loadEpisodeStream(detail.slug, ep);
    playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectServer = async (srv: AnimeServerOption) => {
    if (!detail || !activeEpisode) return;
    await loadEpisodeStream(detail.slug, activeEpisode, srv.id);
  };

  const handleDownloadEpisode = async () => {
    if (!detail || !activeEpisode) return;
    const preferredSid =
      playback?.serverId ||
      servers.find((s) => s.can_download)?.id ||
      servers[0]?.id ||
      '';
    if (!preferredSid) {
      setDownloadToast({ ok: false, text: 'No download stream available for this episode.' });
      return;
    }

    setDownloading(true);
    setDownloadToast(null);
    try {
      const res = await fetchAnimeDownload(detail.slug, activeEpisode.token, preferredSid, detail.title);
      if (res.ready && res.downloadUrl) {
        const a = document.createElement('a');
        a.href = res.downloadUrl;
        a.download = res.filename || 'episode.mp4';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setDownloadToast({ ok: true, text: `Downloading ${res.filename}...` });
      } else {
        setDownloadToast({
          ok: false,
          text: res.message || 'Direct download not ready for this server. Try switching stream quality.',
        });
      }
    } catch {
      setDownloadToast({ ok: false, text: 'Download request failed. Try another server.' });
    } finally {
      setDownloading(false);
    }
  };

  // ==================== DETAIL & PLAYER VIEW ====================
  if (selectedSlug) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] text-white pt-6 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <button
          onClick={() => {
            setSelectedSlug(null);
            setDetail(null);
            setPlayback(null);
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-400 hover:text-[#ff6b35] transition-colors mb-6 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Anime Catalog</span>
        </button>

        {detailLoading && !detail ? (
          <div className="py-28 flex flex-col items-center justify-center">
            <div className="w-12 h-12 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-gray-400 text-sm">Loading anime episodes...</p>
          </div>
        ) : detailError || !detail ? (
          <div className="py-20 text-center space-y-4">
            <AlertCircle className="w-12 h-12 text-[#ff6b35] mx-auto" />
            <p className="text-gray-300 text-sm">{detailError || 'Anime not found.'}</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Anime Hero Info */}
            <div className="relative rounded-2xl overflow-hidden bg-[#141414] border border-[#262626] p-5 sm:p-8">
              {detail.banner && (
                <div className="absolute inset-0 opacity-20 pointer-events-none">
                  <img
                    src={detail.banner}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover blur-sm"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/80 to-transparent" />
                </div>
              )}

              <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-3 flex justify-center">
                  <div className="w-44 sm:w-52 md:w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#1a1a1a] border border-[#262626] shadow-2xl">
                    {detail.poster ? (
                      <img
                        src={detail.poster}
                        alt={detail.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600">
                        <Film className="w-10 h-10" />
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-9 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.type && (
                      <span className="px-2.5 py-0.5 rounded bg-[#ff6b35] text-black text-xs font-black uppercase">
                        {detail.type}
                      </span>
                    )}
                    {detail.status && (
                      <span className="px-2.5 py-0.5 rounded bg-[#1f1f1f] border border-[#333] text-gray-200 text-xs font-semibold">
                        {detail.status}
                      </span>
                    )}
                    {detail.year && (
                      <span className="text-xs text-gray-400 font-medium">{detail.year}</span>
                    )}
                    {detail.rating !== undefined && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#ff6b35]">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {detail.rating} / 10
                      </span>
                    )}
                    <span className="text-xs text-gray-400">
                      · {detail.total_episodes || detail.episode_count || 0} Episodes
                    </span>
                  </div>

                  <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                    {detail.title}
                  </h1>

                  {detail.genres && detail.genres.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {detail.genres.map((g) => (
                        <span
                          key={g}
                          className="px-2.5 py-1 rounded-lg bg-[#1a1a1a] border border-[#262626] text-xs text-gray-300"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  {detail.sinopsis && (
                    <p className="text-xs sm:text-sm text-gray-300 leading-relaxed max-w-3xl">
                      {detail.sinopsis}
                    </p>
                  )}

                  {detail.info && Object.keys(detail.info).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                      {Object.entries(detail.info)
                        .slice(0, 4)
                        .map(([k, v]) => (
                          <div key={k} className="bg-[#1a1a1a]/80 border border-[#262626] rounded-lg p-2.5">
                            <div className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                              {k}
                            </div>
                            <div className="text-xs font-semibold text-white mt-0.5 truncate">{v}</div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Stream Player Card */}
            <div
              ref={playerSectionRef}
              className="bg-[#141414] border border-[#262626] rounded-2xl overflow-hidden shadow-2xl"
            >
              <div className="p-4 sm:p-5 border-b border-[#262626] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-[#ff6b35]" />
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white">
                      {detail.title}{' '}
                      {activeEpisode && (
                        <span className="text-[#ff6b35]">· {activeEpisode.label}</span>
                      )}
                    </h2>
                    {playback?.ok && (
                      <p className="text-xs text-gray-400">
                        Active Stream: {playback.serverLabel}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadEpisode}
                    disabled={downloading || !activeEpisode}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#ff6b35] hover:bg-[#ff8354] disabled:opacity-50 text-black font-bold text-xs transition-all cursor-pointer"
                  >
                    {downloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{downloading ? 'Preparing...' : 'Download Episode'}</span>
                  </button>
                </div>
              </div>

              {/* Video Area */}
              <div className="relative aspect-video w-full bg-black flex items-center justify-center">
                {streamLoading ? (
                  <div className="flex flex-col items-center gap-3 text-center p-6">
                    <Loader2 className="w-10 h-10 text-[#ff6b35] animate-spin" />
                    <p className="text-xs sm:text-sm text-gray-300">
                      Connecting to high-speed anime stream server...
                    </p>
                  </div>
                ) : playback?.ok && playback.mode === 'video' && playback.mediaUrl ? (
                  <video
                    key={playback.mediaUrl}
                    ref={videoRef}
                    src={playback.mediaUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full bg-black"
                  />
                ) : playback?.ok && playback.mode === 'hls' && playback.mediaUrl ? (
                  <video
                    key={playback.mediaUrl}
                    ref={videoRef}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full bg-black"
                  />
                ) : playback?.ok && playback.mode === 'iframe' && playback.iframeUrl ? (
                  <iframe
                    key={playback.iframeUrl}
                    src={playback.iframeUrl}
                    title={`${detail.title} ${activeEpisode?.label || ''}`}
                    allowFullScreen
                    referrerPolicy="no-referrer"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="text-center p-8 max-w-md space-y-3">
                    <Tv className="w-12 h-12 text-gray-500 mx-auto" />
                    <p className="text-sm text-gray-300 font-medium">
                      {playback?.message || 'Select an episode below to start streaming.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Server Switcher & Toast */}
              <div className="p-4 bg-[#121212] border-t border-[#262626] space-y-3">
                {downloadToast && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                      downloadToast.ok
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {downloadToast.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{downloadToast.text}</span>
                  </div>
                )}

                {servers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 mr-1">
                      <Server className="w-3.5 h-3.5 text-[#ff6b35]" />
                      Servers:
                    </span>
                    {servers.map((srv) => {
                      const isActive = playback?.serverId === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => handleSelectServer(srv)}
                          disabled={streamLoading}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#ff6b35] text-black border-[#ff6b35]'
                              : 'bg-[#1a1a1a] text-gray-300 border-[#2d2d2d] hover:border-[#ff6b35]/60 hover:text-white'
                          }`}
                        >
                          {srv.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Episodes Grid */}
            <div className="bg-[#141414] border border-[#262626] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#ff6b35]" />
                  <span>Episodes ({detail.episodes.length})</span>
                </h3>
              </div>

              {detail.episodes.length === 0 ? (
                <p className="text-sm text-gray-400">No episodes listed yet.</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2.5">
                  {detail.episodes.map((ep) => {
                    const isCurrent = activeEpisode?.token === ep.token;
                    return (
                      <button
                        key={ep.token}
                        type="button"
                        onClick={() => handleSelectEpisode(ep)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isCurrent
                            ? 'bg-[#ff6b35] text-black border-[#ff6b35] shadow-[0_0_15px_rgba(255,107,53,0.35)]'
                            : 'bg-[#1a1a1a] text-gray-200 border-[#262626] hover:border-[#ff6b35]/60 hover:text-[#ff6b35]'
                        }`}
                        title={ep.title || ep.label}
                      >
                        <Play className="w-3 h-3 fill-current shrink-0" />
                        <span className="truncate">{ep.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== CATALOG BROWSE VIEW ====================
  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pt-8 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-[#ff6b35] text-xs font-bold uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>BMW CINEMA ANIME</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            Anime Hub
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Stream and download popular anime series and movies in HD.
          </p>
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2 p-1 bg-[#141414] border border-[#262626] rounded-xl self-start md:self-auto">
          {[
            { value: '', label: 'All' },
            { value: 'ongoing', label: 'Ongoing' },
            { value: 'tamat', label: 'Completed' },
          ].map((st) => (
            <button
              key={st.label}
              type="button"
              onClick={() => {
                setSelectedStatus(st.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                selectedStatus === st.value
                  ? 'bg-[#ff6b35] text-black shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search anime (e.g., Attack on Titan, Solo Leveling, Naruto, Demon Slayer)..."
          className="w-full bg-[#141414] text-white pl-10 pr-4 py-3 rounded-xl border border-[#262626] focus:border-[#ff6b35] focus:outline-none text-sm placeholder:text-gray-500 shadow-md"
        />
      </div>

      {/* Genre Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
        {ANIME_GENRES.map((genre) => {
          const isSelected = selectedGenre === genre;
          return (
            <button
              key={genre || 'all'}
              type="button"
              onClick={() => {
                setSelectedGenre(genre);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#ff6b35] text-black border-[#ff6b35]'
                  : 'bg-[#141414] text-gray-300 border-[#262626] hover:border-[#ff6b35]/60 hover:text-white'
              }`}
            >
              {genre || 'All Genres'}
            </button>
          );
        })}
      </div>

      {/* Catalog Grid */}
      {loading ? (
        <div className="py-24 text-center">
          <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-400 text-sm">Loading anime catalog...</p>
        </div>
      ) : error ? (
        <div className="py-16 text-center text-[#ff6b35] text-sm">{error}</div>
      ) : items.length === 0 ? (
        <div className="py-20 text-center text-gray-400 text-sm">
          No anime matched your search or filter.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-4 md:gap-5">
            {items.map((anime) => {
              const epBadge = anime.episodes ? `${anime.episodes} EP` : anime.format || 'ANIME';
              const scoreText = anime.score ? String(anime.score) : 'HD';

              return (
                <div
                  key={anime.slug}
                  onClick={() => handleOpenAnime(anime)}
                  className="group relative bg-[#1a1a1a] rounded-xl overflow-hidden cursor-pointer transition-all duration-300 hover:scale-105 hover:z-20 hover:shadow-[0_12px_30px_rgba(0,0,0,0.8),0_0_20px_rgba(255,107,53,0.25)] flex flex-col"
                >
                  {/* 2:3 Poster */}
                  <div className="relative aspect-[2/3] w-full bg-[#141414] overflow-hidden">
                    {anime.poster ? (
                      <img
                        src={anime.poster}
                        alt={anime.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600">
                        <Film className="w-8 h-8" />
                      </div>
                    )}

                    <div className="absolute top-2.5 left-2.5 px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-black/75 backdrop-blur-md text-[#ff6b35] rounded border border-[#ff6b35]/30">
                      {epBadge}
                    </div>

                    {anime.format && (
                      <div className="absolute top-2.5 right-2.5 px-1.5 py-0.5 text-[10px] font-bold uppercase bg-black/75 text-gray-200 rounded">
                        {anime.format}
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3 z-10">
                      <button
                        type="button"
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-black bg-[#ff6b35] hover:bg-[#ff8354] rounded-lg shadow-md transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Watch Anime</span>
                      </button>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="p-3 flex flex-col flex-grow justify-between bg-[#1a1a1a]">
                    <h3
                      title={anime.title}
                      className="text-white text-sm font-semibold tracking-normal line-clamp-1 group-hover:text-[#ff6b35] transition-colors"
                    >
                      {anime.title}
                    </h3>

                    <div className="flex items-center justify-between mt-1.5 text-xs text-gray-400">
                      <span>{anime.year || anime.status || 'Anime'}</span>
                      <div className="flex items-center gap-1 text-[#ff6b35] font-medium">
                        <Star className="w-3.5 h-3.5 fill-current text-[#ff6b35]" />
                        <span className="text-white text-xs">{scoreText}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141414] border border-[#262626] text-xs font-semibold text-gray-300 hover:border-[#ff6b35] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <span className="text-xs text-gray-400 font-medium px-2">
                Page <strong className="text-white">{page}</strong> of{' '}
                <strong className="text-white">{totalPages}</strong>
                {totalCount > 0 ? ` (${totalCount} titles)` : ''}
              </span>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141414] border border-[#262626] text-xs font-semibold text-gray-300 hover:border-[#ff6b35] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
