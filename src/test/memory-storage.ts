import type { StoragePort } from '@domain/ports';

/** In-memory StoragePort for tests. */
export class MemoryStorage implements StoragePort {
  readonly data = new Map<string, unknown>();

  load<T>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  save<T>(key: string, value: T): void {
    this.data.set(key, value);
  }

  remove(key: string): void {
    this.data.delete(key);
  }
}
