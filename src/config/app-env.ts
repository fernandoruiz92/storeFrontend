export type AppEnv = {
  apiBaseUrl: string;
  useMockApi: boolean;
  httpTimeoutMs: number;
};

export type RawEnv = Record<string, string | boolean | undefined>;

export class InvalidEnvError extends Error {
  constructor(message: string) {
    super(`Invalid environment configuration: ${message}`);
    this.name = 'InvalidEnvError';
  }
}

const DEFAULT_HTTP_TIMEOUT_MS = 10_000;

function readString(raw: RawEnv, key: string): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  const text = String(value).trim();
  return text === '' ? undefined : text;
}

function parseBoolean(raw: RawEnv, key: string): boolean {
  const value = readString(raw, key);
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new InvalidEnvError(`${key} must be "true" or "false" (got "${value ?? ''}").`);
}

function parseUrl(raw: RawEnv, key: string): string {
  const value = readString(raw, key);
  if (!value) throw new InvalidEnvError(`${key} is required.`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new InvalidEnvError(`${key} must be a valid URL (got "${value}").`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidEnvError(`${key} must use http or https (got "${value}").`);
  }
  return value.replace(/\/+$/, '');
}

function parsePositiveInt(raw: RawEnv, key: string, fallback: number): number {
  const value = readString(raw, key);
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new InvalidEnvError(`${key} must be a positive integer (got "${value}").`);
  }
  return parsed;
}

/**
 * Validates the raw Vite environment and returns a typed configuration.
 * Pure function: it does not read `import.meta.env` itself, so it can be tested in Jest.
 */
export function parseEnv(raw: RawEnv): AppEnv {
  return {
    apiBaseUrl: parseUrl(raw, 'VITE_API_BASE_URL'),
    useMockApi: parseBoolean(raw, 'VITE_USE_MOCK_API'),
    httpTimeoutMs: parsePositiveInt(raw, 'VITE_HTTP_TIMEOUT_MS', DEFAULT_HTTP_TIMEOUT_MS),
  };
}
