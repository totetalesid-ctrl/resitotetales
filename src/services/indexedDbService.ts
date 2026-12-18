import type { OrderRecord } from '../types/order';

const DB_NAME = 'totetales_studio_db';
const DB_VERSION = 1;
const STORE_ORDERS = 'orders';
const STORE_FILES = 'files';
const STORE_META = 'meta';

export interface StoredBlobRecord {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
}

/** Memberi tahu aplikasi lain di alamat/browser yang sama (mis. TOTEKAS) bahwa data pesanan berubah. */
function notifyOrdersChanged(): void {
  try {
    const ch = new BroadcastChannel('totetales-orders');
    ch.postMessage({ type: 'orders-changed', at: Date.now() });
    ch.close();
  } catch {
    /* BroadcastChannel tidak tersedia: abaikan */
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ORDERS)) {
        db.createObjectStore(STORE_ORDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllOrders(): Promise<OrderRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ORDERS, 'readonly');
    const store = tx.objectStore(STORE_ORDERS);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as OrderRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOrder(order: OrderRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ORDERS, 'readwrite');
    tx.objectStore(STORE_ORDERS).put(order);
    tx.oncomplete = () => {
      notifyOrdersChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveOrdersBulk(orders: OrderRecord[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ORDERS, 'readwrite');
    const store = tx.objectStore(STORE_ORDERS);
    for (const order of orders) {
      store.put(order);
    }
    tx.oncomplete = () => {
      notifyOrdersChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteOrderById(orderId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ORDERS, 'readwrite');
    tx.objectStore(STORE_ORDERS).delete(orderId);
    tx.oncomplete = () => {
      notifyOrdersChanged();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveFileBlob(record: StoredBlobRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getFileBlob(fileId: string): Promise<StoredBlobRecord | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).get(fileId);
    req.onsuccess = () => resolve(req.result as StoredBlobRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFileBlob(fileId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).delete(fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMetaValue<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      const row = req.result as { key: string; value: T } | undefined;
      resolve(row?.value);
    };
    req.onerror = () => reject(req.error);
  });
}
