import { parseEnv } from './app-env';

export type { AppEnv } from './app-env';

// The only module allowed to read import.meta.env. Jest replaces it with env.mock.ts.
export const env = parseEnv(import.meta.env);
