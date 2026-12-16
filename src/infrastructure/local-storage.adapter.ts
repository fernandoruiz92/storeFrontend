import type { StoragePort } from '@domain/ports';

type StorageProvider = () => Storage | undefined;

const browserStorage: StorageProvider = () => window.localStorage;

/**
 * StoragePort backed by window.localStorage.
 * Tolerates unavailable storage (private mode, disabled cookies) and corrupt JSON.
 */
export class LocalStorageAdapter implements StoragePort {
  private readonly getStorage: StorageProvider;

  constructor(getStorage: StorageProvider = browserStorage) {
    this.getStorage = getStorage;
  }

  load<T>(key: string): T | undefined {
    try {
      const raw = this.getStorage()?.getItem(key);
      if (raw === null || raw === undefined) return undefined;
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }

  save<T>(key: string, value: T): void {
    try {
      this.getStorage()?.setItem(key, JSON.stringify(value));
    } catch {
      // Quota exceeded or storage unavailable: persistence is best effort.
    }
  }

  remove(key: string): void {
    try {
      this.getStorage()?.removeItem(key);
    } catch {
      // Storage unavailable: nothing to remove.
    }
  }
}
