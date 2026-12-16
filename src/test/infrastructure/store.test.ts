import { initialCheckoutState, selectProduct } from '@presentation/state/checkout.slice';
import { initialProductState } from '@presentation/state/product.slice';
import { PERSISTENCE_KEY } from '@infrastructure/persistence.middleware';
import { MemoryStorage } from '../memory-storage';
import { createTestContainer } from '../test-container';
import { createAppStore } from '@infrastructure/store';

describe('createAppStore', () => {
  it('starts with the initial state', () => {
    const store = createAppStore({ container: createTestContainer() });
    expect(store.getState()).toEqual({
      product: initialProductState,
      checkout: initialCheckoutState,
    });
  });

  it('persists only the checkout slice under store:v1', () => {
    const storage = new MemoryStorage();
    const store = createAppStore({ container: createTestContainer({ storage }) });
    store.dispatch(selectProduct('p-1'));
    expect(storage.load(PERSISTENCE_KEY)).toEqual({
      version: 1,
      state: { checkout: { selectedProductId: 'p-1' } },
    });
  });

  it('rehydrates checkout from storage', () => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, {
      version: 1,
      state: { checkout: { selectedProductId: 'p-9' } },
    });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout.selectedProductId).toBe('p-9');
    expect(store.getState().product).toEqual(initialProductState);
  });

  it('starts from the initial state when the stored value is corrupt', () => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, { version: 1, state: { checkout: { selectedProductId: 7 } } });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout).toEqual(initialCheckoutState);
  });

  it('lets preloadedState override rehydrated state', () => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, { version: 1, state: { checkout: { selectedProductId: 'a' } } });
    const store = createAppStore({
      container: createTestContainer({ storage }),
      preloadedState: { checkout: { selectedProductId: 'b' } },
    });
    expect(store.getState().checkout.selectedProductId).toBe('b');
  });
});
