const DB_NAME = 'meine_garage_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';

let dbPromise = null;
const urlCache = new Map();

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB wird in diesem Browser nicht unterstützt.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB konnte nicht geöffnet werden.'));
  });
  return dbPromise;
}

export async function putImage(blob, meta = {}) {
  const id = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const record = {
    id,
    blob,
    type: blob.type || 'image/jpeg',
    size: blob.size || 0,
    width: meta.width || null,
    height: meta.height || null,
    role: meta.role || 'gallery',
    createdAt: new Date().toISOString(),
  };

  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Bild konnte nicht gespeichert werden.'));
      tx.onabort = () => reject(tx.error || new Error('Speichervorgang abgebrochen.'));
    });
    return { id, size: record.size, width: record.width, height: record.height };
  } catch (err) {
    const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22);
    throw new Error(
      isQuota
        ? 'Bildspeicher (IndexedDB) ist voll. Bitte alte Presets mit Bildern löschen.'
        : 'Bild konnte nicht lokal in IndexedDB gespeichert werden.',
    );
  }
}

export async function getImageUrl(id) {
  if (!id) return null;
  if (urlCache.has(id)) return urlCache.get(id);
  try {
    const db = await openDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!record || !record.blob) return null;
    const url = URL.createObjectURL(record.blob);
    urlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteImage(id) {
  if (!id) return;
  if (urlCache.has(id)) {
    URL.revokeObjectURL(urlCache.get(id));
    urlCache.delete(id);
  }
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal cleanup error
  }
}

export async function cleanupOrphanedImages(referencedIds) {
  try {
    const db = await openDb();
    const allKeys = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const toDelete = allKeys.filter((k) => !referencedIds.has(k));
    await Promise.all(toDelete.map((id) => deleteImage(id)));
    return toDelete.length;
  } catch {
    return 0;
  }
}

export async function getStorageUsage() {
  try {
    const db = await openDb();
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const totalBytes = records.reduce((sum, r) => sum + (r.size || 0), 0);
    return { count: records.length, totalBytes };
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function revokeUnusedUrls(keepIds) {
  for (const [id, url] of urlCache.entries()) {
    if (!keepIds.has(id)) {
      URL.revokeObjectURL(url);
      urlCache.delete(id);
    }
  }
}
