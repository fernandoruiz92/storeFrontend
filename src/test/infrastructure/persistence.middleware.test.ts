import { combineReducers, configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { MemoryStorage } from '../memory-storage';
import {
  createPersistenceMiddleware,
  loadPersistedState,
  PERSISTENCE_KEY,
  PERSISTENCE_VERSION,
  type PersistedSlices,
} from '@infrastructure/persistence.middleware';

type Kept = { value: string | null };
type Skipped = { count: number };

const kept = createSlice({
  name: 'kept',
  initialState: { value: null } as Kept,
  reducers: {
    set: (state, action: PayloadAction<string>) => ({ ...state, value: action.payload }),
  },
});
const skipped = createSlice({
  name: 'skipped',
  initialState: { count: 0 } as Skipped,
  reducers: { inc: (state) => ({ count: state.count + 1 }) },
});

const reducer = combineReducers({ kept: kept.reducer, skipped: skipped.reducer });
type State = ReturnType<typeof reducer>;

const isKept = (value: unknown): value is Kept =>
  typeof value === 'object' &&
  value !== null &&
  'value' in value &&
  (typeof value.value === 'string' || value.value === null);

const slices: PersistedSlices<State> = { kept: isKept };

function makeStore(storage: MemoryStorage) {
  const preloadedState = loadPersistedState<State>({ storage, slices });
  return configureStore({
    reducer,
    preloadedState,
    middleware: (gDM) => gDM().concat(createPersistenceMiddleware<State>({ storage, slices })),
  });
}

describe('persistence middleware', () => {
  it('saves only whitelisted slices under the versioned key', () => {
    const storage = new MemoryStorage();
    const store = makeStore(storage);

    store.dispatch(skipped.actions.inc());
    expect(storage.load(PERSISTENCE_KEY)).toBeUndefined();

    store.dispatch(kept.actions.set('abc'));
    expect(storage.load(PERSISTENCE_KEY)).toEqual({
      version: PERSISTENCE_VERSION,
      state: { kept: { value: 'abc' } },
    });
  });

  it('rehydrates whitelisted slices on startup', () => {
    const storage = new MemoryStorage();
    makeStore(storage).dispatch(kept.actions.set('persisted'));

    const reloaded = makeStore(storage);
    expect(reloaded.getState().kept.value).toBe('persisted');
    expect(reloaded.getState().skipped.count).toBe(0);
  });

  it('starts from the initial state when nothing is stored', () => {
    expect(loadPersistedState<State>({ storage: new MemoryStorage(), slices })).toBeUndefined();
  });

  it.each([
    ['corrupt value', 'not an envelope'],
    ['null', null],
    ['missing state', { version: PERSISTENCE_VERSION }],
    ['other version', { version: 999, state: { kept: { value: 'x' } } }],
  ])('discards a %s', (_label, stored) => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, stored);
    const store = makeStore(storage);
    expect(store.getState().kept.value).toBeNull();
    expect(storage.load(PERSISTENCE_KEY)).toBeUndefined();
  });

  it('ignores slices that fail their guard and keys outside the whitelist', () => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, {
      version: PERSISTENCE_VERSION,
      state: { kept: { value: 42 }, skipped: { count: 7 } },
    });
    expect(loadPersistedState<State>({ storage, slices })).toBeUndefined();
    const store = makeStore(storage);
    expect(store.getState()).toEqual({ kept: { value: null }, skipped: { count: 0 } });
  });

  it('supports a custom key and version', () => {
    const storage = new MemoryStorage();
    storage.save('custom', { version: 2, state: { kept: { value: 'v2' } } });
    expect(loadPersistedState<State>({ storage, slices, key: 'custom', version: 2 })).toEqual({
      kept: { value: 'v2' },
    });
  });
});
