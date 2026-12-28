import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  KeyRound,
  Users,
  BellRing,
  Send,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Mail,
  UserCheck,
  Calendar,
  Gift,
  ArrowRight,
  Trash2,
  Sparkles,
  RefreshCw,
  LogOut,
  ExternalLink,
  ChevronRight,
  Smartphone,
  Check,
  Volume2,
  Film,
  Eye,
  Plus,
  Play,
  X,
  Video,
  Copy,
  Clock,
  Layers,
  Share2,
  Settings,
  Sliders,
  Repeat,
  Tv,
  VolumeX,
  ArrowDownToLine,
  ShoppingBag,
  Package,
  Phone,
  LogIn,
  MessageCircle,
  CheckCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { UserProfileData, subscribeToAuth, loginWithGoogle, logOut, formatAuthError } from '../services/auth';
import {
  AppNotification,
  getAllRegisteredUsers,
  fetchNotifications,
  sendPushNotification,
  deleteNotification,
  showBrowserNotification,
  showPhoneNotification,
  playNotificationSound,
  vibrateDevice,
  NOTIFICATION_SOUND_URL,
} from '../services/notifications';
import {
  getAdultEndpoint,
  saveAdultEndpoint,
  fetchAdultVideos,
  AdultVideoItem,
  VideoEpisode,
  addCustomAdultVideo,
  getCustomAdultVideos,
  deleteCustomAdultVideo,
} from '../services/adultService';
import {
  PremiumAppItem,
  getPremiumApps,
  addPremiumApp,
  deletePremiumApp,
} from '../services/premiumAppService';
import {
  StoreItem,
  StoreOrder,
  StoreOrderStatus,
  STORE_ORDER_STATUSES,
  STORE_ORDER_STATUS_LABELS,
  getStoreItems,
  addStoreItem,
  updateStoreItem,
  deleteStoreItem,
  subscribeToStoreOrders,
  updateStoreOrderStatus,
  deleteStoreOrder,
  getVideoEmbedInfo,
  buildWhatsAppLink,
} from '../services/storeService';

