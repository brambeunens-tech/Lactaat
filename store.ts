import type { Athlete, CoachBranding, LabTest, SupabaseSyncConfig } from '../types/lab';
import { createSeedData, DEFAULT_BRANDING } from '../engine/demoData';

const DB_NAME = 'pistelab_pro_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const LS_FALLBACK_KEY = 'pistelab_pro_state_v1';

export interface AppStorageState {
  athletes: Athlete[];
  tests: LabTest[];
  branding: CoachBranding;
  syncConfig: SupabaseSyncConfig;
  seeded: boolean;
}

const DEFAULT_SYNC: SupabaseSyncConfig = {
  url: '',
  anonKey: '',
  email: '',
  lastSyncedAt: null,
};

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openIDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadAppState(): Promise<AppStorageState> {
  let state = await idbGet<AppStorageState>('state');
  if (!state) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) state = JSON.parse(raw) as AppStorageState;
    } catch {
      // ignore
    }
  }

  if (!state || !Array.isArray(state.athletes) || state.athletes.length === 0) {
    const seed = createSeedData();
    const fresh: AppStorageState = {
      athletes: seed.athletes,
      tests: seed.tests,
      branding: { ...DEFAULT_BRANDING },
      syncConfig: { ...DEFAULT_SYNC },
      seeded: true,
    };
    await saveAppState(fresh);
    return fresh;
  }

  return {
    athletes: state.athletes,
    tests: Array.isArray(state.tests) ? state.tests : [],
    branding: { ...DEFAULT_BRANDING, ...(state.branding || {}) },
    syncConfig: { ...DEFAULT_SYNC, ...(state.syncConfig || {}) },
    seeded: true,
  };
}

export async function saveAppState(state: AppStorageState): Promise<void> {
  const saved = await idbSet('state', state);
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    if (!saved) {
      // storage quota exceeded or restricted
    }
  }
}

export function exportBackupJSON(state: AppStorageState): void {
  const payload = {
    version: 'pistelab-pro-1.0',
    exportedAt: new Date().toISOString(),
    athletes: state.athletes,
    tests: state.tests,
    branding: state.branding,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pistelab-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function parseBackupJSON(text: string): {
  athletes: Athlete[];
  tests: LabTest[];
  branding?: Partial<CoachBranding>;
} {
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.athletes) || !Array.isArray(parsed.tests)) {
    throw new Error('Ongeldig PisteLab Pro back-upbestand (athletes/tests ontbreken).');
  }
  return {
    athletes: parsed.athletes as Athlete[],
    tests: parsed.tests as LabTest[],
    branding: parsed.branding as Partial<CoachBranding> | undefined,
  };
}
