import {AiSummaryHistoryRecord, Language, RecentFileRecord, SavedSignature, ThemeMode} from '../types';

const DB_NAME = 'pdfsmart_india_local_db';
const DB_VERSION = 2;
const STORE_RECENT = 'recent_files';
const STORE_AI_HISTORY = 'ai_summaries';
const MAX_RECENT_FILES = 20;
const MAX_AI_HISTORY = 25;

const KEY_LANG = 'pdfsmart_lang';
const KEY_THEME = 'pdfsmart_theme';
const KEY_SIGNATURES = 'pdfsmart_saved_signatures';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECENT)) {
        const store = db.createObjectStore(STORE_RECENT, {keyPath: 'id'});
        store.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_AI_HISTORY)) {
        const aiStore = db.createObjectStore(STORE_AI_HISTORY, {keyPath: 'id'});
        aiStore.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const MAX_CACHED_BLOB_BYTES = 20 * 1024 * 1024;

export async function saveRecentFile(record: Omit<RecentFileRecord, 'id' | 'createdAt'>): Promise<RecentFileRecord> {
  const item: RecentFileRecord = {
    ...record,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };

  // Only store blob if <= 20MB to avoid exhausting mobile browser quota
  const storable: RecentFileRecord =
    item.blob && item.blob.size > MAX_CACHED_BLOB_BYTES ? {...item, blob: undefined} : item;

  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_RECENT, 'readwrite');
        tx.objectStore(STORE_RECENT).put(storable);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      // Enforce retention cap using the same connection
      const all = await new Promise<RecentFileRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_RECENT, 'readonly');
        const req = tx.objectStore(STORE_RECENT).getAll();
        req.onsuccess = () => resolve((req.result as RecentFileRecord[]) || []);
        req.onerror = () => reject(req.error);
      });
      all.sort((a, b) => b.createdAt - a.createdAt);

      if (all.length > MAX_RECENT_FILES) {
        const toDelete = all.slice(MAX_RECENT_FILES);
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_RECENT, 'readwrite');
          const store = tx.objectStore(STORE_RECENT);
          toDelete.forEach((old) => store.delete(old.id));
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } finally {
      db.close();
    }
  } catch {
    // Graceful degradation if storage is restricted in private browsing
  }

  return storable;
}

export async function listRecentFiles(): Promise<RecentFileRecord[]> {
  try {
    const db = await openDb();
    const items = await new Promise<RecentFileRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECENT, 'readonly');
      const store = tx.objectStore(STORE_RECENT);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as RecentFileRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteRecentFile(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECENT, 'readwrite');
      tx.objectStore(STORE_RECENT).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export function sanitizeFileName(rawName: string, existingName?: string): string {
  const cleaned = rawName
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  if (!cleaned) return existingName || 'document.pdf';
  if (existingName && !cleaned.includes('.')) {
    const dotIdx = existingName.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < existingName.length - 1) {
      return `${cleaned}${existingName.slice(dotIdx)}`;
    }
  }
  return cleaned;
}

export async function renameRecentFile(id: string, newName: string): Promise<RecentFileRecord | null> {
  try {
    const db = await openDb();
    const updated = await new Promise<RecentFileRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_RECENT, 'readwrite');
      const store = tx.objectStore(STORE_RECENT);
      const getReq = store.get(id);
      let nextRecord: RecentFileRecord | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as RecentFileRecord | undefined;
        if (!existing) {
          return;
        }
        nextRecord = {
          ...existing,
          name: sanitizeFileName(newName, existing.name),
        };
        store.put(nextRecord);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve(nextRecord);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return updated;
  } catch {
    return null;
  }
}

export async function moveRecentFileToFolder(id: string, folder?: string): Promise<RecentFileRecord | null> {
  const cleanedFolder = folder?.trim().slice(0, 40) || undefined;
  try {
    const db = await openDb();
    const updated = await new Promise<RecentFileRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_RECENT, 'readwrite');
      const store = tx.objectStore(STORE_RECENT);
      const getReq = store.get(id);
      let nextRecord: RecentFileRecord | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as RecentFileRecord | undefined;
        if (!existing) {
          return;
        }
        nextRecord = {
          ...existing,
          folder: cleanedFolder,
        };
        store.put(nextRecord);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve(nextRecord);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return updated;
  } catch {
    return null;
  }
}

