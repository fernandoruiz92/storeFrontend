import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appRoutes } from '@presentation/App';
import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Product } from '@domain/product';
import { testProducts } from '../../fixtures';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer } from '../../test-container';
import { SKELETON_COUNT } from '@presentation/pages/ProductListPage';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderCatalog(
  findAll: jest.Mock<Promise<Result<Product[]>>, []> = jest.fn(async () => Result.ok(testProducts)),
) {
  const dependencies = createTestContainer({ findAll });
  return renderWithProviders(null, { routes: appRoutes, route: '/', dependencies });
}

describe('ProductListPage', () => {
  it('shows skeletons while loading', async () => {
    const pending = deferred<Result<Product[]>>();
    renderCatalog(jest.fn(() => pending.promise));

    expect(screen.getByRole('status')).toHaveTextContent('Cargando productos');
    expect(screen.getAllByTestId('product-card-skeleton')).toHaveLength(SKELETON_COUNT);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();

    pending.resolve(Result.ok(testProducts));
    expect(await screen.findAllByRole('article')).toHaveLength(testProducts.length);
    expect(screen.queryByTestId('product-card-skeleton')).not.toBeInTheDocument();
  });

  it('shows one card per product', async () => {
    renderCatalog();
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole('heading', { name: 'Audífonos' })).toBeInTheDocument();
  });

  it('shows the empty catalog message', async () => {
    renderCatalog(jest.fn(async () => Result.ok([])));
    expect(await screen.findByText(/No hay productos disponibles/)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('shows the error state and retries the request', async () => {
    const findAll = jest
      .fn<Promise<Result<Product[]>>, []>()
      .mockResolvedValueOnce(Result.fail(new NetworkError('Sin conexión')))
      .mockResolvedValueOnce(Result.ok(testProducts));
    renderCatalog(findAll);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No pudimos cargar los productos.');
    expect(alert).toHaveTextContent('Sin conexión');

    await userEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(findAll).toHaveBeenCalledTimes(2);
  });

  it('disables "Pagar con tarjeta" for products without stock', async () => {
    renderCatalog();
    const cards = await screen.findAllByRole('article');
    expect(within(cards[0]!).getByRole('button', { name: 'Pagar con tarjeta' })).toBeEnabled();
    expect(within(cards[1]!).getByRole('button', { name: 'Pagar con tarjeta' })).toBeDisabled();
  });

  it('stores the selection and navigates to /checkout showing the product name', async () => {
    const { store, router } = renderCatalog();
    const cards = await screen.findAllByRole('article');

    await userEvent.click(within(cards[0]!).getByRole('button', { name: 'Pagar con tarjeta' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(store.getState().checkout.selectedProductId).toBe('p-1');
    expect(await screen.findByRole('heading', { name: 'Pago con tarjeta' })).toBeInTheDocument();
    expect(screen.getByText('Audífonos')).toBeInTheDocument();
  });
});
