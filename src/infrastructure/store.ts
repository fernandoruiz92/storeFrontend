import { combineReducers, configureStore } from '@reduxjs/toolkit';
import type { Container } from '@infrastructure/container';
import {
  checkoutReducer,
  isCheckoutState,
  paymentReducer,
} from '@presentation/state/checkout.slice';
import { productReducer } from '@presentation/state/product.slice';
import {
  createPersistenceMiddleware,
  loadPersistedState,
  type PersistedSlices,
} from '@infrastructure/persistence.middleware';

const rootReducer = combineReducers({
  product: productReducer,
  checkout: checkoutReducer,
  payment: paymentReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

/**
 * Whitelist: only checkout is persisted. Product stock is fetched fresh on every load, and
 * payment (card draft, identification and result) stays in memory so it never reaches localStorage.
 */
const PERSISTED_SLICES: PersistedSlices<RootState> = {
  checkout: isCheckoutState,
};

export type CreateAppStoreOptions = {
  container: Container;
  preloadedState?: Partial<RootState>;
};

export function createAppStore({ container, preloadedState }: CreateAppStoreOptions) {
  const persistence = { storage: container.storage, slices: PERSISTED_SLICES };
  const rehydrated = loadPersistedState<RootState>(persistence);

  return configureStore({
    reducer: rootReducer,
    preloadedState: { ...rehydrated, ...preloadedState },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: { extraArgument: container.useCases } }).concat(
        createPersistenceMiddleware<RootState>(persistence),
      ),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