export async function clearAllRecentFiles(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECENT, 'readwrite');
      tx.objectStore(STORE_RECENT).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export function getStoredLanguage(): Language {
  try {
    const val = localStorage.getItem(KEY_LANG);
    if (val === 'en' || val === 'hi') return val;
  } catch {
    // Ignore
  }
  return 'en';
}

export function setStoredLanguage(lang: Language): void {
  try {
    localStorage.setItem(KEY_LANG, lang);
  } catch {
    // Ignore
  }
}

export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(KEY_THEME);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore
  }
  return 'light';
}

export function setStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEY_THEME, theme);
  } catch {
    // Ignore
  }
}

export function getSavedSignatures(): SavedSignature[] {
  try {
    const raw = localStorage.getItem(KEY_SIGNATURES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSignatureToLocal(sig: Omit<SavedSignature, 'id' | 'createdAt'>): {
  item: SavedSignature;
  saved: boolean;
} {
  const item: SavedSignature = {
    ...sig,
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  const existing = getSavedSignatures();
  const next = [item, ...existing].slice(0, 8);
  try {
    localStorage.setItem(KEY_SIGNATURES, JSON.stringify(next));
    return {item, saved: true};
  } catch {
    return {item, saved: false};
  }
}

export function deleteSavedSignature(id: string): void {
  const next = getSavedSignatures().filter((s) => s.id !== id);
  try {
    localStorage.setItem(KEY_SIGNATURES, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

const KEY_ONBOARDING = 'pdfsmart_onboarding_done';
const KEY_FOLDERS = 'pdfsmart_folders';
export const DEFAULT_FOLDERS = ['Work', 'Bills & Finance', 'ID & Legal', 'Study'];

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(KEY_ONBOARDING) === 'true';
  } catch {
    return true;
  }
}

export function setOnboardingCompleted(done: boolean): void {
  try {
    localStorage.setItem(KEY_ONBOARDING, done ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function getSavedFolders(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FOLDERS);
    if (!raw) return DEFAULT_FOLDERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    // Ignore
  }
  return DEFAULT_FOLDERS;
}

export function addSavedFolder(name: string): string[] {
  const cleaned = name.trim().slice(0, 40);
  const current = getSavedFolders();
  if (!cleaned || current.some((f) => f.toLowerCase() === cleaned.toLowerCase())) {
    return current;
  }
  const next = [...current, cleaned];
  try {
    localStorage.setItem(KEY_FOLDERS, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export async function saveAiSummaryHistory(record: AiSummaryHistoryRecord): Promise<AiSummaryHistoryRecord> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_AI_HISTORY, 'readwrite');
        tx.objectStore(STORE_AI_HISTORY).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      const all = await new Promise<AiSummaryHistoryRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_AI_HISTORY, 'readonly');
        const req = tx.objectStore(STORE_AI_HISTORY).getAll();
        req.onsuccess = () => resolve((req.result as AiSummaryHistoryRecord[]) || []);
        req.onerror = () => reject(req.error);
      });
      all.sort((a, b) => b.updatedAt - a.updatedAt);

      if (all.length > MAX_AI_HISTORY) {
        const toDelete = all.slice(MAX_AI_HISTORY);
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_AI_HISTORY, 'readwrite');
          const store = tx.objectStore(STORE_AI_HISTORY);
          toDelete.forEach((old) => store.delete(old.id));
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } finally {
      db.close();
    }
  } catch {
    // Graceful degradation if storage is restricted
  }
  return record;
}

export async function listAiSummaryHistory(): Promise<AiSummaryHistoryRecord[]> {
  try {
    const db = await openDb();
    const items = await new Promise<AiSummaryHistoryRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_AI_HISTORY, 'readonly');
      const req = tx.objectStore(STORE_AI_HISTORY).getAll();
      req.onsuccess = () => resolve((req.result as AiSummaryHistoryRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function deleteAiSummaryHistory(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AI_HISTORY, 'readwrite');
      tx.objectStore(STORE_AI_HISTORY).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function clearAllAiSummaryHistory(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AI_HISTORY, 'readwrite');
      tx.objectStore(STORE_AI_HISTORY).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
