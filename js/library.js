// Piece library: MIDI files in the pieces/ folder (served by server.js), plus files you
// open or drop in the browser (kept in this browser's localStorage). Also small settings storage.

const IMPORTED_KEY = 'pp.imported';

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};

export async function listPieces() {
  let folder = [];
  try {
    const res = await fetch('api/pieces', { cache: 'no-store' });
    if (res.ok) folder = await res.json();
  } catch {
    // server without the listing endpoint
  }
  const folderEntries = folder.map((p) => ({ id: 'file:' + p.file, name: p.file.replace(/\.(mid|midi)$/i, ''), source: 'folder', url: p.url, pdf: p.pdf }));
  const imported = store.get(IMPORTED_KEY, []).map((p) => ({ id: 'imported:' + p.name, name: p.name, source: 'imported', b64: p.b64 }));
  return [...folderEntries, ...imported];
}

export async function loadBytes(entry) {
  if (entry.source === 'imported') return base64ToBytes(entry.b64);
  const res = await fetch(entry.url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load ${entry.url} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Keep an opened file in this browser. Returns the library entry, or null if storage is full. */
export function saveImported(name, bytes) {
  const list = store.get(IMPORTED_KEY, []).filter((p) => p.name !== name);
  list.push({ name, b64: bytesToBase64(bytes), added: Date.now() });
  if (!store.set(IMPORTED_KEY, list)) return null;
  return { id: 'imported:' + name, name, source: 'imported', b64: list[list.length - 1].b64 };
}

export function removeImported(name) {
  store.set(IMPORTED_KEY, store.get(IMPORTED_KEY, []).filter((p) => p.name !== name));
}

function bytesToBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function base64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
