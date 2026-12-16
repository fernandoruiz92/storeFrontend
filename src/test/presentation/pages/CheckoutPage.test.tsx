import { screen, waitFor } from '@testing-library/react';
import { appRoutes } from '@presentation/App';
import { buildProduct } from '../../fixtures';
import { MemoryStorage } from '../../memory-storage';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer } from '../../test-container';

// Same key the persistence middleware uses. Presentation code never imports infrastructure.
const PERSISTENCE_KEY = 'store:v2';

const product = buildProduct({ name: 'Camisa azul', price: { amount: 89_900, currency: 'COP' } });

function storageWith(selectedProduct: unknown) {
  const storage = new MemoryStorage();
  storage.save(PERSISTENCE_KEY, { version: 2, state: { checkout: { selectedProduct } } });
  return storage;
}

describe('CheckoutPage', () => {
  it('redirects to / when there is no selection', async () => {
    const { router } = renderWithProviders(null, { routes: appRoutes, route: '/checkout' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  });

  it('shows the product restored from store:v2 without calling the repository', () => {
    const dependencies = createTestContainer({ storage: storageWith(product) });
    renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });

    expect(screen.getByRole('heading', { name: 'Pago con tarjeta' })).toBeInTheDocument();
    expect(screen.getByText('Camisa azul')).toBeInTheDocument();
    expect(screen.getByText(/\$\s89\.900/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute('href', '/');
    expect(dependencies.findPage).not.toHaveBeenCalled();
  });

  it('redirects to / when the stored selectedProduct is corrupt', async () => {
    const dependencies = createTestContainer({ storage: storageWith({ id: 'p-1' }) });
    const { router, store } = renderWithProviders(null, {
      routes: appRoutes,
      route: '/checkout',
      dependencies,
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(store.getState().checkout.selectedProduct).toBeNull();
  });
});
