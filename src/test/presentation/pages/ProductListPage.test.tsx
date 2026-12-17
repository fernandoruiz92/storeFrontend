import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appRoutes } from '@presentation/App';
import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Page, Product, ProductQuery } from '@domain/product';
import { buildPage, buildProduct, testProducts } from '../../fixtures';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer, type FindPageMock } from '../../test-container';
import { SEARCH_DEBOUNCE_MS, SKELETON_COUNT } from '@presentation/pages/ProductListPage';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Fake backend: answers every query with `items` on the requested page of `totalPages`. */
function backend(totalPages: number, items: Product[] = testProducts): FindPageMock {
  return jest.fn(async (query: ProductQuery) =>
    Result.ok(buildPage(items, { page: query.page, totalPages })),
  );
}

function renderCatalog(route = '/', findPage: FindPageMock = backend(1)) {
  const dependencies = createTestContainer({ findPage });
  return renderWithProviders(null, { routes: appRoutes, route, dependencies });
}

const searchBox = () => screen.getByRole('searchbox', { name: 'Buscar productos' });

describe('ProductListPage', () => {
  it('requests page 1 without filter and shows skeletons while loading', async () => {
    const pending = deferred<Result<Page<Product>>>();
    const findPage = (jest.fn() as FindPageMock).mockReturnValue(pending.promise);
    renderCatalog('/', findPage);

    expect(findPage).toHaveBeenCalledWith({ page: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando productos');
    expect(screen.getAllByTestId('product-card-skeleton')).toHaveLength(SKELETON_COUNT);
    expect(searchBox()).toBeInTheDocument();

    pending.resolve(Result.ok(buildPage()));
    expect(await screen.findAllByRole('article')).toHaveLength(testProducts.length);
    expect(screen.queryByTestId('product-card-skeleton')).not.toBeInTheDocument();
  });

  it('shows one card per product with its SKU and hides the paginator with one page', async () => {
    renderCatalog();
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole('heading', { name: 'Audífonos' })).toBeInTheDocument();
    expect(within(cards[0]!).getByText('SKU: AUD-001')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Paginación' })).not.toBeInTheDocument();
  });

  it('requests the page in ?page=2 and shows "Página 2 de 3"', async () => {
    const findPage = backend(3);
    renderCatalog('/?page=2', findPage);
    const nav = await screen.findByRole('navigation', { name: 'Paginación' });
    expect(findPage).toHaveBeenCalledWith({ page: 2 });
    expect(within(nav).getByText('Página 2 de 3')).toBeInTheDocument();
  });

  it('restores page and filter from the URL, with the filter written in the search box', async () => {
    const findPage = backend(3);
    renderCatalog('/?page=2&filter=camisa', findPage);
    await screen.findAllByRole('article');
    expect(findPage).toHaveBeenCalledTimes(1);
    expect(findPage).toHaveBeenCalledWith({ page: 2, filter: 'camisa' });
    expect(searchBox()).toHaveValue('camisa');
  });

  it('moves with "Siguiente" and "Anterior" using push, and Back returns to page 1', async () => {
    const findPage = backend(3);
    const { router } = renderCatalog('/', findPage);
    await screen.findAllByRole('article');
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(router.state.location.search).toBe('?page=2'));
    expect(router.state.historyAction).toBe('PUSH');
    expect(findPage).toHaveBeenLastCalledWith({ page: 2 });
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Página 3 de 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(router.state.historyAction).toBe('PUSH');
  });

  it('goes back to page 1 with the browser Back button', async () => {
    const findPage = backend(3);
    const { router } = renderCatalog('/', findPage);
    await screen.findAllByRole('article');

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();

    await act(() => router.navigate(-1));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(findPage).toHaveBeenLastCalledWith({ page: 1 });
    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument();
  });

  it.each(['abc', '0', '1.5'])(
    'replaces ?page=%s with / without requesting that page',
    async (page) => {
      const findPage = backend(1);
      const { router } = renderCatalog(`/?page=${page}`, findPage);
      await waitFor(() => expect(router.state.location.search).toBe(''));
      expect(router.state.historyAction).toBe('REPLACE');
      await screen.findAllByRole('article');
      expect(findPage).toHaveBeenCalledTimes(1);
      expect(findPage).toHaveBeenCalledWith({ page: 1 });
    },
  );

  it('keeps the filter when it drops an invalid page', async () => {
    const findPage = backend(1);
    const { router } = renderCatalog('/?page=abc&filter=camisa', findPage);
    await waitFor(() => expect(router.state.location.search).toBe('?filter=camisa'));
    await screen.findAllByRole('article');
    expect(findPage).toHaveBeenCalledTimes(1);
    expect(findPage).toHaveBeenCalledWith({ page: 1, filter: 'camisa' });
  });

  it('replaces ?page=9 with the last page when there are 3 pages', async () => {
    const findPage: FindPageMock = jest.fn(async (query: ProductQuery) =>
      Result.ok(buildPage(query.page > 3 ? [] : testProducts, { page: query.page, totalPages: 3 })),
    );
    const { router } = renderCatalog('/?page=9', findPage);
    await waitFor(() => expect(router.state.location.search).toBe('?page=3'));
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await screen.findByText('Página 3 de 3')).toBeInTheDocument();
    expect(findPage.mock.calls.map(([query]) => query)).toEqual([{ page: 9 }, { page: 3 }]);
  });

  it('does not correct the page when the result has 0 pages', async () => {
    const findPage = backend(0, []);
    const { router } = renderCatalog('/?page=4', findPage);
    expect(await screen.findByText(/No hay productos disponibles/)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=4');
    expect(findPage).toHaveBeenCalledTimes(1);
  });

  describe('search', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    it('makes one request 300 ms after the last key, trimmed and on page 1, using replace', async () => {
      const findPage = backend(3);
      const { router } = renderCatalog('/?page=2', findPage);
      await screen.findAllByRole('article');
      findPage.mockClear();

      await user().type(searchBox(), '  camisa ');
      act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
      expect(findPage).not.toHaveBeenCalled();
      expect(router.state.location.search).toBe('?page=2');

      act(() => jest.advanceTimersByTime(1));
      await waitFor(() => expect(router.state.location.search).toBe('?filter=camisa'));
      expect(router.state.historyAction).toBe('REPLACE');
      expect(findPage).toHaveBeenCalledTimes(1);
      expect(findPage).toHaveBeenCalledWith({ page: 1, filter: 'camisa' });
      expect(searchBox()).toHaveValue('  camisa ');
    });

    it('removes the filter from the URL and the request when the text is erased', async () => {
      const findPage = backend(1);
      const { router } = renderCatalog('/?filter=camisa', findPage);
      await screen.findAllByRole('article');
      findPage.mockClear();

      await user().clear(searchBox());
      act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
      await waitFor(() => expect(router.state.location.search).toBe(''));
      expect(findPage).toHaveBeenCalledTimes(1);
      expect(findPage).toHaveBeenCalledWith({ page: 1 });
    });

    it('syncs the search box when the URL filter changes from outside', async () => {
      const findPage = backend(1);
      const { router } = renderCatalog('/?filter=camisa', findPage);
      await screen.findAllByRole('article');

      await act(() => router.navigate('/?filter=pantalon'));
      expect(searchBox()).toHaveValue('pantalon');
      act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
      expect(router.state.location.search).toBe('?filter=pantalon');
      expect(findPage).toHaveBeenLastCalledWith({ page: 1, filter: 'pantalon' });
    });
  });

  it('shows "no results" for a search and "Limpiar búsqueda" goes back to the full catalog', async () => {
    const findPage: FindPageMock = jest.fn(async (query: ProductQuery) =>
      Result.ok(query.filter ? buildPage([], { totalPages: 0 }) : buildPage()),
    );
    const { router } = renderCatalog('/?filter=zzz', findPage);

    expect(await screen.findByText('No encontramos productos para "zzz".')).toBeInTheDocument();
    expect(screen.queryByText(/No hay productos disponibles/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));

    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(searchBox()).toHaveValue('');
    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(findPage).toHaveBeenLastCalledWith({ page: 1 });
  });

  it('shows the empty catalog message without a filter', async () => {
    renderCatalog('/', backend(0, []));
    expect(await screen.findByText(/No hay productos disponibles/)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(searchBox()).toBeInTheDocument();
  });

  it('shows the error state and "Reintentar" repeats the same page and filter', async () => {
    const findPage = (jest.fn() as FindPageMock)
      .mockResolvedValueOnce(Result.fail(new NetworkError('Sin conexión')))
      .mockResolvedValueOnce(Result.ok(buildPage(testProducts, { page: 2, totalPages: 2 })));
    renderCatalog('/?page=2&filter=camisa', findPage);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No pudimos cargar los productos.');
    expect(alert).toHaveTextContent('Sin conexión');
    expect(searchBox()).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(findPage).toHaveBeenCalledTimes(2);
    expect(findPage).toHaveBeenNthCalledWith(2, { page: 2, filter: 'camisa' });
  });

  it('disables "Pagar" for products without stock', async () => {
    renderCatalog();
    const cards = await screen.findAllByRole('article');
    expect(within(cards[0]!).getByRole('button', { name: 'Pagar' })).toBeEnabled();
    expect(within(cards[1]!).getByRole('button', { name: 'Pagar' })).toBeDisabled();
  });

  it('stores the whole product and navigates to /checkout from page 2', async () => {
    const product = buildProduct({ id: 'p-7', name: 'Camisa azul', sku: 'CAM-007' });
    const { store, router } = renderCatalog('/?page=2', backend(2, [product]));
    const [card] = await screen.findAllByRole('article');

    await userEvent.click(within(card!).getByRole('button', { name: 'Pagar' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(store.getState().checkout.selectedProduct).toEqual(product);
    expect(store.getState().checkout.catalogSearch).toBe('?page=2');
    expect(await screen.findByRole('heading', { name: 'Pago con tarjeta' })).toBeInTheDocument();
    expect(screen.getByText('Camisa azul')).toBeInTheDocument();
  });
});
