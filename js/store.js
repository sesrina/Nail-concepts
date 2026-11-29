// Tiny IndexedDB wrapper. Stores: sets (designs), photos (inspo images), kv (settings, palette).

const DB_NAME = 'nail-sketch';
const VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('sets')) db.createObjectStore('sets', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        let result;
        const r = fn(s);
        if (r && 'onsuccess' in r) r.onsuccess = () => (result = r.result);
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

// Safari (iPhone) can lose the file behind a Blob saved in IndexedDB, most of all for a page running
// inside another site: the record is still there but its picture can no longer be read. Raw bytes
// are kept inside the database itself, so pictures are saved as bytes and turned back into Blobs on reading.
const isPlain = (v) => v && typeof v === 'object' && (v.constructor === Object || Array.isArray(v));
async function pack(v) {
  if (v instanceof Blob) {
    try { return { __bytes: await v.arrayBuffer(), type: v.type }; } catch (_) { return v; } // unreadable: keep as it was
  }
  if (Array.isArray(v)) return Promise.all(v.map(pack));
  if (isPlain(v)) {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = await pack(x);
    return out;
  }
  return v;
}
function unpack(v) {
  if (!v || typeof v !== 'object') return v;
  if (v.__bytes instanceof ArrayBuffer) return new Blob([v.__bytes], { type: v.type || '' });
  if (Array.isArray(v)) return v.map(unpack);
  if (v.constructor === Object) {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = unpack(x);
    return out;
  }
  return v;
}
/** True if a Blob's contents can still be read. */
export async function readable(blob) {
  if (!(blob instanceof Blob) || !blob.size) return false;
  try { await blob.slice(0, 16).arrayBuffer(); return true; } catch (_) { return false; }
}

export const db = {
  get: async (store, key) => unpack(await tx(store, 'readonly', (s) => s.get(key))),
  all: async (store) => unpack(await tx(store, 'readonly', (s) => s.getAll())),
  put: async (store, value, key) => {
    const v = await pack(value);
    return tx(store, 'readwrite', (s) => (key === undefined ? s.put(v) : s.put(v, key)));
  },
  del: (store, key) => tx(store, 'readwrite', (s) => s.delete(key)),
};

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Ask the browser not to evict our storage (helps on iOS home-screen installs). */
export function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/**
 * Encode a canvas to a Blob. toBlob() is preferred, but some browsers only run its encoder when the
 * page is idle, so after a short wait this falls back to a synchronous toDataURL() encode.
 */
export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (b) => { if (!done) { done = true; resolve(b); } };
    const fallback = setTimeout(() => {
      const url = canvas.toDataURL(type, quality);
      const bin = atob(url.slice(url.indexOf(',') + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      finish(new Blob([bytes], { type }));
    }, 400);
    try {
      canvas.toBlob((b) => { if (b) { clearTimeout(fallback); finish(b); } }, type, quality);
    } catch (_) { /* fallback timer handles it */ }
  });
}
