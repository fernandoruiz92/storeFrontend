import {
  initialCheckoutState,
  initialPaymentState,
  selectProduct,
  setCheckoutStep,
  updateCard,
  updateDelivery,
} from '@presentation/state/checkout.slice';
import { initialProductState } from '@presentation/state/product.slice';
import { PERSISTENCE_KEY, PERSISTENCE_VERSION } from '@infrastructure/persistence.middleware';
import { MemoryStorage } from '../memory-storage';
import { createTestContainer } from '../test-container';
import { buildCard, buildDelivery, buildProduct } from '../fixtures';
import { createAppStore } from '@infrastructure/store';

const product = buildProduct();
const delivery = buildDelivery();
const card = buildCard();

function storageWith(checkout: unknown) {
  const storage = new MemoryStorage();
  storage.save('store:v3', { version: 3, state: { checkout } });
  return storage;
}

describe('createAppStore', () => {
  it('starts with the initial state', () => {
    const store = createAppStore({ container: createTestContainer() });
    expect(store.getState()).toEqual({
      product: initialProductState,
      checkout: initialCheckoutState,
      payment: initialPaymentState,
    });
  });

  it('uses store:v3 and version 3', () => {
    expect(PERSISTENCE_KEY).toBe('store:v3');
    expect(PERSISTENCE_VERSION).toBe(3);
  });

  it('persists only the checkout slice with the product, the delivery and the step', () => {
    const storage = new MemoryStorage();
    const store = createAppStore({ container: createTestContainer({ storage }) });
    store.dispatch(selectProduct(product));
    store.dispatch(updateDelivery(delivery));
    store.dispatch(setCheckoutStep('summary'));
    expect(storage.load('store:v3')).toEqual({
      version: 3,
      state: { checkout: { selectedProduct: product, delivery, step: 'summary' } },
    });
  });

  it('never writes any card field to store:v3', () => {
    const storage = new MemoryStorage();
    const store = createAppStore({ container: createTestContainer({ storage }) });
    store.dispatch(selectProduct(product));
    store.dispatch(updateCard(card));
    store.dispatch(updateDelivery({ city: 'Cali' }));

    expect(store.getState().payment.card).toEqual(card);
    const saved = JSON.stringify(storage.load('store:v3'));
    expect(saved).not.toContain('payment');
    for (const value of Object.values(card)) {
      expect(saved).not.toContain(value);
    }
  });

  it('rehydrates a valid checkout from store:v3 and starts with an empty card', () => {
    const checkout = { selectedProduct: product, delivery, step: 'form' };
    const store = createAppStore({
      container: createTestContainer({ storage: storageWith(checkout) }),
    });
    expect(store.getState().checkout).toEqual(checkout);
    expect(store.getState().payment).toEqual(initialPaymentState);
    expect(store.getState().product).toEqual(initialProductState);
  });

  it.each([
    [
      'an invalid selectedProduct',
      { selectedProduct: { ...product, price: 'free' }, delivery, step: 'idle' },
    ],
    ['a missing delivery', { selectedProduct: product, step: 'idle' }],
    [
      'a delivery without a field',
      { selectedProduct: product, delivery: { ...delivery, notes: undefined }, step: 'idle' },
    ],
    [
      'a delivery with a number',
      { selectedProduct: product, delivery: { ...delivery, phone: 300 }, step: 'idle' },
    ],
    ['an unknown step', { selectedProduct: product, delivery, step: 'paid' }],
    ['a missing step', { selectedProduct: product, delivery }],
  ])('starts from the initial state with %s', (_label, checkout) => {
    const store = createAppStore({
      container: createTestContainer({ storage: storageWith(checkout) }),
    });
    expect(store.getState().checkout).toEqual(initialCheckoutState);
  });

  it('ignores store:v2 and does not delete it', () => {
    const storage = new MemoryStorage();
    storage.save('store:v2', { version: 2, state: { checkout: { selectedProduct: product } } });
    const store = createAppStore({ container: createTestContainer({ storage }) });
    expect(store.getState().checkout).toEqual(initialCheckoutState);
    expect(storage.load('store:v2')).toBeDefined();
  });

  it('lets preloadedState override rehydrated state', () => {
    const storage = storageWith({ selectedProduct: product, delivery, step: 'idle' });
    const other = buildProduct({ id: 'p-2' });
    const store = createAppStore({
      container: createTestContainer({ storage }),
      preloadedState: { checkout: { ...initialCheckoutState, selectedProduct: other } },
    });
    expect(store.getState().checkout.selectedProduct).toEqual(other);
  });
});
