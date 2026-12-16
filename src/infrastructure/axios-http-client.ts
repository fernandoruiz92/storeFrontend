import axios, { type AxiosInstance } from 'axios';
import type { AppEnv } from '@config/app-env';
import { type DomainError, NetworkError, NotFoundError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient, QueryParams } from '@domain/ports';

export type AxiosHttpClientOptions = Pick<AppEnv, 'apiBaseUrl' | 'httpTimeoutMs'>;

export function mapHttpError(error: unknown): DomainError {
  if (!axios.isAxiosError(error)) {
    return new UnexpectedError();
  }
  const status = error.response?.status;
  if (status === undefined) {
    // No response: network down, CORS, DNS or timeout.
    return new NetworkError();
  }
  if (status === 404) {
    return new NotFoundError();
  }
  if (status >= 500) {
    return new NetworkError('El servidor no está disponible. Inténtalo de nuevo.');
  }
  return new UnexpectedError();
}

/** Drops undefined entries so they never reach the query string. */
function definedParams(params: QueryParams = {}): Record<string, string | number> {
  const defined: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) defined[key] = value;
  }
  return defined;
}

export class AxiosHttpClient implements HttpClient {
  private readonly http: AxiosInstance;

  constructor(options: AxiosHttpClientOptions) {
    this.http = axios.create({
      baseURL: options.apiBaseUrl,
      timeout: options.httpTimeoutMs,
      headers: { Accept: 'application/json' },
    });
  }

  async get<T>(path: string, params?: QueryParams): Promise<Result<T, DomainError>> {
    try {
      const response = await this.http.get<T>(path, { params: definedParams(params) });
      return Result.ok(response.data);
    } catch (error) {
      return Result.fail(mapHttpError(error));
    }
  }
}
