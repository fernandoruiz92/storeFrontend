import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Page, Product } from '@domain/product';
import { createAppStore, type RootState } from '@infrastructure/store';
import { buildMeta, buildPage, buildProduct, testProducts } from '../../fixtures';
import { createTestContainer, type FindPageMock } from '../../test-container';
import {
  fetchProducts,
  initialProductState,
  productReducer,
  selectProductError,
  selectProductMeta,
  selectProducts,
  selectProductStatus,
} from '@presentation/state/product.slice';
import { initialCheckoutState, initialPaymentState } from '@presentation/state/checkout.slice';

const query = { page: 1 };
const pending = (requestId: string) => fetchProducts.pending(requestId, query);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('product reducer', () => {
  it('sets loading on pending, clears the error and tracks the request id', () => {
    const state = productReducer(
      { ...initialProductState, status: 'failed', error: { code: 'X', message: 'x' } },
      pending('r1'),
    );
    expect(state).toEqual({ ...initialProductState, status: 'loading', currentRequestId: 'r1' });
  });

  it('stores items and meta on fulfilled for the current request', () => {
    const page = buildPage(testProducts, { totalPages: 3 });
    const loading = productReducer(initialProductState, pending('r1'));
    const state = productReducer(loading, fetchProducts.fulfilled(page, 'r1', query));
    expect(state).toEqual({
      items: page.items,
      meta: page.meta,
      status: 'succeeded',
      error: null,
      currentRequestId: null,
    });
  });

  it('ignores a fulfilled response from an older request', () => {
    let state = productReducer(initialProductState, pending('old'));
    state = productReducer(state, pending('new'));
    state = productReducer(state, fetchProducts.fulfilled(buildPage(), 'old', query));
    expect(state.status).toBe('loading');
    expect(state.items).toEqual([]);
    expect(state.currentRequestId).toBe('new');
  });

  it('ignores a rejected response from an older request', () => {
    let state = productReducer(initialProductState, pending('old'));
    state = productReducer(state, pending('new'));
    state = productReducer(
      state,
      fetchProducts.rejected(null, 'old', query, { code: 'NETWORK_ERROR', message: 'down' }),
    );
    expect(state.status).toBe('loading');
    expect(state.error).toBeNull();
  });

  it('stores the rejectWithValue payload on rejected', () => {
    const loading = productReducer(initialProductState, pending('r1'));
    const state = productReducer(
      loading,
      fetchProducts.rejected(null, 'r1', query, { code: 'NETWORK_ERROR', message: 'down' }),
    );
    expect(state.status).toBe('failed');
    expect(state.error).toEqual({ code: 'NETWORK_ERROR', message: 'down' });
    expect(state.currentRequestId).toBeNull();
  });

  it('falls back to an unexpected error when there is no payload', () => {
    const loading = productReducer(initialProductState, pending('r1'));
    const withMessage = productReducer(
      loading,
      fetchProducts.rejected(new Error('crash'), 'r1', query),
    );
    expect(withMessage.error).toEqual({ code: 'UNEXPECTED_ERROR', message: 'crash' });
    const withoutMessage = productReducer(loading, {
      type: fetchProducts.rejected.type,
      meta: { requestId: 'r1' },
      error: {},
    });
    expect(withoutMessage.error?.code).toBe('UNEXPECTED_ERROR');
  });
});

describe('fetchProducts thunk', () => {
  it('passes the query to the use case and stores the page', async () => {
    const container = createTestContainer();
    const store = createAppStore({ container });
    const action = await store.dispatch(fetchProducts({ page: 2, filter: 'camisa' }));
    expect(fetchProducts.fulfilled.match(action)).toBe(true);
    expect(container.findPage).toHaveBeenCalledWith({ page: 2, filter: 'camisa' });
    expect(store.getState().product).toEqual({
      items: testProducts,
      meta: buildMeta(),
      status: 'succeeded',
      error: null,
      currentRequestId: null,
    });
  });

  it('dispatches rejectWithValue({ code, message }) on failure', async () => {
    const container = createTestContainer({
      findPage: (jest.fn() as FindPageMock).mockResolvedValue(
        Result.fail(new NetworkError('offline')),
      ),
    });
    const store = createAppStore({ container });
    const action = await store.dispatch(fetchProducts(query));
    expect(fetchProducts.rejected.match(action)).toBe(true);
    expect(action.payload).toEqual({ code: 'NETWORK_ERROR', message: 'offline' });
    expect(store.getState().product.status).toBe('failed');
  });

  it('starts a new request while another is in flight and keeps the latest response', async () => {
    const slow = deferred<Result<Page<Product>>>();
    const latest = buildPage([buildProduct({ id: 'new', name: 'Nuevo' })]);
    const findPage = (jest.fn() as FindPageMock)
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(Result.ok(latest));
    const store = createAppStore({ container: createTestContainer({ findPage }) });

    const first = store.dispatch(fetchProducts({ page: 1, filter: 'a' }));
    await store.dispatch(fetchProducts({ page: 1, filter: 'ab' }));
    slow.resolve(Result.ok(buildPage()));
    await first;

    expect(findPage).toHaveBeenCalledTimes(2);
    expect(store.getState().product.items).toEqual(latest.items);
    expect(store.getState().product.status).toBe('succeeded');
  });
});

describe('product selectors', () => {
  const meta = buildMeta();
  const state = {
    product: { ...initialProductState, items: testProducts, meta, status: 'succeeded' },
    checkout: initialCheckoutState,
    payment: initialPaymentState,
  } as RootState;

  it('select items, meta, status and error', () => {
    expect(selectProducts(state)).toBe(testProducts);
    expect(selectProductMeta(state)).toBe(meta);
    expect(selectProductStatus(state)).toBe('succeeded');
    expect(selectProductError(state)).toBeNull();
  });
});
