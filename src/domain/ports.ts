import type { DomainError } from './errors';
import type { Result } from './result';

/** Key-value persistence port. Implementations never throw. */
export interface StoragePort {
  load<T>(key: string): T | undefined;
  save<T>(key: string, value: T): void;
  remove(key: string): void;
}

/** Port for HTTP access. Adapters never throw: failures come back as DomainError. */
export interface HttpClient {
  get<T>(path: string): Promise<Result<T, DomainError>>;
}
