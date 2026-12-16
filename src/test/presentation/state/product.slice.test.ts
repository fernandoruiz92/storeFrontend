import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import { createAppStore, type RootState } from '@infrastructure/store';
import { testProducts } from '../../fixtures';
import { createTestContainer } from '../../test-container';
import {
  fetchProducts,
  initialProductState,
  productReducer,
  selectProductById,
  selectProductError,
  selectProducts,
  selectProductStatus,
} from '@presentation/state/product.slice';

describe('product reducer', () => {
  it('sets loading on pending and clears the previous error', () => {
    const state = productReducer(
      { ...initialProductState, status: 'failed', error: { code: 'X', message: 'x' } },
      { type: fetchProducts.pending.type },
    );
    expect(state).toEqual({ items: [], status: 'loading', error: null });
  });

  it('stores items on fulfilled', () => {
    const state = productReducer(initialProductState, {
      type: fetchProducts.fulfilled.type,
      payload: testProducts,
    });
    expect(state).toEqual({ items: testProducts, status: 'succeeded', error: null });
  });

  it('stores the rejectWithValue payload on rejected', () => {
    const state = productReducer(initialProductState, {
      type: fetchProducts.rejected.type,
      payload: { code: 'NETWORK_ERROR', message: 'down' },
      error: { message: 'Rejected' },
    });
    expect(state.status).toBe('failed');
    expect(state.error).toEqual({ code: 'NETWORK_ERROR', message: 'down' });
  });

  it('falls back to an unexpected error when there is no payload', () => {
    const withMessage = productReducer(initialProductState, {
      type: fetchProducts.rejected.type,
      error: { message: 'crash' },
    });
    expect(withMessage.error).toEqual({ code: 'UNEXPECTED_ERROR', message: 'crash' });
    const withoutMessage = productReducer(initialProductState, {
      type: fetchProducts.rejected.type,
      error: {},
    });
    expect(withoutMessage.error?.code).toBe('UNEXPECTED_ERROR');
  });
});

describe('fetchProducts thunk', () => {
  it('dispatches fulfilled with the products on success', async () => {
    const container = createTestContainer();
    const store = createAppStore({ container });
    const action = await store.dispatch(fetchProducts());
    expect(fetchProducts.fulfilled.match(action)).toBe(true);
    expect(store.getState().product).toEqual({
      items: testProducts,
      status: 'succeeded',
      error: null,
    });
  });

  it('dispatches rejectWithValue({ code, message }) on failure', async () => {
    const container = createTestContainer({
      findAll: jest.fn(async () => Result.fail(new NetworkError('offline'))),
    });
    const store = createAppStore({ container });
    const action = await store.dispatch(fetchProducts());
    expect(fetchProducts.rejected.match(action)).toBe(true);
    expect(action.payload).toEqual({ code: 'NETWORK_ERROR', message: 'offline' });
    expect(store.getState().product.status).toBe('failed');
  });

  it('does not start a second request while one is loading', async () => {
    const container = createTestContainer();
    const store = createAppStore({ container });
    const first = store.dispatch(fetchProducts());
    const second = store.dispatch(fetchProducts());
    await Promise.all([first, second]);
    expect(container.findAll).toHaveBeenCalledTimes(1);
  });
});

describe('product selectors', () => {
  const state = {
    product: { items: testProducts, status: 'succeeded', error: null },
    checkout: { selectedProductId: null },
  } as RootState;

  it('select items, status and error', () => {
    expect(selectProducts(state)).toBe(testProducts);
    expect(selectProductStatus(state)).toBe('succeeded');
    expect(selectProductError(state)).toBeNull();
  });

  it('selectProductById finds a product or returns undefined', () => {
    expect(selectProductById(state, 'p-1')?.name).toBe('Audífonos');
    expect(selectProductById(state, 'missing')).toBeUndefined();
    expect(selectProductById(state, null)).toBeUndefined();
  });
});