interface AdminPanelProps {
  onBackToHome: () => void;
  onNavigateToMovie?: (id: number) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onBackToHome, onNavigateToMovie }) => {
  // Authentication gate: Password is strictly 3006
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('bmw_admin_auth') === '3006';
  });
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState<'users' | 'push' | 'logs' | 'endpoint' | 'apps' | 'store'>('users');

  // Firebase Auth state for Firestore Admin Security Rules
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [adminAuthNotice, setAdminAuthNotice] = useState<string | null>(null);
  const isFirebaseAdmin = Boolean(
    firebaseUser &&
      firebaseUser.email?.toLowerCase() === 'sangabmw@gmail.com' &&
      firebaseUser.emailVerified
  );

  // Store & Orders state
  const [storeSubTab, setStoreSubTab] = useState<'items' | 'orders'>('items');
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [loadingStoreItems, setLoadingStoreItems] = useState(false);
  const [storeOrders, setStoreOrders] = useState<StoreOrder[]>([]);
  const [loadingStoreOrders, setLoadingStoreOrders] = useState(false);
  const [storeOrdersError, setStoreOrdersError] = useState<string | null>(null);
  const [storeActionNotice, setStoreActionNotice] = useState<{ success?: boolean; message: string } | null>(null);
  const [newStoreTitle, setNewStoreTitle] = useState('');
  const [newStoreImageUrl, setNewStoreImageUrl] = useState('');
  const [newStoreVideoUrl, setNewStoreVideoUrl] = useState('');
  const [newStorePrice, setNewStorePrice] = useState('');
  const [newStoreCategory, setNewStoreCategory] = useState('General');
  const [newStoreDesc, setNewStoreDesc] = useState('');
  const [newStoreInStock, setNewStoreInStock] = useState(true);
  const [addingStoreItem, setAddingStoreItem] = useState(false);
  const [previewStoreVideo, setPreviewStoreVideo] = useState<StoreItem | null>(null);
  const [copiedPhoneOrderId, setCopiedPhoneOrderId] = useState<string | null>(null);
  const [copiedStoreItemId, setCopiedStoreItemId] = useState<string | null>(null);

  // Premium Apps state
  const [premiumApps, setPremiumApps] = useState<PremiumAppItem[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [addingApp, setAddingApp] = useState(false);
  const [appAddStatus, setAppAddStatus] = useState<{ success?: boolean; message?: string } | null>(null);
  const [newAppName, setNewAppName] = useState('');
  const [newAppIcon, setNewAppIcon] = useState('');
  const [newAppDesc, setNewAppDesc] = useState('');
  const [newAppDownloadUrl, setNewAppDownloadUrl] = useState('');
  const [newAppVersion, setNewAppVersion] = useState('v1.0.0 Pro');
  const [newAppCategory, setNewAppCategory] = useState('Streaming & Media');
  const [newAppSize, setNewAppSize] = useState('25 MB');
  const [newAppBadge, setNewAppBadge] = useState('VIP MOD');

  // Adult Endpoint state
  const [adultEndpoint, setAdultEndpoint] = useState('');
  const [savingEndpoint, setSavingEndpoint] = useState(false);
  const [endpointStatus, setEndpointStatus] = useState<string | null>(null);
  const [testingEndpoint, setTestingEndpoint] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  // Custom Adult Videos & Views state
  const [customAdultVideos, setCustomAdultVideos] = useState<AdultVideoItem[]>([]);
  const [loadingCustomVideos, setLoadingCustomVideos] = useState(false);
  const [addingVideo, setAddingVideo] = useState(false);
  const [addStatus, setAddStatus] = useState<{ success?: boolean; message?: string } | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newThumbnail, setNewThumbnail] = useState('');
  const [newDuration, setNewDuration] = useState('10:00');
  const [newQuality, setNewQuality] = useState('1080p Full HD');
  const [uploadMode, setUploadMode] = useState<'single' | 'episodes'>('single');
  const [newEpisodes, setNewEpisodes] = useState<Array<{ title: string; videoUrl: string; duration: string }>>([
    { title: 'Episode 1', videoUrl: '', duration: '' },
    { title: 'Episode 2', videoUrl: '', duration: '' },
  ]);
  const [previewVideo, setPreviewVideo] = useState<AdultVideoItem | null>(null);
  const [previewEpisodeIndex, setPreviewEpisodeIndex] = useState<number>(0);
  const [copiedVideoId, setCopiedVideoId] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [previewSpeed, setPreviewSpeed] = useState<number>(1.0);
  const [previewLoop, setPreviewLoop] = useState<boolean>(false);
  const [previewFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [showPreviewSettings, setShowPreviewSettings] = useState<boolean>(false);

  useEffect(() => {
    setPreviewEpisodeIndex(0);
  }, [previewVideo]);

  useEffect(() => {
    if (previewVideoRef.current) {
      previewVideoRef.current.playbackRate = previewSpeed;
    }
  }, [previewSpeed, previewVideo, previewEpisodeIndex]);

  // Users data
  const [users, setUsers] = useState<UserProfileData[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'push_enabled' | 'vip'>('all');

  // Push notifications state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<'general' | 'movie' | 'match' | 'reward' | 'urgent'>('movie');
  const [targetType, setTargetType] = useState<'all' | 'specific'>('all');
  const [targetEmail, setTargetEmail] = useState('');
  const [linkUrl, setLinkUrl] = useState('/movies.html');
  const [sending, setSending] = useState(false);
  const [pushStatus, setPushStatus] = useState<{ success?: boolean; message?: string } | null>(null);

  // Notifications history
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Verify PIN 3006
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.trim() === '3006') {
      setIsAuthenticated(true);
      sessionStorage.setItem('bmw_admin_auth', '3006');
      setAuthError('');
      setPasscode('');
    } else {
      setAuthError('Access Denied: Invalid Security PIN.');
      setPasscode('');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('bmw_admin_auth');
    setIsAuthenticated(false);
  };

  // Subscribe to Firebase Auth state for secure Firestore admin operations
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  // Real-time orders listener (only when authenticated as verified Firebase Admin)
  useEffect(() => {
    if (!isAuthenticated || !isFirebaseAdmin) {
      setStoreOrders([]);
      setLoadingStoreOrders(false);
      return;
    }

    setLoadingStoreOrders(true);
    setStoreOrdersError(null);
    const unsub = subscribeToStoreOrders(
      (orders) => {
        setStoreOrders(orders);
        setLoadingStoreOrders(false);
        setStoreOrdersError(null);
      },
      (err: any) => {
        setLoadingStoreOrders(false);
        setStoreOrdersError(err?.message || 'Imeshindwa kusoma oda kutoka database.');
      }
    );

    return () => unsub();
  }, [isAuthenticated, isFirebaseAdmin]);

  // Load registered users, notification history, custom adult videos, adult endpoint, premium apps, and store items once unlocked
  useEffect(() => {
    if (isAuthenticated) {
      loadUsers();
      loadNotificationLogs();
      loadEndpoint();
      loadCustomAdultVideos();
      loadAdminApps();
      loadAdminStoreItems();
    }
  }, [isAuthenticated, isFirebaseAdmin]);

  const handleAdminGoogleLogin = async () => {
    setAdminAuthBusy(true);
    setAdminAuthNotice(null);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      setAdminAuthNotice(formatAuthError(err));
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleAdminFirebaseSignOut = async () => {
    setAdminAuthBusy(true);
    try {
      await logOut();
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const loadAdminStoreItems = async () => {
    setLoadingStoreItems(true);
    try {
      const list = await getStoreItems();
      setStoreItems(list);
    } finally {
      setLoadingStoreItems(false);
    }
  };

  const handleAddStoreItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingStoreItem(true);
    setStoreActionNotice(null);
    try {
      const created = await addStoreItem({
        title: newStoreTitle,
        imageUrl: newStoreImageUrl,
        videoUrl: newStoreVideoUrl,
        price: newStorePrice,
        category: newStoreCategory,
        description: newStoreDesc,
        inStock: newStoreInStock,
      });
      setStoreActionNotice({
        success: true,
        message: `Bidhaa "${created.title}" imechapishwa kwenye Store.`,
      });
      setNewStoreTitle('');
      setNewStoreImageUrl('');
      setNewStoreVideoUrl('');
      setNewStorePrice('');
      setNewStoreDesc('');
      setNewStoreInStock(true);
      await loadAdminStoreItems();
    } catch (err: any) {
      setStoreActionNotice({
        success: false,
        message: err?.message || 'Imeshindwa kuhifadhi bidhaa. Hakikisha umeingia na akaunti ya Admin (sangabmw@gmail.com).',
      });
    } finally {
      setAddingStoreItem(false);
    }
  };

  const handleToggleStoreStock = async (item: StoreItem) => {
    setStoreActionNotice(null);
    try {
      await updateStoreItem(item.id, { inStock: !item.inStock });
      setStoreItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, inStock: !item.inStock } : i))
      );
      setStoreActionNotice({
        success: true,
        message: `"${item.title}" sasa ni ${!item.inStock ? 'Inapatikana' : 'Imeisha'}.`,
      });
    } catch (err: any) {
      setStoreActionNotice({
        success: false,
        message: err?.message || 'Imeshindwa kubadili hali ya bidhaa.',
      });
    }
  };

  const handleDeleteStoreItem = async (item: StoreItem) => {
    if (!window.confirm(`Una uhakika unataka kufuta "${item.title}" kwenye Store?`)) return;
    setStoreActionNotice(null);
    try {
      await deleteStoreItem(item.id);
      setStoreItems((prev) => prev.filter((i) => i.id !== item.id));
      setStoreActionNotice({ success: true, message: `"${item.title}" imefutwa.` });
    } catch (err: any) {
      setStoreActionNotice({
        success: false,
        message: err?.message || 'Imeshindwa kufuta bidhaa.',
      });
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: StoreOrderStatus) => {
    setStoreActionNotice(null);
    try {
      await updateStoreOrderStatus(orderId, status);
      setStoreActionNotice({
        success: true,
        message: `Hali ya oda imebadilishwa kuwa "${STORE_ORDER_STATUS_LABELS[status]}".`,
      });
    } catch (err: any) {
      setStoreActionNotice({
        success: false,
        message: err?.message || 'Imeshindwa kubadili hali ya oda.',
      });
    }
  };

  const handleDeleteOrder = async (order: StoreOrder) => {
    if (!window.confirm(`Futa oda ya "${order.itemTitle}" kutoka kwa ${order.userName}?`)) return;
    setStoreActionNotice(null);
    try {
      await deleteStoreOrder(order.id);
      setStoreActionNotice({ success: true, message: 'Oda imefutwa.' });
    } catch (err: any) {
      setStoreActionNotice({
        success: false,
        message: err?.message || 'Imeshindwa kufuta oda.',
      });
    }
  };

  const handleCopyPhone = async (orderId: string, phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhoneOrderId(orderId);
      setTimeout(() => setCopiedPhoneOrderId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleShareStoreItemAdmin = async (item: StoreItem) => {
    const shareUrl = `${window.location.origin}/adult.html?tab=store&item=${encodeURIComponent(item.id)}`;
    const pricePart = item.price ? ` - ${item.price}` : '';
    const shareData = {
      title: `${item.title}${pricePart} | BMW CINEMA Store`,
      text: `${item.title}${pricePart}\n${item.description || ''}\nAgiza sasa:`,
      url: shareUrl,
    };

    if (navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
      try {
        await navigator.share(shareData);
        setStoreActionNotice({ success: true, message: `Bidhaa "${item.title}" imeshirikiwa.` });
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedStoreItemId(item.id);
      setStoreActionNotice({ success: true, message: `Link ya "${item.title}" imenakiliwa: ${shareUrl}` });
      setTimeout(() => setCopiedStoreItemId(null), 2500);
    } catch {
      setStoreActionNotice({ success: true, message: `Link: ${shareUrl}` });
    }
  };

  const pendingOrdersCount = storeOrders.filter((o) => o.status === 'pending').length;

  const loadAdminApps = async () => {
    setLoadingApps(true);
    const list = await getPremiumApps();
    setPremiumApps(list);
    setLoadingApps(false);
  };

  const handleAddPremiumApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim() || !newAppDownloadUrl.trim()) {
      setAppAddStatus({ success: false, message: 'Please provide both App Name and Download Link.' });
      return;
    }
    setAddingApp(true);
    setAppAddStatus(null);
    try {
      const created = await addPremiumApp({
        name: newAppName,
        icon: newAppIcon || 'https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?w=200&auto=format&fit=crop&q=80',
        description: newAppDesc || 'No description provided.',
        downloadUrl: newAppDownloadUrl,
        version: newAppVersion,
        category: newAppCategory,
        size: newAppSize,
        badge: newAppBadge,
      });
      setAppAddStatus({ success: true, message: `Application "${created.name}" published successfully to App Premium!` });
      setNewAppName('');
      setNewAppIcon('');
      setNewAppDesc('');
      setNewAppDownloadUrl('');
      await loadAdminApps();
    } catch (err: any) {
      setAppAddStatus({ success: false, message: err?.message || 'Failed to save application.' });
    } finally {
      setAddingApp(false);
    }
  };

  const handleDeleteApp = async (appId: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete app "${name}" from App Premium?`)) {
      await deletePremiumApp(appId);
      await loadAdminApps();
    }
  };

  const handleShareAppAdmin = async (app: PremiumAppItem) => {
    const origin = window.location.origin;
    const shareUrl = `${origin}/adult.html?app=${encodeURIComponent(app.name)}`;
    const shareData = {
      title: `${app.name} - App Premium | BMW CINEMA`,
      text: `Pakua ${app.name} (${app.version || 'VIP Mod'}) bure kwenye BMW CINEMA App Premium:`,
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        setShareNotice(`App "${app.name}" imeshirikiwa kwa mafanikio!`);
        setTimeout(() => setShareNotice(null), 3000);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNotice(`Link ya "${app.name}" imenakiliwa! Shiriki popote: ${shareUrl}`);
      setTimeout(() => setShareNotice(null), 3500);
    } catch (e) {
      // ignore
    }
  };

  const loadCustomAdultVideos = async () => {
    setLoadingCustomVideos(true);
    const list = await getCustomAdultVideos();
    setCustomAdultVideos(list);
    setLoadingCustomVideos(false);
  };

  const handleAddCustomVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newThumbnail.trim()) {
      setAddStatus({ success: false, message: 'Please provide a video thumbnail URL.' });
      return;
    }

    let validEpisodes: VideoEpisode[] | undefined;
    if (uploadMode === 'episodes') {
      const filled = newEpisodes.filter((ep) => ep.videoUrl.trim());
      if (filled.length === 0) {
        setAddStatus({ success: false, message: 'Please provide at least one episode video link.' });
        return;
      }
      validEpisodes = filled.map((ep, idx) => ({
        episodeNumber: idx + 1,
        title: ep.title.trim() || `Episode ${idx + 1}`,
        videoUrl: ep.videoUrl.trim(),
        duration: ep.duration.trim() || newDuration.trim() || '10:00',
      }));
    } else if (!newVideoUrl.trim()) {
      setAddStatus({ success: false, message: 'Please provide both the video link and thumbnail link.' });
      return;
    }

    setAddingVideo(true);
    setAddStatus(null);
    try {
      const added = await addCustomAdultVideo({
        title: newTitle.trim() || 'Exclusive Feature',
        videoUrl: uploadMode === 'episodes' ? validEpisodes![0].videoUrl : newVideoUrl.trim(),
        thumbnail: newThumbnail.trim(),
        duration: newDuration.trim() || '10:00',
        quality: newQuality.trim() || '1080p Full HD',
        episodes: validEpisodes,
      });
      setCustomAdultVideos((prev) => [added, ...prev]);
      setAddStatus({
        success: true,
        message: validEpisodes
          ? `Video published with ${validEpisodes.length} episode${validEpisodes.length > 1 ? 's' : ''}!`
          : 'Video published successfully!',
      });
      setNewTitle('');
      setNewVideoUrl('');
      setNewThumbnail('');
      setNewDuration('10:00');
      setNewEpisodes([
        { title: 'Episode 1', videoUrl: '', duration: '' },
        { title: 'Episode 2', videoUrl: '', duration: '' },
      ]);
      setTimeout(() => setAddStatus(null), 5000);
    } catch (err: any) {
      setAddStatus({ success: false, message: err?.message || 'Failed to add video.' });
    } finally {
      setAddingVideo(false);
    }
  };

  const handleDeleteCustomVideo = async (videoId: string) => {
    if (!window.confirm('Are you sure you want to delete this video?')) return;
    await deleteCustomAdultVideo(videoId);
    setCustomAdultVideos((prev) => prev.filter((v) => v.id !== videoId));
  };

  /**
   * Generates protected website player URL
   * NEVER shares the raw uploaded media / storage URL directly
   */
  const getWebsiteVideoShareUrl = (videoId: string) => {
    const origin = window.location.origin;
    return `${origin}/adult.html?v=${encodeURIComponent(videoId)}`;
  };

  const handleCopyVideoLink = async (video: AdultVideoItem) => {
    try {
      const shareUrl = getWebsiteVideoShareUrl(video.id);
      await navigator.clipboard.writeText(shareUrl);
      setCopiedVideoId(video.id);
      setShareNotice(`Link ya video ya kushare imenakiliwa! Mtazamaji atapelekwa moja kwa moja kwenye video hii na video player yenye stream settings (link ya faili uliloupload haitotolewa).`);
      setTimeout(() => {
        setCopiedVideoId(null);
        setShareNotice(null);
      }, 4500);
    } catch (e) {
      // ignore
    }
  };

  const handleShareVideoDirect = async (video: AdultVideoItem) => {
    const shareUrl = getWebsiteVideoShareUrl(video.id);
    const shareData = {
      title: `${video.title} - BMW CINEMA`,
      text: `Tazama "${video.title}" kwenye BMW CINEMA:`,
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        setShareNotice('Link ya video imeshirikiwa kwa mafanikio!');
        setTimeout(() => setShareNotice(null), 3000);
        return;
      } catch (e) {
        // Fallback to clipboard
      }
    }

    handleCopyVideoLink(video);
  };

  const loadEndpoint = async () => {
    const ep = await getAdultEndpoint();
    setAdultEndpoint(ep);
  };

  const handleSaveEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEndpoint(true);
    setEndpointStatus(null);
    let clean = adultEndpoint.trim();
    if (clean.includes('apis.davidcyril.name.ng')) {
      clean = clean.replace(/apis\.davidcyril\.name\.ng/g, 'apis.davidcyriltech.my.id');
      setAdultEndpoint(clean);
    }
    await saveAdultEndpoint(clean);
    setSavingEndpoint(false);
    setEndpointStatus('Endpoint saved and synchronized successfully!');
    setTimeout(() => setEndpointStatus(null), 4000);
  };

  const handleTestEndpoint = async () => {
    setTestingEndpoint(true);
    setTestResult(null);
    let clean = adultEndpoint.trim();
    if (clean.includes('apis.davidcyril.name.ng')) {
      clean = clean.replace(/apis\.davidcyril\.name\.ng/g, 'apis.davidcyriltech.my.id');
      setAdultEndpoint(clean);
    }
    await saveAdultEndpoint(clean);
    const res = await fetchAdultVideos();
    setTestingEndpoint(false);
    if (res.success) {
      setTestResult(`Success: Retrieved ${res.videos.length} videos from endpoint.`);
    } else {
      setTestResult(`Error: ${res.error || 'Failed to fetch'}`);
    }
  };

  const loadUsers = async () => {
    setLoadingUsers(true);
    const data = await getAllRegisteredUsers();
    setUsers(data);
    setLoadingUsers(false);
  };

  const loadNotificationLogs = async () => {
    setLoadingLogs(true);
    const logs = await fetchNotifications(50, isFirebaseAdmin);
    setNotifications(logs);
    setLoadingLogs(false);
  };

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setPushStatus({ success: false, message: 'Please enter both title and message.' });
      return;
    }

    if (targetType === 'specific' && !targetEmail.trim()) {
      setPushStatus({ success: false, message: 'Please enter target user email.' });
      return;
    }

    setSending(true);
    setPushStatus(null);

    const result = await sendPushNotification({
      title,
      message,
      type: category,
      target: targetType,
      targetEmail: targetType === 'specific' ? targetEmail : undefined,
      linkUrl,
    });

    setSending(false);

    if (result.success) {
      setPushStatus({
        success: true,
        message: targetType === 'all'
          ? `Push Notification broadcasted successfully to all users!`
          : `Push Notification sent successfully to ${targetEmail}!`,
      });
      // Reset fields
      setTitle('');
      setMessage('');
      loadNotificationLogs();
    } else {
      setPushStatus({
        success: false,
        message: result.error || 'Failed to dispatch push notification.',
      });
    }
  };

  const handleDeleteLog = async (id: string) => {
    if (confirm('Delete this sent notification?')) {
      await deleteNotification(id);
      loadNotificationLogs();
    }
  };

  const handleSelectUserForPush = (userEmail: string) => {
    setTargetType('specific');
    setTargetEmail(userEmail);
    setActiveTab('push');
    setTitle(`Exclusive Update for BMW Member`);
    setMessage(`Hello! We have added special updates matching your preferences.`);
  };

  // Filtered users
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.referralCode || '').toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'push_enabled') {
      return u.notificationsEnabled !== false;
    }
    if (filterType === 'vip') {
      return u.vipStatus && u.vipStatus !== 'free';
    }
    return true;
  });

  // Calculate statistics
  const totalUsers = users.length;
  const pushEnabledCount = users.filter((u) => u.notificationsEnabled !== false).length;
  const emailNotificationCount = users.filter((u) => u.emailNotificationsEnabled !== false).length;
  const vipCount = users.filter((u) => u.vipStatus && u.vipStatus !== 'free').length;

  // -------------------------------------------------------------
  // 1. PIN LOCK SCREEN IF NOT AUTHENTICATED
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-[#141416] border border-zinc-800 rounded-3xl p-8 sm:p-10 shadow-2xl text-center relative overflow-hidden animate-fade-in">
          {/* Subtle backdrop glow */}
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-[#ff6b35]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />

          <div className="mb-6 flex justify-center">
            <img
              src="/logo.png"
              alt="BMW CINEMA"
              className="h-16 w-auto object-contain drop-shadow-[0_4px_16px_rgba(255,107,53,0.35)]"
            />
          </div>

          <h1 className="text-2xl font-black text-white tracking-wider mb-2">
            BMW CINEMA ADMIN
          </h1>
          <p className="text-xs text-gray-400 mb-8 max-w-xs mx-auto">
            Restricted Management Console. Enter the 4-digit security passcode to access user accounts & push notifications.
          </p>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <input
                  type="password"
                  maxLength={10}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Enter Passcode..."
                  className="w-full pl-12 pr-4 py-3.5 bg-[#0d0d0d] border border-zinc-700 focus:border-[#ff6b35] focus:ring-1 focus:ring-[#ff6b35] rounded-xl text-white text-center text-lg tracking-widest font-mono outline-none transition"
                  autoFocus
                />
              </div>

              {authError && (
                <div className="mt-3 flex items-center justify-center gap-2 text-red-400 text-xs font-semibold animate-shake">
                  <AlertCircle className="w-4 h-4" />
                  <span>{authError}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3.5 bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-extrabold text-sm uppercase tracking-wider rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-[#ff6b35]/20 cursor-pointer"
            >
              Unlock Admin Console
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-zinc-800/80 flex items-center justify-between text-xs text-gray-500">
            <button
              onClick={onBackToHome}
              className="hover:text-white transition flex items-center gap-1 cursor-pointer"
            >
              ← Back to Cinema
            </button>
            <span className="font-mono">BMW-CINEMA-SECURE</span>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // 2. UNLOCKED ADMIN COMMAND CENTER
  // -------------------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in text-left">
      {/* Top Admin Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-800">
        <div>
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="BMW CINEMA Logo"
              className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_2px_10px_rgba(255,107,53,0.3)] shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-white tracking-wide">
                  BMW CINEMA ADMIN PANEL
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full">
                  AUTHENTICATED ADMIN
                </span>
              </div>
              <p className="text-xs text-gray-400">
                User Directory, Referral Stats & Real-time Push Notification Dispatcher
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              loadUsers();
              loadNotificationLogs();
            }}
            title="Refresh Data"
            className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white border border-zinc-700 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={onBackToHome}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 font-semibold text-xs transition border border-zinc-700 cursor-pointer"
          >
            Go to Cinema
          </button>

          <button
            onClick={handleLogout}
            className="px-4 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white font-semibold text-xs border border-red-500/40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Admin</span>
          </button>
        </div>
      </div>

      {/* Firebase Admin Database Auth Banner */}
      {!isFirebaseAdmin ? (
        <div className="mt-5 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs sm:text-sm font-black text-amber-300">
                Ingia na Akaunti ya Admin ili Kusoma & Kuhifadhi kwenye Database
              </div>
              <p className="text-[11px] text-amber-100/80">
                {firebaseUser
                  ? firebaseUser.email?.toLowerCase() === 'sangabmw@gmail.com' && !firebaseUser.emailVerified
                    ? `Umeingia kama ${firebaseUser.email} lakini barua pepe haijathibitishwa (not verified). Tafadhali toka kisha uingie kwa Google ili kuthibitisha umiliki wa Admin.`
                    : `Umeingia kama ${firebaseUser.email}. Ili kudhibiti Store, Oda, Users na App Premium, tafadhali ingia na akaunti rasmi ya Admin (sangabmw@gmail.com).`
                  : 'Database imelindwa kwa usalama. Bonyeza hapa kuingia na Google (sangabmw@gmail.com) ili uweze kuona oda, watumiaji na kuchapisha bidhaa.'}
              </p>
              {adminAuthNotice && (
                <p className="text-[11px] text-red-300 font-semibold">{adminAuthNotice}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={adminAuthBusy}
              onClick={handleAdminGoogleLogin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-gray-100 text-black text-xs font-black transition cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{adminAuthBusy ? 'Inaingia...' : 'Ingia na Google'}</span>
            </button>
            {firebaseUser && (
              <button
                type="button"
                disabled={adminAuthBusy}
                onClick={handleAdminFirebaseSignOut}
                className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-bold transition cursor-pointer"
              >
                Toka
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 px-4 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Database Admin imethibitishwa: {firebaseUser?.email}</span>
          </div>
          <button
            type="button"
            disabled={adminAuthBusy}
            onClick={handleAdminFirebaseSignOut}
            className="text-[11px] font-bold text-gray-300 hover:text-white underline cursor-pointer"
          >
            Toka
          </button>
        </div>
      )}

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 my-6">
        <div className="p-5 rounded-2xl bg-[#141416] border border-zinc-800">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Users</span>
            <Users className="w-4 h-4 text-[#ff6b35]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{totalUsers}</div>
          <div className="text-[11px] text-gray-500 mt-1">Accounts registered in Firestore</div>
        </div>

        <div className="p-5 rounded-2xl bg-[#141416] border border-zinc-800">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Push Allowed</span>
            <BellRing className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{pushEnabledCount}</div>
          <div className="text-[11px] text-emerald-400/90 mt-1">
            {totalUsers > 0 ? Math.round((pushEnabledCount / totalUsers) * 100) : 100}% reachable by Web Push
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#141416] border border-zinc-800">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Email Subscribers</span>
            <Mail className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{emailNotificationCount}</div>
          <div className="text-[11px] text-gray-500 mt-1">Users reachable via account emails</div>
        </div>

        <div className="p-5 rounded-2xl bg-[#141416] border border-zinc-800">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">VIP Members</span>
            <Gift className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{vipCount}</div>
          <div className="text-[11px] text-amber-400/90 mt-1">Silver, Gold & VIP Tier users</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-3 mb-6">
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'users'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Users ({totalUsers})</span>
        </button>

        <button
          onClick={() => setActiveTab('push')}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'push'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <Send className="w-4 h-4" />
          <span>Push Notification</span>
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>Logs ({notifications.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('apps');
            loadAdminApps();
          }}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'apps'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>App Premium ({premiumApps.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('endpoint');
            loadCustomAdultVideos();
          }}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'endpoint'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>Upload Video ({customAdultVideos.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('store');
            loadAdminStoreItems();
          }}
          className={`flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
            activeTab === 'store'
              ? 'bg-[#ff6b35] text-black shadow-md shadow-[#ff6b35]/20'
              : 'text-gray-400 hover:text-white hover:bg-zinc-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Store & Orders ({storeItems.length})</span>
          {pendingOrdersCount > 0 && (
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${activeTab === 'store' ? 'bg-black text-[#ff6b35]' : 'bg-[#ff6b35] text-black'}`}>
              {pendingOrdersCount}
            </span>
          )}
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: USERS DIRECTORY */}
      {/* ======================================================== */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search user by email, name or referral code..."
                className="w-full pl-10 pr-4 py-2 bg-[#141416] border border-zinc-800 rounded-xl text-xs text-white placeholder-gray-500 focus:border-[#ff6b35] outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterType === 'all'
                    ? 'bg-zinc-700 text-white'
                    : 'bg-zinc-800/60 text-gray-400 hover:text-white'
                }`}
              >
                All ({users.length})
              </button>
              <button
                onClick={() => setFilterType('push_enabled')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterType === 'push_enabled'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-800/60 text-gray-400 hover:text-white'
                }`}
              >
                Push Enabled ({pushEnabledCount})
              </button>
              <button
                onClick={() => setFilterType('vip')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterType === 'vip'
                    ? 'bg-amber-600 text-white'
                    : 'bg-zinc-800/60 text-gray-400 hover:text-white'
                }`}
              >
                VIP ({vipCount})
              </button>
            </div>
          </div>

          {/* User Table */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
            {loadingUsers ? (
              <div className="py-16 text-center text-gray-500">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#ff6b35]" />
                <p className="text-xs">Loading registered users from Firestore...</p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-16 text-center text-gray-500">
                <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm font-semibold text-gray-400">No users found</p>
                <p className="text-xs text-gray-600 mt-1">Try another search term or register a new user in the auth page.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#18181b] text-gray-400 uppercase tracking-wider font-semibold border-b border-zinc-800">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Account Email</th>
                      <th className="py-3 px-4">Created Date</th>
                      <th className="py-3 px-4">Referral Info</th>
                      <th className="py-3 px-4">VIP Tier</th>
                      <th className="py-3 px-4">Notifications Allowed</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {filteredUsers.map((user) => (
                      <tr key={user.uid} className="hover:bg-zinc-800/30 transition">
                        {/* Name & Avatar */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-white text-xs">
                              {user.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div>
                              <div className="font-bold text-white">{user.displayName || 'BMW Member'}</div>
                              <div className="text-[10px] text-gray-500 font-mono">ID: {user.uid.substring(0, 8)}...</div>
                            </div>
                          </div>
                        </td>

                        {/* Email */}
                        <td className="py-3.5 px-4 font-mono">
                          <div className="flex items-center gap-1.5 text-gray-300">
                            <Mail className="w-3.5 h-3.5 text-[#ff6b35]" />
                            <span>{user.email}</span>
                          </div>
                        </td>

                        {/* Created Date */}
                        <td className="py-3.5 px-4 text-gray-400">
                          {new Date(user.createdAt).toLocaleDateString([], {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>

                        {/* Referral */}
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-[#ff6b35] font-semibold">{user.referralCode}</div>
                          <div className="text-[10px] text-gray-400">
                            {user.referralCount} invited • {user.referralPoints} pts
                          </div>
                        </td>

                        {/* Tier */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              user.vipStatus === 'vip'
                                ? 'bg-purple-600/20 text-purple-400 border border-purple-500/30'
                                : user.vipStatus === 'gold'
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                : user.vipStatus === 'silver'
                                ? 'bg-gray-300/20 text-gray-200 border border-gray-400/30'
                                : 'bg-zinc-800 text-gray-400'
                            }`}
                          >
                            {user.vipStatus || 'Free'}
                          </span>
                        </td>

                        {/* Notification Status */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Push Allowed</span>
                            </div>
                            <div className="text-[10px] text-blue-400/80">
                              Email Alerts: Active
                            </div>
                          </div>
                        </td>

                        {/* Action: Quick Push */}
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleSelectUserForPush(user.email)}
                            className="px-3 py-1.5 rounded-lg bg-[#ff6b35]/20 hover:bg-[#ff6b35] text-[#ff6b35] hover:text-black font-bold text-[11px] transition cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" />
                            <span>Push Msg</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: DISPATCH PUSH NOTIFICATION */}
      {/* ======================================================== */}
      {activeTab === 'push' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Push Form */}
          <div className="lg:col-span-7 bg-[#141416] border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-zinc-800">
              <div className="w-10 h-10 rounded-xl bg-[#ff6b35]/20 border border-[#ff6b35]/40 flex items-center justify-center text-[#ff6b35]">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Create & Dispatch Notification</h3>
                <p className="text-xs text-gray-400">
                  Sends live alert to user devices and accounts registered on BMW Cinema.
                </p>
              </div>
            </div>

            {pushStatus && (
              <div
                className={`p-4 rounded-xl mb-6 flex items-start gap-3 text-xs font-semibold ${
                  pushStatus.success
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/15 border border-red-500/30 text-red-300'
                }`}
              >
                {pushStatus.success ? (
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                )}
                <div>
                  <p>{pushStatus.message}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSendPush} className="space-y-5">
              {/* Target Audience */}
              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-2">
                  Target Audience
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTargetType('all')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      targetType === 'all'
                        ? 'bg-[#ff6b35]/15 border-[#ff6b35] text-white'
                        : 'bg-[#0d0d0d] border-zinc-800 text-gray-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>All Users (Broadcast)</span>
                    </div>
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      Send to all {totalUsers} registered members
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetType('specific')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      targetType === 'specific'
                        ? 'bg-[#ff6b35]/15 border-[#ff6b35] text-white'
                        : 'bg-[#0d0d0d] border-zinc-800 text-gray-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>Specific User (By Email)</span>
                    </div>
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      Target user account email
                    </div>
                  </button>
                </div>
              </div>

              {/* Specific Email Input if selected */}
              {targetType === 'specific' && (
                <div>
                  <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                    Recipient User Email
                  </label>
                  <input
                    type="email"
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    placeholder="e.g. sangabmw@gmail.com or select from users"
                    className="w-full px-4 py-2.5 bg-[#0d0d0d] border border-zinc-700 focus:border-[#ff6b35] rounded-xl text-xs text-white outline-none"
                    required
                  />
                  {users.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-gray-500">Quick select:</span>
                      {users.slice(0, 3).map((u) => (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => setTargetEmail(u.email)}
                          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-gray-300 font-mono"
                        >
                          {u.email}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Notification Category */}
              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Notification Category
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'movie', label: 'Movie', icon: '🎬' },
                    { id: 'match', label: 'Match Kick', icon: '⚽' },
                    { id: 'reward', label: 'VIP Reward', icon: '🎁' },
                    { id: 'urgent', label: 'Urgent', icon: '⚡' },
                    { id: 'general', label: 'General', icon: '📢' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id as any)}
                      className={`py-2 px-2 rounded-xl border text-center transition cursor-pointer text-xs font-bold ${
                        category === cat.id
                          ? 'bg-[#ff6b35] text-black border-[#ff6b35]'
                          : 'bg-[#0d0d0d] border-zinc-800 text-gray-400 hover:text-white'
                      }`}
                    >
                      <div>{cat.icon}</div>
                      <div className="text-[10px] mt-0.5">{cat.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Notification Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 🎬 New 4K Movie Added: Gladiator II"
                  className="w-full px-4 py-2.5 bg-[#0d0d0d] border border-zinc-700 focus:border-[#ff6b35] rounded-xl text-xs text-white outline-none"
                  required
                />
              </div>

              {/* Message */}
              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Message Body
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write message to users... e.g. Watch the thrilling sequel in ultra HD now with fast direct downloads and multi-server streaming!"
                  className="w-full px-4 py-2.5 bg-[#0d0d0d] border border-zinc-700 focus:border-[#ff6b35] rounded-xl text-xs text-white outline-none resize-none"
                  required
                />
              </div>

              {/* Action Link */}
              <div>
                <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-1.5">
                  Action Link URL
                </label>
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="e.g. /movies.html or /football.html or /movie.html?id=550"
                  className="w-full px-4 py-2.5 bg-[#0d0d0d] border border-zinc-700 focus:border-[#ff6b35] rounded-xl text-xs text-white font-mono outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="w-full py-3.5 bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-extrabold text-xs uppercase tracking-wider rounded-xl transition shadow-lg shadow-[#ff6b35]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Pushing Notification...' : 'Push Notification Now'}</span>
              </button>
            </form>
          </div>

          {/* Real-time Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#141416] border border-zinc-800 rounded-3xl p-6 shadow-xl text-left">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#ff6b35]" />
                <span>Device Notification Preview</span>
              </h4>

              {/* iOS / Android Lock Screen Notification Card */}
              <div className="bg-[#000000]/90 border border-zinc-700 rounded-2xl p-4 shadow-2xl relative overflow-hidden backdrop-blur-md">
                <div className="flex items-center justify-between text-[10px] text-gray-400 mb-2">
                  <div className="flex items-center gap-1.5 font-bold text-white">
                    <div className="w-4 h-4 rounded bg-[#ff6b35] flex items-center justify-center text-black font-black text-[9px]">
                      B
                    </div>
                    <span>BMW CINEMA</span>
                  </div>
                  <span>now</span>
                </div>

                <div className="font-bold text-sm text-white mb-1">
                  {title || '🎬 Notification Title'}
                </div>

                <p className="text-xs text-gray-300 leading-relaxed mb-3">
                  {message || 'This is how your announcement or match alert will look to all users on mobile and desktop.'}
                </p>

                {linkUrl && (
                  <div className="text-[11px] text-[#ff6b35] font-semibold flex items-center gap-1">
                    <span>Tap to view {linkUrl}</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                )}
              </div>

              {/* Ringtone Sound Preview */}
              <div className="mt-5 pt-4 border-t border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Volume2 className="w-4 h-4 text-[#ff6b35]" />
                    <span>Notification Ringtone Sound</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20">
                    Active MP3
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 mb-3">
                  Custom high-fidelity notification ringtone played on user phones when receiving alerts.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playNotificationSound();
                      vibrateDevice([200, 100, 200]);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#ff6b35]" />
                    <span>Play Ringtone</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      vibrateDevice([300, 150, 300]);
                      showPhoneNotification(title || '🎬 BMW CINEMA Alert', {
                        body: message || 'Test notification with custom ringtone.',
                      });
                    }}
                    className="py-2.5 px-3 rounded-xl bg-[#ff6b35]/20 hover:bg-[#ff6b35]/30 text-[#ff6b35] border border-[#ff6b35]/40 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Test Device Push</span>
                  </button>
                </div>
              </div>

              {/* In-app Toast Preview */}
              <div className="mt-5 pt-4 border-t border-zinc-800">
                <h5 className="text-[11px] font-bold text-gray-400 mb-2">In-App Banner Notification Preview</h5>
                <div className="p-3 bg-zinc-800/60 border border-zinc-700 rounded-xl flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-[#ff6b35]/20 text-[#ff6b35]">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{title || 'Preview Title'}</div>
                    <div className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">
                      {message || 'Message content...'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: HISTORY & LOGS */}
      {/* ======================================================== */}
      {activeTab === 'logs' && (
        <div className="bg-[#141416] border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 bg-[#18181b] border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#ff6b35]" />
              <span>Dispatched Notifications History</span>
            </h3>
            <button
              onClick={loadNotificationLogs}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>

          {loadingLogs ? (
            <div className="py-16 text-center text-gray-500 text-xs">
              Loading notification logs...
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 text-center text-gray-500 text-xs">
              No notifications dispatched yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {notifications.map((item) => (
                <div key={item.id} className="p-4 hover:bg-zinc-800/30 transition flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-sm text-white">{item.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-zinc-800 text-[#ff6b35]">
                        {item.type}
                      </span>
                      {item.target === 'specific' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/20 text-blue-400">
                          To: {item.targetEmail}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-400">
                          Broadcast (All)
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-gray-300 mb-2 leading-relaxed">{item.message}</p>

                    <div className="flex items-center gap-4 text-[10px] text-gray-500">
                      <span>Sent: {new Date(item.createdAt).toLocaleString()}</span>
                      {item.linkUrl && <span className="font-mono text-[#ff6b35]">Link: {item.linkUrl}</span>}
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteLog(item.id)}
                    title="Delete log"
                    className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer flex-shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: ADULT VIDEO HUB & VIEW ANALYTICS */}
      {/* ======================================================== */}
      {activeTab === 'endpoint' && (
        <div className="space-y-6">
          {shareNotice && (
            <div className="p-4 bg-emerald-500/15 border border-emerald-500/40 rounded-2xl text-xs text-emerald-300 font-semibold flex items-center gap-3 shadow-lg shadow-emerald-500/10 animate-fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="flex-1">
                <p>{shareNotice}</p>
                <p className="text-[10px] text-emerald-400/80 font-normal mt-0.5">
                  Link hii itamfungulia mtazamaji video hii kwenye BMW CINEMA moja kwa moja bila kufichua faili uliloweka.
                </p>
              </div>
            </div>
          )}

          {/* Quick Switcher between Premium Apps & Upload Video */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141416] border border-zinc-800 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('apps');
                  loadAdminApps();
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-gray-300 hover:text-white text-xs font-bold transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#ff6b35]" />
                <span>Manage Apps ({premiumApps.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('endpoint');
                  loadCustomAdultVideos();
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ff6b35] text-black text-xs font-extrabold transition cursor-pointer shadow-md shadow-[#ff6b35]/20"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Upload Video ({customAdultVideos.length})</span>
              </button>
            </div>
            <span className="text-[11px] text-gray-400 px-2">App Premium &rarr; Exclusive Videos</span>
          </div>

          {/* Header & Quick Stats */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5 mb-6">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Film className="w-5 h-5 text-[#ff6b35]" />
                  <span>Upload Video & Stream Analytics</span>
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Upload videos with direct video links and thumbnails, monitor real-time views, and manage stream feeds.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={loadCustomAdultVideos}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-semibold border border-zinc-700 transition cursor-pointer"
                  title="Refresh video list and view counts"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCustomVideos ? 'animate-spin text-[#ff6b35]' : ''}`} />
                  <span>Refresh Views</span>
                </button>

                <a
                  href="adult.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-bold transition shadow-md shadow-[#ff6b35]/20"
                >
                  <span>Open App Premium</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Metrics cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="flex items-center justify-between text-gray-400 mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider">Custom Videos</span>
                  <Video className="w-4 h-4 text-[#ff6b35]" />
                </div>
                <div className="text-2xl font-black text-white">{customAdultVideos.length}</div>
                <div className="text-[10px] text-gray-500 mt-0.5">Uploaded via link & thumbnail</div>
              </div>

              <div className="p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="flex items-center justify-between text-gray-400 mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider">Total Video Views</span>
                  <Eye className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black text-white">
                  {customAdultVideos
                    .reduce((acc, v) => acc + (typeof v.views === 'number' ? v.views : Number(v.views) || 0), 0)
                    .toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-400/90 mt-0.5">Recorded user views</div>
              </div>

              <div className="p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="flex items-center justify-between text-gray-400 mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider">Stream Endpoint</span>
                  <Film className="w-4 h-4 text-blue-400" />
                </div>
                <div className="text-sm font-bold text-white truncate font-mono">
                  {adultEndpoint ? adultEndpoint : 'Default (/search/xnxx)'}
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">Automated video feed fallback</div>
              </div>
            </div>
          </div>

          {/* Form to Add New Adult Video */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#ff6b35]" />
                  <span>Upload Video (Video Link + Thumbnail)</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Enter direct stream/download link and thumbnail URL. The video will be published with live views tracking.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddCustomVideo} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-4">
                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Video Title
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Exclusive HD Feature Movie"
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500"
                    required
                  />
                </div>

                {/* Video Type Toggle: Single Video vs Episodes */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Video Format
                  </label>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1c1c1f] border border-zinc-700">
                    <button
                      type="button"
                      onClick={() => setUploadMode('single')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        uploadMode === 'single'
                          ? 'bg-[#ff6b35] text-black'
                          : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      Single Video
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('episodes')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        uploadMode === 'episodes'
                          ? 'bg-[#ff6b35] text-black'
                          : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Multi-Episode (Ep 1, Ep 2...)</span>
                    </button>
                  </div>
                </div>

                {/* Single Video Link OR Episodes Builder */}
                {uploadMode === 'single' ? (
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Video Stream / Download Link (MP4 or Direct URL)
                    </label>
                    <input
                      type="url"
                      value={newVideoUrl}
                      onChange={(e) => setNewVideoUrl(e.target.value)}
                      placeholder="https://example.com/videos/exclusive_clip.mp4"
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 font-mono"
                      required
                    />
                    <p className="text-[10px] text-gray-500 mt-1">
                      Direct video URL (.mp4, .mkv, stream link). Users can stream and direct-download this file.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 bg-[#18181b] border border-zinc-800 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#ff6b35]" />
                          <span>Episodes ({newEpisodes.length})</span>
                        </span>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          Add links for Episode 1, Episode 2, etc. Users can switch episodes inside the player.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setNewEpisodes((prev) => [
                            ...prev,
                            { title: `Episode ${prev.length + 1}`, videoUrl: '', duration: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ff6b35]/15 hover:bg-[#ff6b35] text-[#ff6b35] hover:text-black border border-[#ff6b35]/30 text-[11px] font-bold transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Episode</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {newEpisodes.map((ep, idx) => (
                        <div
                          key={idx}
                          className="bg-[#121214] border border-zinc-800 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-[#ff6b35] uppercase tracking-wider">
                              Episode {idx + 1}
                            </span>
                            {newEpisodes.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setNewEpisodes((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-gray-500 hover:text-red-400 p-1 rounded transition cursor-pointer"
                                title="Remove Episode"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={ep.title}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEpisodes((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                                );
                              }}
                              placeholder={`Episode ${idx + 1}`}
                              className="sm:col-span-4 bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500"
                            />
                            <input
                              type="url"
                              value={ep.videoUrl}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEpisodes((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, videoUrl: val } : item))
                                );
                              }}
                              placeholder={`Episode ${idx + 1} stream/download URL (.mp4)`}
                              className="sm:col-span-6 bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 font-mono"
                              required={idx === 0}
                            />
                            <input
                              type="text"
                              value={ep.duration}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewEpisodes((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, duration: val } : item))
                                );
                              }}
                              placeholder="10:00"
                              className="sm:col-span-2 bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 font-mono"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Thumbnail Link */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Video Thumbnail Image URL
                  </label>
                  <input
                    type="url"
                    value={newThumbnail}
                    onChange={(e) => setNewThumbnail(e.target.value)}
                    placeholder="https://example.com/images/poster.jpg"
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 font-mono"
                    required
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    Image preview URL (.jpg, .png, .webp).
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Duration */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                      placeholder="e.g. 12:45"
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 font-mono"
                    />
                  </div>

                  {/* Quality */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                      Quality Tag
                    </label>
                    <select
                      value={newQuality}
                      onChange={(e) => setNewQuality(e.target.value)}
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white"
                    >
                      <option value="1080p Full HD">1080p Full HD</option>
                      <option value="4K Ultra HD">4K Ultra HD</option>
                      <option value="720p HD">720p HD</option>
                      <option value="480p SD">480p SD</option>
                    </select>
                  </div>
                </div>

                {addStatus && (
                  <div
                    className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 animate-fade-in ${
                      addStatus.success
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border border-red-500/30 text-red-300'
                    }`}
                  >
                    {addStatus.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{addStatus.message}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={addingVideo}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg shadow-[#ff6b35]/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{addingVideo ? 'Publishing Video...' : 'Publish Video'}</span>
                </button>
              </div>

              {/* Live Preview Card */}
              <div className="lg:col-span-4">
                <div className="border border-zinc-800 bg-[#0d0d0d] rounded-2xl p-4 space-y-3">
                  <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#ff6b35]" />
                    <span>Live Preview Card</span>
                  </span>

                  <div className="rounded-xl overflow-hidden border border-zinc-800 bg-[#141414]">
                    <div className="relative aspect-video w-full bg-[#1c1c1f] overflow-hidden flex items-center justify-center">
                      {newThumbnail ? (
                        <img
                          src={newThumbnail}
                          alt="Preview"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <Film className="w-8 h-8 text-zinc-700" />
                      )}

                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-[#ff6b35] text-black flex items-center justify-center shadow-lg">
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        </div>
                      </div>

                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[9px] font-medium text-white flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#ff6b35]" />
                        {newDuration || '10:00'}
                      </span>

                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#ff6b35] text-[9px] font-extrabold text-black uppercase tracking-wider">
                        {newQuality || '1080p Full HD'}
                      </span>

                      {uploadMode === 'episodes' && (
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/85 border border-[#ff6b35]/40 text-[9px] font-extrabold text-[#ff6b35] uppercase">
                          {newEpisodes.filter((e) => e.videoUrl.trim()).length || newEpisodes.length} Episodes
                        </span>
                      )}
                    </div>

                    <div className="p-3 space-y-2">
                      <div className="font-bold text-xs text-white truncate">
                        {newTitle || 'Video Title Preview'}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-gray-400">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-[#ff6b35]" />
                          <span>0 views (New)</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#ff6b35]/20 text-[#ff6b35] font-bold uppercase text-[8px]">
                          Featured
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* Section: Published Videos & View Analytics */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-400" />
                  <span>Published Videos & Views Tracker ({customAdultVideos.length})</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Real-time view count recorded each time a visitor plays the video on BMW CINEMA.
                </p>
              </div>

              <button
                type="button"
                onClick={loadCustomAdultVideos}
                className="text-xs text-gray-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload</span>
              </button>
            </div>

            {loadingCustomVideos ? (
              <div className="py-12 text-center text-gray-500 text-xs">
                Loading videos and analytics...
              </div>
            ) : customAdultVideos.length === 0 ? (
              <div className="py-12 text-center text-gray-500 text-xs space-y-2">
                <Film className="w-8 h-8 text-zinc-700 mx-auto" />
                <div>No custom adult videos uploaded yet.</div>
                <div className="text-[11px] text-gray-600">
                  Use the form above to add a video using its direct link and thumbnail.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {customAdultVideos.map((video) => (
                  <div
                    key={video.id}
                    className="bg-[#18181b] border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between hover:border-zinc-700 transition"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden group">
                      {video.thumbnail ? (
                        <img
                          src={video.thumbnail}
                          alt={video.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-600">
                          <Film className="w-8 h-8" />
                        </div>
                      )}

                      <div
                        onClick={() => setPreviewVideo(video)}
                        className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#ff6b35] text-black flex items-center justify-center">
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        </div>
                      </div>

                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] text-white font-mono">
                        {video.duration || '10:00'}
                      </span>

                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#ff6b35] text-[9px] font-extrabold text-black uppercase">
                        {video.quality || '1080p'}
                      </span>

                      {video.episodes && video.episodes.length > 0 && (
                        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/85 border border-[#ff6b35]/40 text-[10px] font-bold text-[#ff6b35]">
                          {video.episodes.length} Eps
                        </span>
                      )}
                    </div>

                    <div className="p-4 space-y-3 flex-grow flex flex-col justify-between">
                      <div>
                        <h4 className="font-bold text-xs text-white line-clamp-2" title={video.title}>
                          {video.title}
                        </h4>

                        {/* Views display badge */}
                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-bold">
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {typeof video.views === 'number'
                                ? video.views.toLocaleString()
                                : video.views || 0}{' '}
                              Views
                            </span>
                          </div>

                          <span className="text-[10px] text-gray-500 font-mono">
                            {video.createdAt ? new Date(video.createdAt).toLocaleDateString() : 'Active'}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setPreviewVideo(video)}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Test Stream</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShareVideoDirect(video)}
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-300 transition cursor-pointer"
                          title="Share BMW CINEMA player link (protects raw file URL)"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyVideoLink(video)}
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
                          title="Copy BMW CINEMA viewer link (protects raw file URL)"
                        >
                          {copiedVideoId === video.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteCustomVideo(video.id)}
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition cursor-pointer"
                          title="Delete video"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: Dynamic Stream API Endpoint Configuration */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="border-b border-zinc-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-[#ff6b35]" />
                <span>Dynamic Stream API Endpoint (Optional Feed)</span>
              </h3>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Optional: Configure an external API endpoint to automatically populate additional videos alongside your custom videos.
              </p>
            </div>

            <form onSubmit={handleSaveEndpoint} className="space-y-4 max-w-2xl">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  API Endpoint (JSON Path or Full URL)
                </label>
                <input
                  type="text"
                  value={adultEndpoint}
                  onChange={(e) => setAdultEndpoint(e.target.value)}
                  placeholder="e.g. /search/xnxx or https://apis.davidcyriltech.my.id/search/xnxx"
                  className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 font-mono transition-colors"
                />
                <div className="flex items-center gap-2 flex-wrap mt-2">
                  <span className="text-[11px] text-gray-500">Quick presets:</span>
                  <button
                    type="button"
                    onClick={() => setAdultEndpoint('/search/xnxx')}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-[#ff6b35] border border-zinc-700 cursor-pointer transition"
                  >
                    /search/xnxx
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdultEndpoint('https://apis.davidcyriltech.my.id/search/xnxx')}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-gray-300 border border-zinc-700 cursor-pointer transition"
                  >
                    https://apis.davidcyriltech.my.id/search/xnxx
                  </button>
                </div>
              </div>

              {endpointStatus && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{endpointStatus}</span>
                </div>
              )}

              {testResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-mono flex items-center gap-2 animate-fade-in ${
                    testResult.startsWith('Success')
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border border-red-500/30 text-red-300'
                  }`}
                >
                  <span>{testResult}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingEndpoint}
                  className="px-5 py-2.5 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] disabled:opacity-50 text-black font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#ff6b35]/20 cursor-pointer flex items-center gap-2"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingEndpoint ? 'Saving...' : 'Save Endpoint'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestEndpoint}
                  disabled={testingEndpoint || !adultEndpoint.trim()}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-gray-200 hover:text-white font-semibold text-xs border border-zinc-700 transition cursor-pointer flex items-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingEndpoint ? 'animate-spin text-[#ff6b35]' : ''}`} />
                  <span>{testingEndpoint ? 'Testing Connection...' : 'Test Endpoint'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Test Player Modal for Admin */}
          {previewVideo && (
            <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
              <div className="bg-[#141414] border border-[#262626] rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl space-y-4">
                <div className="flex items-center justify-between p-4 border-b border-[#242424]">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#ff6b35]" />
                    <h3 className="text-sm font-bold text-white truncate max-w-md">
                      {previewVideo.title}
                    </h3>
                  </div>
                  <button
                    onClick={() => setPreviewVideo(null)}
                    className="p-1.5 rounded-lg bg-[#222] hover:bg-[#333] text-gray-400 hover:text-white transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="px-4 space-y-3">
                  <div className="relative aspect-video bg-black rounded-xl overflow-hidden">
                    <video
                      ref={previewVideoRef}
                      src={
                        previewVideo.episodes && previewVideo.episodes.length > 0
                          ? previewVideo.episodes[previewEpisodeIndex]?.videoUrl || previewVideo.downloadUrl
                          : previewVideo.downloadUrl
                      }
                      controls
                      autoPlay
                      loop={previewLoop}
                      className={`w-full h-full ${previewFit === 'cover' ? 'object-cover' : 'object-contain'}`}
                    />
                  </div>

                  {/* Episode Switcher inside Admin Test Modal */}
                  {previewVideo.episodes && previewVideo.episodes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 bg-[#1a1a1d] border border-zinc-800 rounded-xl p-2.5">
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mr-1">
                        Episodes:
                      </span>
                      {previewVideo.episodes.map((ep, idx) => (
                        <button
                          key={ep.episodeNumber || idx}
                          type="button"
                          onClick={() => setPreviewEpisodeIndex(idx)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            previewEpisodeIndex === idx
                              ? 'bg-[#ff6b35] text-black'
                              : 'bg-zinc-800 text-gray-300 hover:text-white'
                          }`}
                        >
                          {ep.title || `Episode ${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Stream Settings Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1a1a1d] border border-zinc-800 rounded-xl p-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowPreviewSettings((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-200 font-semibold cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#ff6b35]" />
                      <span>Stream Settings</span>
                    </button>

                    <div className={`${showPreviewSettings ? 'flex' : 'hidden sm:flex'} flex-wrap items-center gap-2`}>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-gray-400">Speed:</span>
                          {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => setPreviewSpeed(spd)}
                              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                                previewSpeed === spd ? 'bg-[#ff6b35] text-black' : 'bg-zinc-800 text-gray-300 hover:text-white'
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setPreviewLoop((l) => !l)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                            previewLoop ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' : 'bg-zinc-800 text-gray-300'
                          }`}
                        >
                          <Repeat className="w-3 h-3" />
                          <span>Loop: {previewLoop ? 'ON' : 'OFF'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setVideoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 text-gray-300 hover:text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Tv className="w-3 h-3 text-[#ff6b35]" />
                          <span>Fit: {previewFit === 'contain' ? 'Normal' : 'Fill'}</span>
                        </button>
                      </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between p-4 bg-[#111] border-t border-[#222] gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-bold">
                      <Eye className="w-3.5 h-3.5" />
                      <span>
                        {typeof previewVideo.views === 'number'
                          ? previewVideo.views.toLocaleString()
                          : previewVideo.views || 0}{' '}
                        Views Recorded
                      </span>
                    </div>
                    <span className="text-xs text-gray-400 font-mono">
                      {previewVideo.quality || '1080p Full HD'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyVideoLink(previewVideo)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-semibold border border-zinc-700 transition cursor-pointer"
                      title="Copy protected video player link (never reveals uploaded file URL)"
                    >
                      {copiedVideoId === previewVideo.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Link Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Viewer Link</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareVideoDirect(previewVideo)}
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-200 text-xs font-semibold border border-zinc-700 transition cursor-pointer"
                      title="Share video link"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>

                    <a
                      href={
                        previewVideo.episodes && previewVideo.episodes.length > 0
                          ? `/adult.html?v=${encodeURIComponent(previewVideo.id)}&ep=${previewEpisodeIndex + 1}`
                          : `/adult.html?v=${encodeURIComponent(previewVideo.id)}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-bold transition cursor-pointer shadow-md shadow-[#ff6b35]/20"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Video Player</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: APP PREMIUM MANAGER */}
      {/* ======================================================== */}
      {activeTab === 'apps' && (
        <div className="space-y-6">
          {/* Quick Switcher between Premium Apps & Upload Video */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141416] border border-zinc-800 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('apps');
                  loadAdminApps();
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ff6b35] text-black text-xs font-extrabold transition cursor-pointer shadow-md shadow-[#ff6b35]/20"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Manage Apps ({premiumApps.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('endpoint');
                  loadCustomAdultVideos();
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800/80 hover:bg-[#ff6b35] text-gray-200 hover:text-black text-xs font-bold transition cursor-pointer border border-zinc-700"
              >
                <Video className="w-3.5 h-3.5 text-[#ff6b35]" />
                <span>Upload Video ({customAdultVideos.length})</span>
              </button>
            </div>
            <span className="text-[11px] text-gray-400 px-2">App Premium &amp; Video Manager</span>
          </div>

          {/* Header & KPI Card */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    VIP Catalog
                  </span>
                  <span className="text-xs text-gray-400 font-semibold">BMW CINEMA</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                  <Smartphone className="w-6 h-6 text-[#ff6b35]" />
                  <span>App Premium Manager</span>
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Upload APK applications, Pro tools, and unlocked streaming mods. Users can download with 1-click.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('endpoint');
                    loadCustomAdultVideos();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ff8354] text-black text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#ff6b35]/20"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload Video</span>
                </button>

                <a
                  href="adult.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-bold border border-zinc-700 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#ff6b35]" />
                  <span>View Public Page</span>
                </a>

                <button
                  type="button"
                  onClick={loadAdminApps}
                  className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white border border-zinc-700 transition cursor-pointer"
                  title="Refresh Apps"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingApps ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Quick KPI stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                  Total Apps Published
                </div>
                <div className="text-2xl font-black text-white mt-1">
                  {premiumApps.length}
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">Active in App Premium</div>
              </div>

              <div className="p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                  Total App Downloads
                </div>
                <div className="text-2xl font-black text-emerald-400 mt-1">
                  {premiumApps.reduce((acc, a) => acc + (a.downloadsCount || 0), 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">Recorded user downloads</div>
              </div>

              <div className="col-span-2 sm:col-span-1 p-4 rounded-xl bg-[#1c1c1f] border border-zinc-800/80">
                <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                  Catalog Status
                </div>
                <div className="text-sm font-bold text-amber-400 mt-1 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Syncing with Firestore</span>
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">Instant live updates</div>
              </div>
            </div>
          </div>

          {/* Form to Upload / Publish New App */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-zinc-800 pb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#ff6b35]" />
                <span>Upload New Premium App</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Add application icon, title, description, and direct download link.
              </p>
            </div>

            <form onSubmit={handleAddPremiumApp} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-4">
                {/* App Name */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    App Name / Title *
                  </label>
                  <input
                    type="text"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    placeholder="e.g. BMW Cinema Ultra VIP Mod APK"
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500"
                    required
                  />
                </div>

                {/* App Icon URL */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    App Icon / Image URL (Picha ya App)
                  </label>
                  <input
                    type="url"
                    value={newAppIcon}
                    onChange={(e) => setNewAppIcon(e.target.value)}
                    placeholder="https://example.com/app-icon.png or leave blank for default"
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500"
                  />
                </div>

                {/* Short Description */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    Short Description (Maelezo Kidogo ya App)
                  </label>
                  <textarea
                    rows={3}
                    value={newAppDesc}
                    onChange={(e) => setNewAppDesc(e.target.value)}
                    placeholder="e.g. Unlocked 4K streaming, zero commercial ads, background play enabled and high-speed offline downloader."
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500"
                  />
                </div>

                {/* Download Link */}
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                    App Download Link (Link ya App Download) *
                  </label>
                  <input
                    type="url"
                    value={newAppDownloadUrl}
                    onChange={(e) => setNewAppDownloadUrl(e.target.value)}
                    placeholder="https://example.com/download/app.apk or direct drive / mediafire link"
                    className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500"
                    required
                  />
                </div>

                {/* Metadata Row: Version, Category, Size, Badge */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      Version
                    </label>
                    <input
                      type="text"
                      value={newAppVersion}
                      onChange={(e) => setNewAppVersion(e.target.value)}
                      placeholder="v2.5.0 Pro"
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      value={newAppCategory}
                      onChange={(e) => setNewAppCategory(e.target.value)}
                      placeholder="Streaming"
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      File Size
                    </label>
                    <input
                      type="text"
                      value={newAppSize}
                      onChange={(e) => setNewAppSize(e.target.value)}
                      placeholder="28 MB"
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      Badge
                    </label>
                    <select
                      value={newAppBadge}
                      onChange={(e) => setNewAppBadge(e.target.value)}
                      className="w-full bg-[#1c1c1f] border border-zinc-700 focus:border-[#ff6b35] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="VIP MOD">VIP MOD</option>
                      <option value="EXCLUSIVE PRO">EXCLUSIVE PRO</option>
                      <option value="NO ADS">NO ADS</option>
                      <option value="UNLOCKED">UNLOCKED</option>
                      <option value="PREMIUM">PREMIUM</option>
                    </select>
                  </div>
                </div>

                {/* Feedback status */}
                {appAddStatus && (
                  <div
                    className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 animate-fade-in ${
                      appAddStatus.success
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border border-red-500/30 text-red-300'
                    }`}
                  >
                    {appAddStatus.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    )}
                    <span>{appAddStatus.message}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={addingApp}
                    className="w-full sm:w-auto px-7 py-3 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg shadow-[#ff6b35]/25 hover:scale-[1.01] cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {addingApp ? (
                      <>
                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        <span>Publishing App...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Publish App to App Premium</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="lg:col-span-4">
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wider">
                  Live Card Preview
                </label>
                <div className="bg-[#1c1c1f] border border-zinc-700/80 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-black border border-zinc-700 shrink-0 shadow">
                      {newAppIcon ? (
                        <img
                          src={newAppIcon}
                          alt="preview"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-800 text-zinc-500">
                          <Smartphone className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[9px] font-black uppercase">
                          {newAppBadge}
                        </span>
                        <span className="text-[10px] font-mono text-gray-400">
                          {newAppVersion}
                        </span>
                      </div>
                      <div className="font-bold text-xs text-white truncate mt-0.5">
                        {newAppName || 'Application Name'}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {newAppCategory} • {newAppSize}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed">
                    {newAppDesc || 'Short description of features and mod advantages will show here.'}
                  </p>

                  <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs">
                    <span className="text-[10px] text-emerald-400 font-mono">0 Downloads</span>
                    <span className="px-3 py-1 rounded-lg bg-[#ff6b35] text-black font-extrabold text-[10px] uppercase">
                      Download
                    </span>
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* List of Published Premium Apps */}
          <div className="bg-[#141416] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  <span>Published Applications ({premiumApps.length})</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Manage apps visible on the public App Premium page.
                </p>
              </div>

              <button
                type="button"
                onClick={loadAdminApps}
                className="text-xs text-gray-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload</span>
              </button>
            </div>

            {loadingApps ? (
              <div className="py-12 text-center text-gray-500 text-xs">
                Loading applications...
              </div>
            ) : premiumApps.length === 0 ? (
              <div className="py-12 text-center text-gray-500 text-xs space-y-2">
                <Smartphone className="w-8 h-8 text-zinc-700 mx-auto" />
                <div>No premium apps published yet.</div>
                <div className="text-[11px] text-gray-600">
                  Fill in the form above to publish your first VIP APK application.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {premiumApps.map((app) => (
                  <div
                    key={app.id}
                    className="bg-[#18181b] border border-zinc-800 rounded-xl p-4 flex flex-col justify-between hover:border-zinc-700 transition space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-black border border-zinc-700/80 shrink-0">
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
                            <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-600">
                              <Smartphone className="w-6 h-6" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 text-[9px] font-black uppercase">
                              {app.badge || 'PRO'}
                            </span>
                            <span className="text-[10px] font-mono text-gray-400 bg-zinc-800 px-1.5 py-0.2 rounded">
                              {app.version || 'v1.0'}
                            </span>
                          </div>
                          <h4 className="font-bold text-xs text-white truncate mt-1" title={app.name}>
                            {app.name}
                          </h4>
                          <p className="text-[10px] text-gray-400">
                            {app.category || 'Tools'} • {app.size || '15 MB'}
                          </p>
                        </div>
                      </div>

                      <p className="text-[11px] text-gray-400 line-clamp-2">
                        {app.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                      <div className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>{(app.downloadsCount || 0).toLocaleString()} DL</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleShareAppAdmin(app)}
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-[#ff6b35] hover:text-black text-gray-300 transition cursor-pointer"
                          title="Share App Link"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>

                        <a
                          href={app.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-300 hover:text-white transition cursor-pointer"
                          title="Test Download Link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>

                        <button
                          type="button"
                          onClick={() => handleDeleteApp(app.id, app.name)}
                          className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white transition cursor-pointer"
                          title="Delete App"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 6: STORE & ORDERS MANAGER */}
      {/* ======================================================== */}
      {activeTab === 'store' && (
        <div className="space-y-6">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 bg-[#141416] p-1.5 rounded-2xl border border-zinc-800">
              <button
                type="button"
                onClick={() => setStoreSubTab('items')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  storeSubTab === 'items'
                    ? 'bg-[#ff6b35] text-black'
                    : 'text-gray-400 hover:text-white hover:bg-zinc-800'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Bidhaa ({storeItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setStoreSubTab('orders')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  storeSubTab === 'orders'
                    ? 'bg-[#ff6b35] text-black'
                    : 'text-gray-400 hover:text-white hover:bg-zinc-800'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Oda ({storeOrders.length})</span>
                {pendingOrdersCount > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${storeSubTab === 'orders' ? 'bg-black text-[#ff6b35]' : 'bg-amber-500 text-black'}`}>
                    {pendingOrdersCount} mpya
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={loadAdminStoreItems}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-gray-200 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStoreItems ? 'animate-spin' : ''}`} />
              <span>Sasisha Bidhaa</span>
            </button>
          </div>

          {storeActionNotice && (
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2 ${
                storeActionNotice.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {storeActionNotice.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{storeActionNotice.message}</span>
            </div>
          )}

          {/* SUB-TAB 1: STORE ITEMS */}
          {storeSubTab === 'items' && (
            <div className="space-y-6">
              {/* Add Product Form */}
              <form
                onSubmit={handleAddStoreItem}
                className="bg-[#141416] border border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
                  <Plus className="w-5 h-5 text-[#ff6b35]" />
                  <h3 className="text-base font-black text-white">Ongeza Bidhaa Kwenye Store</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-300 mb-1.5">
                      Jina la Bidhaa *
                    </label>
                    <input
                      type="text"
                      required
                      value={newStoreTitle}
                      onChange={(e) => setNewStoreTitle(e.target.value)}
                      placeholder="Mfano: Wireless Earbuds Pro"
                      maxLength={120}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-300 mb-1.5">
                      Bei (Hiari)
                    </label>
                    <input
                      type="text"
                      value={newStorePrice}
                      onChange={(e) => setNewStorePrice(e.target.value)}
                      placeholder="Mfano: TZS 45,000 au $18"
                      maxLength={60}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-300 mb-1.5">
                      Link ya Picha *
                    </label>
                    <input
                      type="url"
                      required
                      value={newStoreImageUrl}
                      onChange={(e) => setNewStoreImageUrl(e.target.value)}
                      placeholder="https://example.com/product.jpg"
                      maxLength={1000}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-300 mb-1.5">
                      Link ya Video Fupi (Hiari)
                    </label>
                    <input
                      type="url"
                      value={newStoreVideoUrl}
                      onChange={(e) => setNewStoreVideoUrl(e.target.value)}
                      placeholder="https://example.com/demo.mp4 au YouTube link"
                      maxLength={1000}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-300 mb-1.5">
                      Kategoria (Hiari)
                    </label>
                    <input
                      type="text"
                      value={newStoreCategory}
                      onChange={(e) => setNewStoreCategory(e.target.value)}
                      placeholder="Mfano: Electronics, Fashion, VIP"
                      maxLength={60}
                      className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35]"
                    />
                  </div>

                  <div className="flex items-end">
                    <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0c0c0e] border border-zinc-700/80 cursor-pointer w-full">
                      <input
                        type="checkbox"
                        checked={newStoreInStock}
                        onChange={(e) => setNewStoreInStock(e.target.checked)}
                        className="accent-[#ff6b35] w-4 h-4"
                      />
                      <span className="text-xs font-bold text-gray-200">
                        Inapatikana (In Stock)
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-300 mb-1.5">
                    Maelezo Mafupi ya Bidhaa *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={newStoreDesc}
                    onChange={(e) => setNewStoreDesc(e.target.value)}
                    placeholder="Andika maelezo mafupi ya bidhaa..."
                    maxLength={1000}
                    className="w-full bg-[#0c0c0e] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6b35] resize-none"
                  />
                </div>

                {newStoreImageUrl.trim().startsWith('http') && (
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0c0c0e] border border-zinc-800">
                    <img
                      src={newStoreImageUrl}
                      alt="Preview"
                      className="w-16 h-16 rounded-xl object-cover bg-zinc-900 shrink-0"
                    />
                    <div className="text-xs text-gray-400">
                      Muonekano wa picha ya bidhaa kabla ya kuchapisha.
                    </div>
                  </div>
                )}

                {!isFirebaseAdmin && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="text-xs text-amber-200 leading-relaxed">
                      {!firebaseUser
                        ? 'Kitufe kimefungwa: Ingia na Google (sangabmw@gmail.com) ili uweze kuchapisha bidhaa kwenye Store.'
                        : firebaseUser.email?.toLowerCase() === 'sangabmw@gmail.com' && !firebaseUser.emailVerified
                        ? `Akaunti ${firebaseUser.email} haijathibitishwa (email not verified). Ingia kwa Google ili kufungua kitufe.`
                        : `Umeingia kama ${firebaseUser.email}. Badili akaunti uingie na sangabmw@gmail.com ili kuchapisha.`}
                    </div>
                    <button
                      type="button"
                      disabled={adminAuthBusy}
                      onClick={handleAdminGoogleLogin}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-black text-xs font-black shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{adminAuthBusy ? 'Inaingia...' : 'Ingia na Google'}</span>
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={addingStoreItem || !isFirebaseAdmin}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#ff6b35] to-[#ff8c42] hover:from-[#e55a2b] hover:to-[#ff6b35] text-black text-xs font-black uppercase tracking-wider shadow-lg shadow-[#ff6b35]/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{addingStoreItem ? 'Inachapisha...' : 'Chapisha Kwenye Store'}</span>
                </button>
              </form>

              {/* Published Store Products List */}
              <div className="space-y-3">
                <h3 className="text-sm font-black text-white">
                  Bidhaa Zilizochapishwa ({storeItems.length})
                </h3>

                {loadingStoreItems ? (
                  <div className="py-10 text-center text-xs text-gray-400">Inapakia bidhaa...</div>
                ) : storeItems.length === 0 ? (
                  <div className="py-10 text-center bg-[#141416] border border-zinc-800 rounded-2xl text-xs text-gray-400">
                    Hakuna bidhaa bado. Tumia fomu hapo juu kuongeza bidhaa ya kwanza.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {storeItems.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#141416] border border-zinc-800 rounded-2xl overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[16/10] bg-black">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                          <span
                            className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              item.inStock
                                ? 'bg-emerald-500/90 text-black'
                                : 'bg-red-600/90 text-white'
                            }`}
                          >
                            {item.inStock ? 'In Stock' : 'Imeisha'}
                          </span>
                          {item.videoUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewStoreVideo(item)}
                              className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/80 hover:bg-[#ff6b35] text-white hover:text-black text-[10px] font-bold cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Video</span>
                            </button>
                          )}
                        </div>

                        <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-sm font-bold text-white line-clamp-1">{item.title}</h4>
                              {item.price && (
                                <span className="text-xs font-black text-[#ff6b35] shrink-0">{item.price}</span>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-400 mt-1 line-clamp-2">{item.description}</p>
                            <div className="text-[10px] text-gray-500 mt-1">{item.category}</div>
                          </div>

                          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={!isFirebaseAdmin}
                              onClick={() => handleToggleStoreStock(item)}
                              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-gray-200 cursor-pointer disabled:opacity-40"
                            >
                              {item.inStock ? 'Weka Imeisha' : 'Weka Ipo'}
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleShareStoreItemAdmin(item)}
                                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-[#ff6b35] text-gray-300 hover:text-black transition cursor-pointer"
                                title="Share Bidhaa"
                              >
                                {copiedStoreItemId === item.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Share2 className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={!isFirebaseAdmin}
                                onClick={() => handleDeleteStoreItem(item)}
                                className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white transition cursor-pointer disabled:opacity-40"
                                title="Futa Bidhaa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2: CUSTOMER ORDERS */}
          {storeSubTab === 'orders' && (
            <div className="space-y-4">
              {!isFirebaseAdmin ? (
                <div className="p-6 rounded-2xl bg-[#141416] border border-amber-500/30 text-center space-y-2">
                  <Lock className="w-8 h-8 text-amber-400 mx-auto" />
                  <p className="text-xs text-gray-300">
                    Ingia na akaunti rasmi ya Admin (sangabmw@gmail.com) hapo juu ili uweze kuona oda za wateja.
                  </p>
                </div>
              ) : storeOrdersError ? (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {storeOrdersError}
                </div>
              ) : loadingStoreOrders ? (
                <div className="py-12 text-center text-xs text-gray-400">Inapakia oda za wateja...</div>
              ) : storeOrders.length === 0 ? (
                <div className="py-12 text-center bg-[#141416] border border-zinc-800 rounded-2xl">
                  <Package className="w-10 h-10 text-zinc-600 mx-auto mb-2" />
                  <p className="text-xs text-gray-400">Hakuna oda yoyote iliyotumwa bado.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {storeOrders.map((order) => {
                    const waUrl = buildWhatsAppLink(
                      order.phone,
                      `Habari ${order.userName}, kuhusu oda yako ya "${order.itemTitle}" kwenye BMW Cinema Store.`
                    );
                    return (
                      <div
                        key={order.id}
                        className="bg-[#141416] border border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          {order.itemImageUrl && (
                            <img
                              src={order.itemImageUrl}
                              alt={order.itemTitle}
                              className="w-16 h-16 rounded-xl object-cover bg-zinc-900 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-white">{order.itemTitle}</span>
                              {order.itemPrice && (
                                <span className="text-xs font-bold text-[#ff6b35]">{order.itemPrice}</span>
                              )}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  order.status === 'completed'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : order.status === 'contacted'
                                    ? 'bg-blue-500/15 text-blue-400'
                                    : order.status === 'cancelled'
                                    ? 'bg-red-500/15 text-red-400'
                                    : 'bg-amber-500/15 text-amber-400'
                                }`}
                              >
                                {STORE_ORDER_STATUS_LABELS[order.status] || order.status}
                              </span>
                            </div>

                            <div className="text-xs text-gray-300 flex items-center gap-3 flex-wrap">
                              <span className="font-semibold">{order.userName}</span>
                              {order.userEmail && <span className="text-gray-400">{order.userEmail}</span>}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap pt-0.5">
                              <a
                                href={`tel:${order.phone}`}
                                className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-400 hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>{order.phone}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyPhone(order.id, order.phone)}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-gray-300 cursor-pointer"
                                title="Copy Namba"
                              >
                                {copiedPhoneOrderId === order.id ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white text-[10px] font-bold transition"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                            </div>

                            {order.note && (
                              <p className="text-xs text-gray-300 bg-[#0c0c0e] border border-zinc-800/80 rounded-xl px-3 py-2 mt-1.5">
                                {order.note}
                              </p>
                            )}

                            <div className="text-[10px] text-gray-500 flex items-center gap-1 pt-0.5">
                              <Clock className="w-3 h-3" />
                              <span>{new Date(order.createdAt).toLocaleString()}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={order.status}
                            onChange={(e) =>
                              handleUpdateOrderStatus(order.id, e.target.value as StoreOrderStatus)
                            }
                            className="bg-[#0c0c0e] border border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-[#ff6b35]"
                          >
                            {STORE_ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {STORE_ORDER_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(order)}
                            className="p-2 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white transition cursor-pointer"
                            title="Futa Oda"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STORE VIDEO PREVIEW MODAL (ADMIN) */}
      {previewStoreVideo && (() => {
        const embed = getVideoEmbedInfo(previewStoreVideo.videoUrl);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewStoreVideo(null)}
          >
            <div
              className="w-full max-w-2xl bg-[#141416] border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
                <h4 className="text-sm font-black text-white truncate">{previewStoreVideo.title}</h4>
                <button
                  type="button"
                  onClick={() => setPreviewStoreVideo(null)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-gray-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="aspect-video w-full bg-black">
                {embed.kind === 'iframe' ? (
                  <iframe
                    src={embed.src}
                    title={previewStoreVideo.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : embed.kind === 'direct' ? (
                  <video
                    src={embed.src}
                    poster={previewStoreVideo.imageUrl}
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
            </div>
          </div>
        );
      })()}
    </div>
  );
};
