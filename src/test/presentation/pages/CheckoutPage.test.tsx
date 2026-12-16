import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appRoutes } from '@presentation/App';
import type { Product } from '@domain/product';
import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import { testProducts } from '../../fixtures';
import { MemoryStorage } from '../../memory-storage';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer } from '../../test-container';

// Same key the persistence middleware uses. Presentation code never imports infrastructure.
const PERSISTENCE_KEY = 'store:v1';

function storageWithSelection(selectedProductId: string) {
  const storage = new MemoryStorage();
  storage.save(PERSISTENCE_KEY, { version: 1, state: { checkout: { selectedProductId } } });
  return storage;
}

describe('CheckoutPage', () => {
  it('redirects to / when there is no selection', async () => {
    const { router } = renderWithProviders(null, { routes: appRoutes, route: '/checkout' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  });

  it('restores the selected product after a reload (persisted store:v1)', async () => {
    const dependencies = createTestContainer({ storage: storageWithSelection('p-1') });
    renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });

    expect(screen.getByRole('status')).toHaveTextContent('Cargando producto');
    expect(await screen.findByText('Audífonos')).toBeInTheDocument();
    expect(dependencies.findAll).toHaveBeenCalledTimes(1);
  });

  it('uses products already in the store without fetching again', () => {
    const dependencies = createTestContainer();
    renderWithProviders(null, {
      routes: appRoutes,
      route: '/checkout',
      dependencies,
      preloadedState: {
        product: { items: testProducts, status: 'succeeded', error: null },
        checkout: { selectedProductId: 'p-1' },
      },
    });
    expect(screen.getByText('Audífonos')).toBeInTheDocument();
    expect(dependencies.findAll).not.toHaveBeenCalled();
  });

  it('clears a stale selection and goes back to /', async () => {
    const dependencies = createTestContainer({ storage: storageWithSelection('gone') });
    const { router, store } = renderWithProviders(null, {
      routes: appRoutes,
      route: '/checkout',
      dependencies,
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(store.getState().checkout.selectedProductId).toBeNull();
  });

  it('shows an error with retry when products cannot be loaded', async () => {
    const findAll = jest
      .fn<Promise<Result<Product[]>>, []>()
      .mockResolvedValueOnce(Result.fail(new NetworkError()))
      .mockResolvedValueOnce(Result.ok(testProducts));
    const dependencies = createTestContainer({ storage: storageWithSelection('p-1'), findAll });
    renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });

    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Audífonos')).toBeInTheDocument();
  });
});
