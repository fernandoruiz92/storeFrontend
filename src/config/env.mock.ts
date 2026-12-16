import type { AppEnv } from './app-env';

export type { AppEnv } from './app-env';

export const env: AppEnv = {
  apiBaseUrl: 'http://localhost:3000/api/v1',
  useMockApi: true,
  httpTimeoutMs: 1000,
};
