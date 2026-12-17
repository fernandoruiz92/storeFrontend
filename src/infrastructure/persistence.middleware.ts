import type { Middleware } from '@reduxjs/toolkit';
import type { StoragePort } from '@domain/ports';

export const PERSISTENCE_KEY = 'store:v4';
export const PERSISTENCE_VERSION = 4;

type Guard<T> = (value: unknown) => value is T;

/** Whitelisted slices and the guard that validates each one when rehydrating. */
export type PersistedSlices<S> = { [K in keyof S]?: Guard<S[K]> };

export type PersistenceOptions<S> = {
  storage: StoragePort;
  slices: PersistedSlices<S>;
  key?: string;
  version?: number;
};

type Envelope = { version: number; state: Record<string, unknown> };

function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Envelope>;
  return (
    typeof candidate.version === 'number' &&
    typeof candidate.state === 'object' &&
    candidate.state !== null
  );
}

function whitelistedKeys<S>(slices: PersistedSlices<S>): (keyof S & string)[] {
  return Object.keys(slices) as (keyof S & string)[];
}

function pick<S>(state: S, keys: (keyof S & string)[]): Partial<S> {
  const picked: Partial<S> = {};
  for (const key of keys) {
    picked[key] = state[key];
  }
  return picked;
}

/**
 * Reads the persisted state. Invalid JSON, another version or an invalid slice
 * are discarded, and the app starts from its initial state.
 */
export function loadPersistedState<S>({
  storage,
  slices,
  key = PERSISTENCE_KEY,
  version = PERSISTENCE_VERSION,
}: PersistenceOptions<S>): Partial<S> | undefined {
  const stored = storage.load<unknown>(key);
  if (stored === undefined) return undefined;
  if (!isEnvelope(stored) || stored.version !== version) {
    storage.remove(key);
    return undefined;
  }
  const restored: Partial<S> = {};
  for (const sliceKey of whitelistedKeys(slices)) {
    const guard = slices[sliceKey];
    const value = stored.state[sliceKey];
    if (guard && guard(value)) {
      restored[sliceKey] = value;
    }
  }
  return Object.keys(restored).length > 0 ? restored : undefined;
}

/** Saves the whitelisted slices after every action that changes one of them. */
export function createPersistenceMiddleware<S>({
  storage,
  slices,
  key = PERSISTENCE_KEY,
  version = PERSISTENCE_VERSION,
}: PersistenceOptions<S>): Middleware<object, S> {
  const keys = whitelistedKeys(slices);
  return (api) => {
    let previous = pick(api.getState(), keys);
    return (next) => (action) => {
      const result = next(action);
      const current = pick(api.getState(), keys);
      const changed = keys.some((sliceKey) => current[sliceKey] !== previous[sliceKey]);
      if (changed) {
        storage.save<Envelope>(key, { version, state: current as Record<string, unknown> });
        previous = current;
      }
      return result;
    };
  };
}
