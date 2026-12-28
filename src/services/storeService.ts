import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const STORE_LIMITS = {
  titleMax: 120,
  descriptionMax: 1000,
  urlMax: 1000,
  priceMax: 60,
  categoryMax: 60,
  phoneMax: 25,
  phoneMin: 7,
  noteMax: 500,
  nameMax: 100,
  emailMax: 160,
} as const;

export const STORE_ORDER_STATUSES = [
  'pending',
  'contacted',
  'completed',
  'cancelled',
] as const;

export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];

export interface StoreItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  videoUrl: string;
  price: string;
  category: string;
  inStock: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface StoreOrder {
  id: string;
  itemId: string;
  itemTitle: string;
  itemImageUrl: string;
  itemPrice: string;
  userId: string;
  userName: string;
  userEmail: string;
  phone: string;
  note: string;
  status: StoreOrderStatus;
  createdAt: string;
  updatedAt?: string;
}

export const STORE_ORDER_STATUS_LABELS: Record<StoreOrderStatus, string> = {
  pending: 'Inasubiri',
  contacted: 'Amewasiliana',
  completed: 'Imekamilika',
  cancelled: 'Imeghairiwa',
};

export function getVideoEmbedInfo(rawUrl: string): { kind: 'direct' | 'iframe' | 'none'; src: string } {
  const url = (rawUrl || '').trim();
  if (!isValidHttpUrl(url)) return { kind: 'none', src: '' };

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // YouTube watch / youtu.be / shorts
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = parsed.pathname.slice(1).split('/')[0];
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${videoId}` };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/\/(\d{6,12})/);
      if (match) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${match[1]}` };
      }
    }

    // Direct video file extensions or common CDN stream paths
    if (/\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url)) {
      return { kind: 'direct', src: url };
    }

    return { kind: 'direct', src: url };
  } catch {
    return { kind: 'none', src: '' };
  }
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0') && digits.length === 10 ? `255${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

const LOCAL_STORE_CACHE_KEY = 'bmw_store_items_cache_v1';

function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^https?:\/\/.+/i.test(trimmed);
}

function clampStr(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Fetch all public store items from Firestore (bounded with limit)
 */
export async function getStoreItems(): Promise<StoreItem[]> {
  const path = 'store_items';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    const items: StoreItem[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      items.push({
        id: docSnap.id,
        title: String(data.title || ''),
        description: String(data.description || ''),
        imageUrl: String(data.imageUrl || ''),
        videoUrl: String(data.videoUrl || ''),
        price: String(data.price || ''),
        category: String(data.category || 'General'),
        inStock: data.inStock !== false,
        createdAt: String(data.createdAt || new Date().toISOString()),
        ...(data.updatedAt ? { updatedAt: String(data.updatedAt) } : {}),
      });
    });

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORE_CACHE_KEY, JSON.stringify(items));
      } catch {
        // ignore storage quota errors
      }
    }
    return items;
  } catch (err) {
    console.warn('Firestore store_items fetch failed, trying local cache:', err);
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(LOCAL_STORE_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore cache parse errors
      }
    }
    return [];
  }
}

/**
 * Admin: Add a new product to the Store
 */
export async function addStoreItem(params: {
  title: string;
  description: string;
  imageUrl: string;
  videoUrl?: string;
  price?: string;
  category?: string;
  inStock?: boolean;
}): Promise<StoreItem> {
  const title = clampStr(params.title, STORE_LIMITS.titleMax);
  const description = clampStr(params.description, STORE_LIMITS.descriptionMax);
  const imageUrl = clampStr(params.imageUrl, STORE_LIMITS.urlMax);
  const videoUrl = clampStr(params.videoUrl, STORE_LIMITS.urlMax);
  const price = clampStr(params.price, STORE_LIMITS.priceMax);
  const category = clampStr(params.category, STORE_LIMITS.categoryMax) || 'General';

  if (!title) throw new Error('Tafadhali weka jina la bidhaa.');
  if (!isValidHttpUrl(imageUrl)) {
    throw new Error('Tafadhali weka link sahihi ya picha (https://...).');
  }
  if (videoUrl && !isValidHttpUrl(videoUrl)) {
    throw new Error('Link ya video lazima ianze na https:// au http://.');
  }
  if (!description) throw new Error('Tafadhali weka maelezo mafupi ya bidhaa.');

  const id = generateId('item');
  const now = new Date().toISOString();
  const item: StoreItem = {
    id,
    title,
    description,
    imageUrl,
    videoUrl,
    price,
    category,
    inStock: params.inStock !== false,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'store_items', id), item);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `store_items/${id}`);
  }

  return item;
}

