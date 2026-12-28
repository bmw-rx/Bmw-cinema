import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Search,
  RefreshCw,
  Film,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Smartphone,
  Eye,
  Play,
  Pause,
  Sliders,
  Volume2,
  VolumeX,
  Repeat,
  Share2,
  CheckCircle2,
  Layers,
  ArrowDownToLine,
  Info,
  ShieldCheck,
  ShoppingBag,
  Video,
  X,
  Phone,
  FileText,
  Package,
  LogIn,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  PremiumAppItem,
  getPremiumApps,
  incrementAppDownload,
} from '../services/premiumAppService';
import {
  AdultVideoItem,
  fetchAdultVideos,
  incrementAdultVideoViews,
} from '../services/adultService';
import {
  StoreItem,
  StoreOrder,
  STORE_ORDER_STATUS_LABELS,
  getStoreItems,
  placeStoreOrder,
  getMyStoreOrders,
  getVideoEmbedInfo,
} from '../services/storeService';
import { loginWithGoogle, subscribeToAuth, formatAuthError } from '../services/auth';

export const AppPremiumView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'all' | 'apps' | 'videos' | 'store'>('all');

  // Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Store State
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeSearch, setStoreSearch] = useState('');
  const [storeCategoryFilter, setStoreCategoryFilter] = useState('all');
  const [previewStoreVideoItem, setPreviewStoreVideoItem] = useState<StoreItem | null>(null);
  const [orderItem, setOrderItem] = useState<StoreItem | null>(null);
  const [orderPhone, setOrderPhone] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [orderName, setOrderName] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [myOrders, setMyOrders] = useState<StoreOrder[]>([]);
  const [loadingMyOrders, setLoadingMyOrders] = useState(false);
  const [copiedStoreItemId, setCopiedStoreItemId] = useState<string | null>(null);
  const [highlightedStoreItemId, setHighlightedStoreItemId] = useState<string | null>(null);

  // Apps State
  const [apps, setApps] = useState<PremiumAppItem[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [appSearch, setAppSearch] = useState('');
  const [downloadingAppId, setDownloadingAppId] = useState<string | null>(null);
  const [copiedAppId, setCopiedAppId] = useState<string | null>(null);

  // Videos State
  const [videos, setVideos] = useState<AdultVideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [videoSearch, setVideoSearch] = useState('');
  const [activeVideo, setActiveVideo] = useState<AdultVideoItem | null>(null);
  const [activeEpisodeIndex, setActiveEpisodeIndex] = useState<number>(0);
  const [copiedVideoId, setCopiedVideoId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Video Stream Player Controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [videoFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [showSettings, setShowSettings] = useState(false);
  const [volume, setVolume] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Sync player stream settings to video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
    }
  }, [playbackSpeed, volume, isMuted, activeVideo, activeEpisodeIndex]);

  // Load Premium Apps
  const loadApps = async () => {
    setLoadingApps(true);
    try {
      const list = await getPremiumApps();
      setApps(list);
    } catch (e) {
      console.error('Error fetching apps:', e);
    } finally {
      setLoadingApps(false);
    }
  };

  // Load Videos
  const loadVideos = async (query = '') => {
    setLoadingVideos(true);
    try {
      const res = await fetchAdultVideos(query);
      if (res.success) {
        setVideos(res.videos);
        return res.videos;
      }
    } catch (e) {
      console.error('Error fetching videos:', e);
    } finally {
      setLoadingVideos(false);
    }
    return [] as AdultVideoItem[];
  };

  // Load Store Items
  const loadStoreItems = async () => {
    setLoadingStore(true);
    try {
      const list = await getStoreItems();
      setStoreItems(list);
    } catch (e) {
      console.error('Error fetching store items:', e);
    } finally {
      setLoadingStore(false);
    }
  };

  // Load Current User's Store Orders
  const loadMyOrders = async (uid: string) => {
    if (!uid) {
      setMyOrders([]);
      return;
    }
    setLoadingMyOrders(true);
    try {
      const list = await getMyStoreOrders(uid);
      setMyOrders(list);
    } catch (e) {
      console.error('Error fetching my orders:', e);
    } finally {
      setLoadingMyOrders(false);
    }
  };

  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setCurrentUser(user);
      if (user) {
        setOrderName((prev) => prev || user.displayName || user.email?.split('@')[0] || '');
      } else {
        setMyOrders([]);
        setShowMyOrders(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    loadApps();

    const params = new URLSearchParams(window.location.search);
    const videoParam = params.get('v') || params.get('video');
    const epParam = params.get('ep');
    const appParam = params.get('app') || params.get('appId');
    const tabParam = params.get('tab') || params.get('category');
    const itemParam = params.get('item') || params.get('itemId');

    if (tabParam === 'store' || itemParam) {
      setActiveSection('store');
    }

    loadStoreItems().then(() => {
      if (itemParam) {
        setHighlightedStoreItemId(itemParam);
        setTimeout(() => {
          const el = document.getElementById(`store-item-${itemParam}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 250);
        setTimeout(() => setHighlightedStoreItemId(null), 5000);
      }
    });

    loadVideos().then((loadedVideos) => {
      if (videoParam) {
        setActiveSection('videos');
        const matched = loadedVideos.find((v) => v.id === videoParam);
        if (matched) {
          const parsedEp = epParam ? Math.max(0, (parseInt(epParam, 10) || 1) - 1) : 0;
          const maxEp = matched.episodes && matched.episodes.length > 0 ? matched.episodes.length - 1 : 0;
          setActiveEpisodeIndex(Math.min(parsedEp, maxEp));
          setActiveVideo(matched);
          incrementAdultVideoViews(matched.id);
        }
      } else if (appParam) {
        setActiveSection('apps');
        setAppSearch(appParam);
      }
    });
  }, []);

  // Share Store Product
  const handleShareStoreItem = async (item: StoreItem) => {
    const shareUrl = `${window.location.origin}/adult.html?tab=store&item=${encodeURIComponent(item.id)}`;
    const pricePart = item.price ? ` - ${item.price}` : '';
    const shareData = {
      title: `${item.title}${pricePart} | BMW CINEMA Store`,
      text: `${item.title}${pricePart}\n${item.description || ''}\nAgiza sasa kwenye BMW Cinema Store:`,
      url: shareUrl,
    };

    if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
      try {
        await navigator.share(shareData);
        setShareToast(`Bidhaa "${item.title}" imeshirikiwa!`);
        setTimeout(() => setShareToast(null), 3000);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedStoreItemId(item.id);
      setShareToast(`Link ya "${item.title}" imenakiliwa! Share popote.`);
      setTimeout(() => {
        setCopiedStoreItemId(null);
        setShareToast(null);
      }, 3000);
    } catch {
      setShareToast(`Link: ${shareUrl}`);
      setTimeout(() => setShareToast(null), 4000);
    }
  };

  // Store Categories & Filtering
  const storeCategories = Array.from(
    new Set(storeItems.map((i) => i.category || 'General').filter(Boolean))
  );
  const filteredStoreItems = storeItems.filter((item) => {
    const matchesCat =
      storeCategoryFilter === 'all' || (item.category || 'General') === storeCategoryFilter;
    if (!matchesCat) return false;
    if (!storeSearch.trim()) return true;
    const q = storeSearch.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.category && item.category.toLowerCase().includes(q)) ||
      (item.price && item.price.toLowerCase().includes(q))
    );
  });

  const handleOpenOrderModal = (item: StoreItem) => {
    setOrderItem(item);
    setOrderError(null);
    setOrderSuccess(null);
    setOrderNote('');
    if (currentUser && !orderName) {
      setOrderName(currentUser.displayName || currentUser.email?.split('@')[0] || '');
    }
  };

  const handleQuickGoogleSignIn = async () => {
    setAuthLoading(true);
    setOrderError(null);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      setOrderError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderItem) return;
    if (!currentUser) {
      setOrderError('Tafadhali jisajili au ingia kwenye akaunti yako kwanza.');
      return;
    }

    setSubmittingOrder(true);
    setOrderError(null);
    setOrderSuccess(null);
    try {
      const created = await placeStoreOrder({
        item: orderItem,
        phone: orderPhone,
        note: orderNote,
        customerName: orderName,
      });
      setOrderSuccess(`Oda yako ya "${created.itemTitle}" imetumwa! Admin atawasiliana nawe kupitia ${created.phone}.`);
      setShareToast(`Oda imepokelewa: ${created.itemTitle}`);
      setTimeout(() => setShareToast(null), 4000);
      setOrderNote('');
      if (currentUser) {
        loadMyOrders(currentUser.uid);
      }
      setTimeout(() => {
        setOrderItem(null);
        setOrderSuccess(null);
      }, 1800);
    } catch (err: any) {
      setOrderError(err?.message || 'Imeshindwa kutuma oda. Tafadhali jaribu tena.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Filtered Apps
  const filteredApps = apps.filter((app) => {
    if (!appSearch.trim()) return true;
    const q = appSearch.toLowerCase();
    return (
      app.id.toLowerCase() === q ||
      app.name.toLowerCase().includes(q) ||
      app.description.toLowerCase().includes(q) ||
      (app.category && app.category.toLowerCase().includes(q))
    );
  });

  // Filtered Videos
  const filteredVideos = videos.filter((v) => {
    if (!videoSearch.trim()) return true;
    const q = videoSearch.toLowerCase();
    return v.title.toLowerCase().includes(q);
  });

  // Handle App Download Click
  const handleDownloadApp = async (app: PremiumAppItem) => {
    setDownloadingAppId(app.id);
    incrementAppDownload(app.id);

    // Update state download count locally
    setApps((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, downloadsCount: (a.downloadsCount || 0) + 1 } : a))
    );

    // Open direct download link safely
    const link = document.createElement('a');
    link.href = app.downloadUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.download = `${app.name.replace(/[^a-zA-Z0-9]/g, '_')}.apk`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => {
      setDownloadingAppId(null);
    }, 2000);
  };

  // Share App via Native Web Share or Clipboard
  const handleShareApp = async (app: PremiumAppItem) => {
    const origin = window.location.origin;
    const shareUrl = `${origin}/adult.html?app=${encodeURIComponent(app.name)}`;
    const shareData = {
      title: `${app.name} - App Premium | BMW CINEMA`,
      text: `Download ${app.name} (${app.version || 'VIP Mod'}) free on BMW CINEMA App Premium:`,
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        setShareToast(`App "${app.name}" shared successfully!`);
        setTimeout(() => setShareToast(null), 3000);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedAppId(app.id);
      setShareToast(`Link for "${app.name}" copied! Share anywhere: ${shareUrl}`);
      setTimeout(() => {
        setCopiedAppId(null);
        setShareToast(null);
      }, 3500);
    } catch (e) {
      // ignore
    }
  };

  // Share App Premium Page
  const handleSharePage = async () => {
    const shareUrl = `${window.location.origin}/adult.html`;
    const shareData = {
      title: 'App Premium - BMW CINEMA',
      text: 'Download verified VIP Android & iOS APK applications and unlocked mods free on BMW CINEMA App Premium:',
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        setShareToast('App Premium page shared successfully!');
        setTimeout(() => setShareToast(null), 3000);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareToast('App Premium link copied!');
      setTimeout(() => setShareToast(null), 3000);
    } catch (e) {
      // ignore
    }
  };

  // Copy App link
  const handleCopyAppLink = async (app: PremiumAppItem) => {
    try {
      await navigator.clipboard.writeText(app.downloadUrl);
      setCopiedAppId(app.id);
      setShareToast(`Download link for "${app.name}" copied!`);
      setTimeout(() => {
        setCopiedAppId(null);
        setShareToast(null);
      }, 2500);
    } catch (e) {
      // ignore
    }
  };

  // Handle Play Video
  const handlePlayVideo = (video: AdultVideoItem) => {
    setActiveEpisodeIndex(0);
    setActiveVideo(video);
    incrementAdultVideoViews(video.id);
    setVideos((prev) =>
      prev.map((v) => (v.id === video.id ? { ...v, views: (Number(v.views) || 0) + 1 } : v))
    );
    setTimeout(() => {
      const playerEl = document.getElementById('exclusive-video-player');
      if (playerEl) {
        playerEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  };

  // Share Protected Website Video Player Link (never reveals raw uploaded URL)
  const handleCopyVideoLink = async (video: AdultVideoItem, episodeIdx?: number) => {
    const epQuery =
      episodeIdx !== undefined && video.episodes && video.episodes.length > 1
        ? `&ep=${episodeIdx + 1}`
        : '';
    const shareUrl = `${window.location.origin}/adult.html?v=${encodeURIComponent(video.id)}${epQuery}`;
    const shareData = {
      title: `${video.title} - BMW CINEMA`,
      text: `Watch "${video.title}" on BMW CINEMA:`,
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        setShareToast(`Video "${video.title}" shared!`);
        setTimeout(() => setShareToast(null), 3000);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedVideoId(video.id);
      setShareToast(`Video link copied! Share anywhere: ${shareUrl}`);
      setTimeout(() => {
        setCopiedVideoId(null);
        setShareToast(null);
      }, 3500);
    } catch (e) {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-zinc-800/80 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-[#ff6b35]/20 border border-amber-500/30 text-amber-400 text-xs font-black uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>VIP Unlocked Hub</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight flex items-center gap-3 flex-wrap">
            <span>App Premium</span>
            <span className="text-xs sm:text-sm font-bold px-2.5 py-1 rounded-lg bg-[#ff6b35] text-black uppercase tracking-wider">
              Official
            </span>
            <button
              type="button"
              onClick={handleSharePage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800/90 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-bold transition cursor-pointer border border-zinc-700/80 shadow-sm"
              title="Share App Premium Catalog"
            >
              <Share2 className="w-3.5 h-3.5 text-[#ff6b35] hover:text-black transition" />
              <span>Share Hub</span>
            </button>
          </h1>
          <p className="text-gray-400 text-xs sm:text-sm mt-2 max-w-2xl leading-relaxed">
            Download verified VIP Android and iOS APK applications, unlocked mods, ad-free streaming engines, and access exclusive video streams in full 4K HD.
          </p>
        </div>

        {/* Navigation Selector */}
        <div className="flex flex-wrap items-center gap-1.5 bg-[#141416] p-1.5 rounded-2xl border border-zinc-800 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('all')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeSection === 'all'
                ? 'bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] text-black shadow-lg shadow-[#ff6b35]/20'
                : 'text-gray-400 hover:text-white hover:bg-zinc-800/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('apps')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeSection === 'apps'
                ? 'bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] text-black shadow-lg shadow-[#ff6b35]/20'
                : 'text-gray-400 hover:text-white hover:bg-zinc-800/60'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Apps ({apps.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('videos')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeSection === 'videos'
                ? 'bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] text-black shadow-lg shadow-[#ff6b35]/20'
                : 'text-gray-400 hover:text-white hover:bg-zinc-800/60'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Videos ({videos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('store');
              loadStoreItems();
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeSection === 'store'
                ? 'bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] text-black shadow-lg shadow-[#ff6b35]/20'
                : 'text-gray-400 hover:text-white hover:bg-zinc-800/60'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Store ({storeItems.length})</span>
          </button>
        </div>
      </div>

      {/* Share Toast */}
      {shareToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-zinc-900 border border-[#ff6b35]/50 text-white shadow-2xl flex items-center gap-3 animate-slide-up max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="text-xs font-medium text-gray-200">{shareToast}</p>
        </div>
      )}

      {/* SECTION 1: PREMIUM APPS */}
      {(activeSection === 'all' || activeSection === 'apps') && (
        <div className="space-y-6">
          {/* Search & Stats Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#141416] border border-zinc-800 rounded-2xl p-4">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search apps by name, category, or mod..."
                className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
              />
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
              <div className="text-xs text-gray-400 font-medium flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>100% Virus-Free & Safe Downloads</span>
              </div>
              <button
                type="button"
                onClick={loadApps}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
                title="Refresh Apps"
              >
                <RefreshCw className={`w-4 h-4 ${loadingApps ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Loading Indicator */}
          {loadingApps ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-xs text-gray-400 font-medium">Loading Premium Apps Catalog...</p>
            </div>
          ) : filteredApps.length === 0 ? (
            <div className="py-20 text-center bg-[#141416] border border-zinc-800 rounded-3xl p-8">
              <Smartphone className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white">No Apps Found</h3>
              <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                No premium apps match your current search criteria. Try a different keyword.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredApps.map((app) => (
                <div
                  key={app.id}
                  className="bg-[#141416] border border-zinc-800 hover:border-[#ff6b35]/60 rounded-3xl p-5 sm:p-6 transition-all duration-300 hover:shadow-2xl hover:shadow-[#ff6b35]/10 flex flex-col justify-between group"
                >
                  <div className="space-y-4">
                    {/* App Header & Icon */}
                    <div className="flex items-start gap-4">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-black border border-zinc-700/80 shrink-0 shadow-lg relative group-hover:scale-105 transition-transform">
                        {app.icon ? (
                          <img
                            src={app.icon}
                            alt={app.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-500">
                            <Smartphone className="w-8 h-8" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                            {app.badge || 'PRO'}
                          </span>
                          {app.version && (
                            <span className="text-[10px] font-mono text-gray-400 bg-zinc-800/80 px-2 py-0.5 rounded-md">
                              {app.version}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white mt-1 group-hover:text-[#ff6b35] transition-colors truncate">
                          {app.name}
                        </h3>
                        <p className="text-[11px] text-gray-400 font-medium">
                          {app.category || 'Utility'} {app.size ? `• ${app.size}` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Short Description */}
                    <p className="text-xs text-gray-300 leading-relaxed line-clamp-3">
                      {app.description}
                    </p>
                  </div>

                  {/* App Footer / Actions */}
                  <div className="pt-5 mt-5 border-t border-zinc-800/80 flex items-center justify-between gap-3">
                    <div className="text-[11px] text-gray-400 font-mono flex items-center gap-1.5">
                      <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{app.downloadsCount?.toLocaleString() || 0} Downloads</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Share App Button */}
                      <button
                        type="button"
                        onClick={() => handleShareApp(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-bold transition cursor-pointer border border-zinc-700/60 hover:border-[#ff6b35] shadow-sm"
                        title={`Share ${app.name}`}
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#ff6b35] group-hover:text-black transition" />
                        <span>Share</span>
                      </button>

                      {/* Copy Download URL */}
                      <button
                        type="button"
                        onClick={() => handleCopyAppLink(app)}
                        className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer border border-zinc-700/60"
                        title="Copy Direct Download Link"
                      >
                        {copiedAppId === app.id ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      {/* Download App Button */}
                      <button
                        type="button"
                        onClick={() => handleDownloadApp(app)}
                        disabled={downloadingAppId === app.id}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-[#ff6b35]/20 hover:scale-105 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {downloadingAppId === app.id ? (
                          <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: EXCLUSIVE VIDEOS (Movie-sized compact cards) */}
      {(activeSection === 'all' || activeSection === 'videos') && (
        <div className="space-y-6 pt-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Film className="w-5 h-5 text-[#ff6b35]" />
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                Exclusive Videos
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-xs font-bold text-[#ff6b35]">
                {filteredVideos.length}
              </span>
            </div>
          </div>

          {/* Active Video Player Modal / Sticky Box */}
          {activeVideo && (() => {
            const episodesList =
              activeVideo.episodes && activeVideo.episodes.length > 0 ? activeVideo.episodes : null;
            const currentEpisode = episodesList
              ? episodesList[activeEpisodeIndex] || episodesList[0]
              : null;
            const currentVideoUrl = currentEpisode?.videoUrl || activeVideo.downloadUrl;

            return (
              <div
                id="exclusive-video-player"
                className="bg-[#141416] border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl p-4 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-xs font-black uppercase tracking-wider text-red-400">
                      Now Playing
                    </span>
                    {currentEpisode && episodesList && (
                      <span className="px-2 py-0.5 rounded-md bg-[#ff6b35]/15 border border-[#ff6b35]/30 text-[#ff6b35] text-[11px] font-bold">
                        {currentEpisode.title || `Episode ${activeEpisodeIndex + 1}`} of {episodesList.length}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 text-xs font-bold transition cursor-pointer"
                  >
                    Close Player
                  </button>
                </div>

                {/* Video Player */}
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-zinc-800">
                  <video
                    ref={videoRef}
                    src={currentVideoUrl}
                    poster={activeVideo.thumbnail}
                    controls
                    autoPlay
                    loop={isLooping}
                    onEnded={() => {
                      if (!isLooping && episodesList && activeEpisodeIndex < episodesList.length - 1) {
                        setActiveEpisodeIndex((prev) => prev + 1);
                      }
                    }}
                    className={`w-full h-full ${videoFit === 'cover' ? 'object-cover' : 'object-contain'}`}
                  />
                </div>

                {/* Episodes Selector */}
                {episodesList && (
                  <div className="bg-[#0d0d0d] border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#ff6b35]" />
                        <span>Episodes ({episodesList.length})</span>
                      </span>
                      <span className="text-[11px] text-gray-400">Select episode to watch</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {episodesList.map((ep, idx) => {
                        const isSelected = activeEpisodeIndex === idx;
                        return (
                          <button
                            key={ep.episodeNumber || idx}
                            type="button"
                            onClick={() => setActiveEpisodeIndex(idx)}
                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                              isSelected
                                ? 'bg-[#ff6b35] text-black border-[#ff6b35] shadow-md shadow-[#ff6b35]/20'
                                : 'bg-[#18181b] text-gray-300 border-zinc-800 hover:border-[#ff6b35]/50 hover:text-white'
                            }`}
                          >
                            <Play className={`w-3 h-3 ${isSelected ? 'fill-black' : ''}`} />
                            <span>{ep.title || `Episode ${idx + 1}`}</span>
                            {ep.duration && (
                              <span className={`text-[10px] font-mono ${isSelected ? 'text-black/75' : 'text-gray-500'}`}>
                                {ep.duration}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Video Stream Settings Bar */}
                <div className="bg-[#0d0d0d] border border-zinc-800 rounded-2xl p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSettings((s) => !s)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white transition cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>Stream Settings</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 font-semibold cursor-pointer"
                        title={isMuted ? 'Unmute' : 'Mute'}
                      >
                        {isMuted ? (
                          <VolumeX className="w-3.5 h-3.5 text-red-400" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{isMuted ? 'Muted' : `${Math.round(volume * 100)}%`}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsLooping((l) => !l)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-semibold cursor-pointer transition ${
                          isLooping
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-zinc-800 text-gray-300 hover:text-white'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Loop: {isLooping ? 'ON' : 'OFF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVideoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 font-semibold cursor-pointer"
                      >
                        <span>Fit: {videoFit === 'contain' ? 'Normal' : 'Fill'}</span>
                      </button>
                    </div>
                  </div>

                  {showSettings && (
                    <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-gray-400 font-semibold">Playback Speed:</span>
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPlaybackSpeed(spd)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                              playbackSpeed === spd
                                ? 'bg-[#ff6b35] text-black'
                                : 'bg-zinc-800 text-gray-300 hover:text-white'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-gray-400 font-semibold">Volume:</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setVolume(val);
                            if (val > 0 && isMuted) setIsMuted(false);
                          }}
                          className="accent-[#ff6b35] w-24 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Video Title and Stats */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-white">
                      {activeVideo.title}
                      {currentEpisode ? ` — ${currentEpisode.title}` : ''}
                    </h2>
                    <div className="flex items-center gap-3 text-xs text-gray-400 mt-1 font-mono">
                      <span className="flex items-center gap-1 text-[#ff6b35]">
                        <Eye className="w-3.5 h-3.5" />
                        <span>{Number(activeVideo.views) || 0} Total Views</span>
                      </span>
                      <span>•</span>
                      <span>{currentEpisode?.duration || activeVideo.duration || '10:00'}</span>
                      <span>•</span>
                      <span className="text-emerald-400 font-bold">{activeVideo.quality || '1080p Full HD'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleCopyVideoLink(activeVideo, episodesList ? activeEpisodeIndex : undefined)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {copiedVideoId === activeVideo.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-[#ff6b35]" />
                      )}
                      <span>Share Video Link</span>
                    </button>

                    <a
                      href={currentVideoUrl}
                      download="video.mp4"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-black uppercase tracking-wider transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{episodesList ? `Download Ep ${activeEpisodeIndex + 1}` : 'Download Video'}</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Videos Search & Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#141416] border border-zinc-800 rounded-2xl p-4">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={videoSearch}
                onChange={(e) => setVideoSearch(e.target.value)}
                placeholder="Search exclusive videos..."
                className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
              />
            </div>

            <button
              type="button"
              onClick={() => loadVideos(videoSearch)}
              className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
              title="Refresh Video Catalog"
            >
              <RefreshCw className={`w-4 h-4 ${loadingVideos ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Videos Grid */}
          {loadingVideos ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-xs text-gray-400 font-medium">Loading Exclusive Videos...</p>
            </div>
          ) : filteredVideos.length === 0 ? (
            <div className="py-20 text-center bg-[#141416] border border-zinc-800 rounded-3xl p-8">
              <Film className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white">No Videos Found</h3>
              <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                No videos found. Upload new video links from the Admin panel.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-4 md:gap-5">
              {filteredVideos.map((video) => (
                <div
                  key={video.id}
                  onClick={() => handlePlayVideo(video)}
                  className="group relative bg-[#1a1a1a] rounded-xl overflow-hidden cursor-pointer transition-all duration-300 ease-out hover:scale-105 hover:z-30 hover:shadow-[0_12px_30px_rgba(0,0,0,0.8),0_0_20px_rgba(255,107,53,0.25)] flex flex-col"
                >
                  {/* Thumbnail with 2:3 movie poster proportions */}
                  <div className="relative aspect-[2/3] w-full bg-[#141414] overflow-hidden">
                    {video.thumbnail ? (
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-600">
                        <Film className="w-8 h-8" />
                      </div>
                    )}

                    {/* Top-left Quality Badge */}
                    {video.quality && (
                      <div className="absolute top-2 left-2 z-10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-black/70 backdrop-blur-md text-[#ff6b35] rounded border border-[#ff6b35]/30">
                        {video.quality.replace(' Full HD', '').replace(' Ultra HD', '')}
                      </div>
                    )}

                    {/* Top-right Share Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyVideoLink(video);
                      }}
                      className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-black/65 text-white hover:bg-[#ff6b35] hover:text-black backdrop-blur-md transition-all"
                      title="Share Video Link"
                    >
                      {copiedVideoId === video.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {/* Episodes count badge */}
                    {video.episodes && video.episodes.length > 1 && (
                      <div className="absolute bottom-2 left-2 z-10 px-1.5 py-0.5 rounded bg-black/80 border border-[#ff6b35]/40 text-[10px] font-bold text-[#ff6b35]">
                        {video.episodes.length} Eps
                      </div>
                    )}

                    {/* Duration badge */}
                    <div className="absolute bottom-2 right-2 z-10 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white font-mono">
                      {video.duration || '10:00'}
                    </div>

                    {/* Hover Overlay matching MovieCard */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-2.5 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayVideo(video);
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold text-black bg-[#ff6b35] hover:bg-[#ff8354] rounded-lg shadow-[0_2px_10px_rgba(255,107,53,0.5)] transition-colors active:scale-95"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Watch</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Footer matching MovieCard */}
                  <div className="p-2.5 sm:p-3 flex flex-col flex-grow justify-between bg-[#1a1a1a]">
                    <h3
                      title={video.title}
                      className="text-white text-xs sm:text-sm font-semibold tracking-normal line-clamp-1 group-hover:text-[#ff6b35] transition-colors"
                    >
                      {video.title}
                    </h3>

                    <div className="flex items-center justify-between mt-1.5 text-[11px] text-gray-400">
                      <span className="flex items-center gap-1 font-mono">
                        <Eye className="w-3 h-3 text-[#ff6b35]" />
                        <span>{Number(video.views) || 0}</span>
                      </span>
                      <span className="text-[#ff6b35] font-semibold text-[10px] uppercase">
                        Watch
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: STORE */}
      {(activeSection === 'all' || activeSection === 'store') && (
        <div className="space-y-6 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#ff6b35]" />
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                Store
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-xs font-bold text-[#ff6b35]">
                {filteredStoreItems.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = !showMyOrders;
                    setShowMyOrders(next);
                    if (next) loadMyOrders(currentUser.uid);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    showMyOrders
                      ? 'bg-[#ff6b35] text-black border-[#ff6b35]'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-gray-200 border-zinc-700/80'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Oda Zangu {myOrders.length > 0 ? `(${myOrders.length})` : ''}</span>
                </button>
              ) : (
                <a
                  href="/auth.html"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-bold border border-zinc-700/80 transition"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Ingia / Jisajili Kuagiza</span>
                </a>
              )}
            </div>
          </div>

          {/* My Orders Panel */}
          {showMyOrders && currentUser && (
            <div className="bg-[#141416] border border-[#ff6b35]/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#ff6b35]" />
                  <span>Oda Zangu</span>
                </h3>
                <button
                  type="button"
                  onClick={() => loadMyOrders(currentUser.uid)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-300 transition cursor-pointer"
                  title="Sasisha Oda"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMyOrders ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loadingMyOrders ? (
                <div className="py-6 text-center text-xs text-gray-400">Inapakia oda zako...</div>
              ) : myOrders.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-400">
                  Hujafanya oda yoyote bado. Chagua bidhaa hapa chini uanze kuagiza.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {myOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-start gap-3 p-3 rounded-xl bg-[#0d0d0d] border border-zinc-800"
                    >
                      {ord.itemImageUrl && (
                        <img
                          src={ord.itemImageUrl}
                          alt={ord.itemTitle}
                          className="w-12 h-12 rounded-lg object-cover bg-zinc-900 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">{ord.itemTitle}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                              ord.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : ord.status === 'contacted'
                                ? 'bg-blue-500/15 text-blue-400'
                                : ord.status === 'cancelled'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            {STORE_ORDER_STATUS_LABELS[ord.status] || ord.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-400 flex items-center gap-2 flex-wrap">
                          <span className="font-mono">{ord.phone}</span>
                          {ord.itemPrice && <span className="text-[#ff6b35] font-semibold">{ord.itemPrice}</span>}
                        </div>
                        {ord.note && <p className="text-[11px] text-gray-400 line-clamp-2">{ord.note}</p>}
                        <div className="text-[10px] text-gray-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{new Date(ord.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Store Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#141416] border border-zinc-800 rounded-2xl p-4">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Tafuta bidhaa kwenye store..."
                className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
              {storeCategories.length > 0 && (
                <select
                  value={storeCategoryFilter}
                  onChange={(e) => setStoreCategoryFilter(e.target.value)}
                  className="bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-[#ff6b35]"
                >
                  <option value="all">Kategoria Zote</option>
                  {storeCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={loadStoreItems}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
                title="Sasisha Store"
              >
                <RefreshCw className={`w-4 h-4 ${loadingStore ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Store Product Grid */}
          {loadingStore ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 border-4 border-[#ff6b35] border-t-transparent rounded-full animate-spin mb-3" />
              <p className="text-xs text-gray-400 font-medium">Inapakia bidhaa za Store...</p>
            </div>
          ) : filteredStoreItems.length === 0 ? (
            <div className="py-20 text-center bg-[#141416] border border-zinc-800 rounded-3xl p-8">
              <ShoppingBag className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white">Hakuna Bidhaa Kwa Sasa</h3>
              <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                Bidhaa mpya zikiongezwa na Admin zitaonekana hapa moja kwa moja.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStoreItems.map((item) => (
                <div
                  key={item.id}
                  id={`store-item-${item.id}`}
                  className={`bg-[#141416] border rounded-3xl overflow-hidden transition-all duration-300 hover:shadow-2xl hover:shadow-[#ff6b35]/10 flex flex-col group ${
                    highlightedStoreItemId === item.id
                      ? 'border-[#ff6b35] ring-2 ring-[#ff6b35]/40'
                      : 'border-zinc-800 hover:border-[#ff6b35]/60'
                  }`}
                >
                  {/* Product Image */}
                  <div className="relative aspect-[4/3] w-full bg-zinc-950 overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />

                    {/* Top-left Category & Stock */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                      {item.category && (
                        <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[10px] font-bold uppercase tracking-wider text-gray-200 border border-white/10">
                          {item.category}
                        </span>
                      )}
                      {!item.inStock && (
                        <span className="px-2 py-0.5 rounded-md bg-red-600/90 text-[10px] font-black uppercase text-white">
                          Imeisha
                        </span>
                      )}
                    </div>

                    {/* Top-right Share Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleShareStoreItem(item);
                      }}
                      className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/75 hover:bg-[#ff6b35] text-white hover:text-black backdrop-blur-md border border-white/15 transition-all cursor-pointer shadow-lg"
                      title={`Share ${item.title}`}
                    >
                      {copiedStoreItemId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {/* Optional Video Preview Button */}
                    {item.videoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewStoreVideoItem(item)}
                        className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-[#ff6b35] text-white hover:text-black text-[11px] font-bold backdrop-blur-md border border-white/15 transition cursor-pointer shadow-lg"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Video</span>
                      </button>
                    )}
                  </div>

                  {/* Product Info */}
                  <div className="p-5 flex flex-col flex-1 justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-black text-white group-hover:text-[#ff6b35] transition-colors line-clamp-2">
                          {item.title}
                        </h3>
                        {item.price && (
                          <span className="text-sm font-black text-[#ff6b35] shrink-0">
                            {item.price}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-300 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {item.videoUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewStoreVideoItem(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-bold transition cursor-pointer border border-zinc-700/60"
                          >
                            <Play className="w-3.5 h-3.5 text-[#ff6b35]" />
                            <span>Tazama</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-400">
                            {item.inStock ? 'Inapatikana' : 'Haipo'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleShareStoreItem(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-bold transition cursor-pointer border border-zinc-700/60"
                          title={`Share ${item.title}`}
                        >
                          {copiedStoreItemId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">Share</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={!item.inStock}
                        onClick={() => handleOpenOrderModal(item)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-[#ff6b35]/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex-1 sm:flex-none"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>{item.inStock ? 'Agiza Sasa' : 'Imeisha'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STORE SHORT VIDEO PREVIEW MODAL */}
      {previewStoreVideoItem && (() => {
        const embed = getVideoEmbedInfo(previewStoreVideoItem.videoUrl);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewStoreVideoItem(null)}
          >
            <div
              className="w-full max-w-3xl bg-[#141416] border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-white truncate">
                    {previewStoreVideoItem.title}
                  </h3>
                  {previewStoreVideoItem.price && (
                    <span className="text-xs font-bold text-[#ff6b35]">
                      {previewStoreVideoItem.price}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewStoreVideoItem(null)}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="aspect-video w-full bg-black">
                {embed.kind === 'iframe' ? (
                  <iframe
                    src={embed.src}
                    title={previewStoreVideoItem.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : embed.kind === 'direct' ? (
                  <video
                    src={embed.src}
                    poster={previewStoreVideoItem.imageUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">
                    Link ya video haifai.
                  </div>
                )}
              </div>

              <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-gray-300 line-clamp-2 flex-1">
                  {previewStoreVideoItem.description}
                </p>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleShareStoreItem(previewStoreVideoItem)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-bold transition cursor-pointer"
                  >
                    {copiedStoreItemId === previewStoreVideoItem.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>Share</span>
                  </button>
                  <a
                    href={previewStoreVideoItem.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Fungua</span>
                  </a>
                  {previewStoreVideoItem.inStock && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewStoreVideoItem;
                        setPreviewStoreVideoItem(null);
                        handleOpenOrderModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-black uppercase cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Agiza Sasa</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* STORE ORDER MODAL */}
      {orderItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOrderItem(null)}
        >
          <div
            className="w-full max-w-md bg-[#141416] border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#ff6b35]" />
                <h3 className="text-sm sm:text-base font-black text-white">Agiza Bidhaa</h3>
              </div>
              <button
                type="button"
                onClick={() => setOrderItem(null)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Product Summary */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0c0c0e] border border-zinc-800">
                <img
                  src={orderItem.imageUrl}
                  alt={orderItem.title}
                  className="w-16 h-16 rounded-xl object-cover bg-zinc-900 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{orderItem.title}</div>
                  {orderItem.price && (
                    <div className="text-xs font-black text-[#ff6b35] mt-0.5">{orderItem.price}</div>
                  )}
                  <p className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">{orderItem.description}</p>
                </div>
              </div>

              {orderError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{orderError}</span>
                </div>
              )}

              {orderSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{orderSuccess}</span>
                </div>
              )}

              {/* Gate: Must be registered/signed in */}
              {!currentUser ? (
                <div className="space-y-3 pt-1">
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
                    Ili kuagiza bidhaa hii na kumtumia Admin taarifa zako, tafadhali <strong>jisajili au ingia</strong> kwenye akaunti yako kwanza.
                  </div>

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={handleQuickGoogleSignIn}
                    className="w-full py-3 rounded-xl bg-white hover:bg-gray-100 text-black text-xs font-black transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{authLoading ? 'Inaingia...' : 'Endelea na Google'}</span>
                  </button>

                  <a
                    href="/auth.html"
                    className="w-full py-3 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Jisajili / Ingia kwa Email</span>
                  </a>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-3.5">
                  <div className="text-[11px] text-gray-400 bg-zinc-900/70 border border-zinc-800 rounded-xl px-3 py-2">
                    Akaunti: <span className="text-white font-semibold">{currentUser.email || currentUser.displayName}</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 mb-1.5">
                      Jina Lako
                    </label>
                    <input
                      type="text"
                      value={orderName}
                      onChange={(e) => setOrderName(e.target.value)}
                      placeholder="Mfano: Juma Hassan"
                      maxLength={100}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 mb-1.5 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>Namba ya Simu (Lazima)</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={orderPhone}
                      onChange={(e) => setOrderPhone(e.target.value)}
                      placeholder="Mfano: 0712345678 au +255712345678"
                      maxLength={25}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 mb-1.5 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>Maelezo Mafupi</span>
                    </label>
                    <textarea
                      rows={3}
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      placeholder="Andika maelezo mafupi (mfano: rangi, ukubwa, mahali ulipo au muda wa kuwasiliana)..."
                      maxLength={500}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35] resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black text-xs font-black uppercase tracking-wider shadow-lg shadow-[#ff6b35]/20 transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {submittingOrder ? (
                      <>
                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        <span>Inatuma Oda...</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        <span>Tuma Oda</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
