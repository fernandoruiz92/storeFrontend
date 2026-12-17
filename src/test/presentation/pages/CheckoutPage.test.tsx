import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EMPTY_CARD_FORM } from '@domain/payment';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';
import { appRoutes } from '@presentation/App';
import { CheckoutPage } from '@presentation/pages/CheckoutPage';
import type { CheckoutStep } from '@presentation/state/checkout.slice';
import { buildCard, buildDelivery, buildProduct } from '../../fixtures';
import { MemoryStorage } from '../../memory-storage';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer } from '../../test-container';

// Same key the persistence middleware uses. Presentation code never imports infrastructure.
const PERSISTENCE_KEY = 'store:v3';

const product = buildProduct({ name: 'Camisa azul', price: { amount: 89_900, currency: 'COP' } });
const delivery = buildDelivery();
const card = buildCard();

function storageWith(checkout: unknown) {
  const storage = new MemoryStorage();
  storage.save(PERSISTENCE_KEY, { version: 3, state: { checkout } });
  return storage;
}

/** Simulates a reload: the store is rebuilt from storage, so the card starts empty. */
function reloadAt(step: CheckoutStep) {
  const dependencies = createTestContainer({
    storage: storageWith({ selectedProduct: product, delivery, step }),
  });
  return renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });
}

describe('CheckoutPage', () => {
  it('redirects to / when there is no selection', async () => {
    const { router } = renderWithProviders(null, { routes: appRoutes, route: '/checkout' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  });

  it('shows the product restored from store:v3 without calling the repository', () => {
    const dependencies = createTestContainer({
      storage: storageWith({ selectedProduct: product, delivery, step: 'idle' }),
    });
    renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });

    expect(screen.getByRole('heading', { name: 'Pago con tarjeta' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Camisa azul' })).toHaveAttribute(
      'src',
      product.imageUrl,
    );
    expect(screen.getByText('Camisa azul')).toBeInTheDocument();
    expect(screen.getByText(/\$\s89\.900/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dependencies.findPage).not.toHaveBeenCalled();
  });

  it('disables the pay button when the product is out of stock', () => {
    renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      preloadedState: {
        checkout: { selectedProduct: { ...product, stock: 0 }, delivery, step: 'idle' },
      },
    });
    expect(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' })).toBeDisabled();
  });

  it('opens the payment form when the pay button is pressed', async () => {
    const user = userEvent.setup();
    const { store } = renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      preloadedState: { checkout: { selectedProduct: product, delivery, step: 'idle' } },
    });
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));
    expect(store.getState().checkout.step).toBe('form');
    expect(screen.getByRole('dialog', { name: 'Datos de pago' })).toBeInTheDocument();
  });

  it('redirects to / when the stored checkout is corrupt', async () => {
    const dependencies = createTestContainer({
      storage: storageWith({ selectedProduct: product }),
    });
    const { router, store } = renderWithProviders(null, {
      routes: appRoutes,
      route: '/checkout',
      dependencies,
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(store.getState().checkout.selectedProduct).toBeNull();
  });

  it('reopens the form after a reload with the delivery prefilled and an empty card', () => {
    const { store } = reloadAt('form');
    const dialog = screen.getByRole('dialog', { name: 'Datos de pago' });
    expect(within(dialog).getByLabelText('Nombre completo')).toHaveValue(delivery.fullName);
    expect(within(dialog).getByLabelText('Ciudad')).toHaveValue(delivery.city);
    expect(within(dialog).getByLabelText('Número de tarjeta')).toHaveValue('');
    expect(store.getState().payment.card).toEqual(EMPTY_CARD_FORM);
  });

  it.each(['summary', 'confirm'] as const)(
    'goes back to the form after a reload on %s because the card is gone',
    async (step) => {
      const { store } = reloadAt(step);
      await waitFor(() => expect(store.getState().checkout.step).toBe('form'));
      expect(screen.queryByRole('dialog', { name: /Resumen|Confirma/ })).not.toBeInTheDocument();
      const dialog = screen.getByRole('dialog', { name: 'Datos de pago' });
      expect(within(dialog).getByLabelText('Dirección')).toHaveValue(delivery.address);
      expect(within(dialog).getByLabelText('Número de tarjeta')).toHaveValue('');
    },
  );

  it('keeps the summary open when the card in memory is valid', () => {
    renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      preloadedState: {
        checkout: { selectedProduct: product, delivery, step: 'summary' },
        payment: { card },
      },
    });
    expect(screen.getByRole('dialog', { name: 'Resumen del pago' })).toBeInTheDocument();
  });

  it('choosing another product clears the card, keeps the delivery and leaves the flow closed', async () => {
    const user = userEvent.setup();
    const { store, router } = renderWithProviders(null, {
      routes: appRoutes,
      route: '/',
      preloadedState: {
        checkout: { selectedProduct: product, delivery, step: 'summary' },
        payment: { card },
      },
    });
    const [firstButton] = await screen.findAllByRole('button', { name: 'Pagar con tarjeta' });
    await user.click(firstButton!);

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(store.getState().payment.card).toEqual(EMPTY_CARD_FORM);
    expect(store.getState().checkout.delivery).toEqual(delivery);
    expect(store.getState().checkout.step).toBe('idle');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never writes card data to localStorage["store:v3"]', async () => {
    const user = userEvent.setup();
    const dependencies = createTestContainer({ storage: new LocalStorageAdapter() });
    renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      dependencies,
      preloadedState: { checkout: { selectedProduct: product, delivery, step: 'idle' } },
    });
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));
    await user.type(screen.getByLabelText('Número de tarjeta'), '5555555555554444');
    await user.type(screen.getByLabelText('Titular'), 'Pedro Pérez');
    await user.type(screen.getByLabelText('Vencimiento (MM/AA)'), '1134');
    await user.type(screen.getByLabelText('CVC'), '987');
    await user.type(screen.getByLabelText('Notas (opcional)'), 'Portería');

    const saved = window.localStorage.getItem(PERSISTENCE_KEY);
    expect(saved).toContain('Portería');
    for (const value of ['5555555555554444', '4444', 'Pedro Pérez', '11/34', '987']) {
      expect(saved).not.toContain(value);
    }
  });
});
