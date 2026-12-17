import type { DomainError } from './errors';
import type { Result } from './result';

/** Key-value persistence port. Implementations never throw. */
export interface StoragePort {
  load<T>(key: string): T | undefined;
  save<T>(key: string, value: T): void;
  remove(key: string): void;
}

/** Query string parameters. Entries whose value is undefined are not sent. */
export type QueryParams = Record<string, string | number | undefined>;

/** Port for HTTP access. Adapters never throw: failures come back as DomainError. */
export interface HttpClient {
  get<T>(path: string, params?: QueryParams): Promise<Result<T, DomainError>>;
  /** `timeoutMs` replaces the default timeout for this request. */
  post<T>(
    path: string,
    body: unknown,
    options?: { timeoutMs?: number },
  ): Promise<Result<T, DomainError>>;
}
