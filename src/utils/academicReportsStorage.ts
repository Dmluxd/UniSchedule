import type { AcademicStatus } from './academic/types';

export interface StoredAcademicReports {
  report271: string;
  report272: string;
  universityId?: 'nit';
  report271Name?: string;
  report272Name?: string;
  statusOverrides: Record<string, AcademicStatus>;
  updatedAt: number;
}

const DB_NAME = 'UniSchedule_DB';
const DB_VERSION = 2;
const STORE_NAME = 'academic_reports';
const STORAGE_KEY = 'unischedule_academic_reports_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = event => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('catalog_sources')) {
        db.createObjectStore('catalog_sources', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readFallback(): StoredAcademicReports | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as StoredAcademicReports : null;
  } catch {
    return null;
  }
}

export async function getAcademicReports(): Promise<StoredAcademicReports | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const store = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
      const request = store.get('nit');
      request.onsuccess = () => {
        const saved = (request.result as StoredAcademicReports | undefined) || readFallback();
        resolve(saved ? { ...saved, universityId: 'nit' } : null);
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return readFallback();
  }
}

export async function saveAcademicReports(value: Omit<StoredAcademicReports, 'updatedAt'>): Promise<void> {
  const record = { ...value, universityId: 'nit' as const, id: 'nit', updatedAt: Date.now() };
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch { /* IndexedDB is primary */ }
  } catch (error) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); }
    catch { throw error; }
  }
}
