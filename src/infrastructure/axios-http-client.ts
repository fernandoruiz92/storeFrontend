import axios, { type AxiosInstance } from 'axios';
import type { AppEnv } from '@config/app-env';
import {
  type DomainError,
  NetworkError,
  NotFoundError,
  RequestRejectedError,
  UnexpectedError,
} from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient, QueryParams } from '@domain/ports';

export type AxiosHttpClientOptions = Pick<AppEnv, 'apiBaseUrl' | 'httpTimeoutMs'>;

/** The backend answers every error with { statusCode, code, message, ... }. */
function backendCode(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('code' in body)) return undefined;
  return typeof body.code === 'string' && body.code !== '' ? body.code : undefined;
}

export function mapHttpError(error: unknown): DomainError {
  if (!axios.isAxiosError(error)) {
    return new UnexpectedError();
  }
  const status = error.response?.status;
  if (status === undefined || status === 408) {
    // No response: network down, CORS, DNS or timeout.
    return new NetworkError();
  }
  if (status === 404) {
    return new NotFoundError();
  }
  if (status >= 500) {
    return new NetworkError('El servidor no está disponible. Inténtalo de nuevo.');
  }
  if (status >= 400) {
    return new RequestRejectedError(backendCode(error.response?.data));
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

  async post<T>(
    path: string,
    body: unknown,
    { timeoutMs }: { timeoutMs?: number } = {},
  ): Promise<Result<T, DomainError>> {
    try {
      const config = timeoutMs === undefined ? {} : { timeout: timeoutMs };
      const response = await this.http.post<T>(path, body, config);
      return Result.ok(response.data);
    } catch (error) {
      return Result.fail(mapHttpError(error));
    }
  }
}