/**
 * Admin: Update an existing store product (e.g. toggle stock or edit details)
 */
export async function updateStoreItem(
  itemId: string,
  updates: Partial<Pick<StoreItem, 'title' | 'description' | 'imageUrl' | 'videoUrl' | 'price' | 'category' | 'inStock'>>
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (updates.title !== undefined) payload.title = clampStr(updates.title, STORE_LIMITS.titleMax);
  if (updates.description !== undefined) {
    payload.description = clampStr(updates.description, STORE_LIMITS.descriptionMax);
  }
  if (updates.imageUrl !== undefined) {
    const cleanImg = clampStr(updates.imageUrl, STORE_LIMITS.urlMax);
    if (!isValidHttpUrl(cleanImg)) throw new Error('Link ya picha si sahihi.');
    payload.imageUrl = cleanImg;
  }
  if (updates.videoUrl !== undefined) {
    const cleanVid = clampStr(updates.videoUrl, STORE_LIMITS.urlMax);
    if (cleanVid && !isValidHttpUrl(cleanVid)) throw new Error('Link ya video si sahihi.');
    payload.videoUrl = cleanVid;
  }
  if (updates.price !== undefined) payload.price = clampStr(updates.price, STORE_LIMITS.priceMax);
  if (updates.category !== undefined) {
    payload.category = clampStr(updates.category, STORE_LIMITS.categoryMax) || 'General';
  }
  if (updates.inStock !== undefined) payload.inStock = Boolean(updates.inStock);

  try {
    await updateDoc(doc(db, 'store_items', itemId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `store_items/${itemId}`);
  }
}

/**
 * Admin: Delete a product from the Store
 */
export async function deleteStoreItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'store_items', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `store_items/${itemId}`);
  }
}

/**
 * Authenticated User: Place an order for a store product
 */
export async function placeStoreOrder(params: {
  item: StoreItem;
  phone: string;
  note?: string;
  customerName?: string;
}): Promise<StoreOrder> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Tafadhali jisajili au ingia kwenye akaunti yako kwanza kabla ya kuagiza.');
  }

  const phone = clampStr(params.phone, STORE_LIMITS.phoneMax);
  const digits = phone.replace(/\D/g, '');
  if (phone.length < STORE_LIMITS.phoneMin || digits.length < 7) {
    throw new Error('Tafadhali weka namba sahihi ya simu.');
  }

  const note = clampStr(params.note, STORE_LIMITS.noteMax);
  const userName =
    clampStr(params.customerName || user.displayName || user.email?.split('@')[0] || 'BMW Member', STORE_LIMITS.nameMax) ||
    'BMW Member';
  const userEmail = clampStr(user.email || '', STORE_LIMITS.emailMax);

  const id = generateId('ord');
  const order: StoreOrder = {
    id,
    itemId: params.item.id,
    itemTitle: clampStr(params.item.title, STORE_LIMITS.titleMax),
    itemImageUrl: clampStr(params.item.imageUrl, STORE_LIMITS.urlMax),
    itemPrice: clampStr(params.item.price || '', STORE_LIMITS.priceMax),
    userId: user.uid,
    userName,
    userEmail,
    phone,
    note,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'store_orders', id), order);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `store_orders/${id}`);
  }

  return order;
}

/**
 * Authenticated User: Fetch only their own orders
 */
export async function getMyStoreOrders(uid: string): Promise<StoreOrder[]> {
  if (!uid) return [];
  const path = 'store_orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const orders = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StoreOrder, 'id'>),
    }));
    orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return orders;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Admin: Fetch all store orders
 */
export async function getAllStoreOrders(): Promise<StoreOrder[]> {
  const path = 'store_orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StoreOrder, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Admin: Real-time listener for incoming store orders
 */
export function subscribeToStoreOrders(
  onData: (orders: StoreOrder[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'store_orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const orders = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StoreOrder, 'id'>),
      }));
      onData(orders);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

/**
 * Admin: Update an order's fulfillment status
 */
export async function updateStoreOrderStatus(
  orderId: string,
  status: StoreOrderStatus
): Promise<void> {
  if (!STORE_ORDER_STATUSES.includes(status)) {
    throw new Error('Status ya oda si sahihi.');
  }
  try {
    await updateDoc(doc(db, 'store_orders', orderId), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `store_orders/${orderId}`);
  }
}

/**
 * Admin: Delete a store order
 */
export async function deleteStoreOrder(orderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'store_orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `store_orders/${orderId}`);
  }
}
