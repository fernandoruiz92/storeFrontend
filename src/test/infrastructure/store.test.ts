import { initialCheckoutState, selectProduct } from '@presentation/state/checkout.slice';
import { initialProductState } from '@presentation/state/product.slice';
import { PERSISTENCE_KEY, PERSISTENCE_VERSION } from '@infrastructure/persistence.middleware';
import { MemoryStorage } from '../memory-storage';
import { createTestContainer } from '../test-container';
import { buildProduct } from '../fixtures';
import { createAppStore } from '@infrastructure/store';

const product = buildProduct();

describe('createAppStore', () => {
  it('starts with the initial state', () => {
    const store = createAppStore({ container: createTestContainer() });
    expect(store.getState()).toEqual({
      product: initialProductState,
      checkout: initialCheckoutState,
    });
  });

  it('uses store:v2 and version 2', () => {
    expect(PERSISTENCE_KEY).toBe('store:v2');
    expect(PERSISTENCE_VERSION).toBe(2);
  });

  it('persists only the checkout slice with the whole product', () => {
    const storage = new MemoryStorage();
    const store = createAppStore({ container: createTestContainer({ storage }) });
    store.dispatch(selectProduct(product));
    expect(storage.load('store:v2')).toEqual({
      version: 2,
      state: { checkout: { selectedProduct: product } },
    });
  });

  it('rehydrates a valid selectedProduct from store:v2', () => {
    const storage = new MemoryStorage();
    storage.save('store:v2', { version: 2, state: { checkout: { selectedProduct: product } } });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout.selectedProduct).toEqual(product);
    expect(store.getState().product).toEqual(initialProductState);
  });

  it('starts from the initial state when selectedProduct is invalid', () => {
    const storage = new MemoryStorage();
    storage.save('store:v2', {
      version: 2,
      state: { checkout: { selectedProduct: { ...product, price: 'free' } } },
    });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout).toEqual(initialCheckoutState);
  });

  it('ignores store:v1', () => {
    const storage = new MemoryStorage();
    storage.save('store:v1', { version: 1, state: { checkout: { selectedProductId: 'p-1' } } });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout).toEqual(initialCheckoutState);
    expect(storage.load('store:v1')).toBeDefined();
  });

  it('lets preloadedState override rehydrated state', () => {
    const storage = new MemoryStorage();
    storage.save('store:v2', { version: 2, state: { checkout: { selectedProduct: product } } });
    const other = buildProduct({ id: 'p-2' });
    const store = createAppStore({
      container: createTestContainer({ storage }),
      preloadedState: { checkout: { selectedProduct: other } },
    });
    expect(store.getState().checkout.selectedProduct).toEqual(other);
  });
});
