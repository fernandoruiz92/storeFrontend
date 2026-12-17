import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EMPTY_CARD_FORM } from '@domain/payment';
import { Result } from '@domain/result';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';
import { appRoutes } from '@presentation/App';
import { CheckoutPage } from '@presentation/pages/CheckoutPage';
import type { CheckoutStep } from '@presentation/state/checkout.slice';
import {
  buildCard,
  buildCheckout,
  buildDelivery,
  buildPage,
  buildPayment,
  buildProduct,
  buildTransaction,
  TRANSACTION_ID,
} from '../../fixtures';
import { MemoryStorage } from '../../memory-storage';
import { renderWithProviders } from '../../render-with-providers';
import { createTestContainer } from '../../test-container';

// Same key the persistence middleware uses. Presentation code never imports infrastructure.
const PERSISTENCE_KEY = 'store:v4';

const product = buildProduct({ name: 'Camisa azul', price: { amount: 89_900, currency: 'COP' } });
const delivery = buildDelivery();
const card = buildCard();

function storageWith(checkout: unknown) {
  const storage = new MemoryStorage();
  storage.save(PERSISTENCE_KEY, { version: 4, state: { checkout } });
  return storage;
}

/** Simulates a reload: the store is rebuilt from storage, so the card starts empty. */
function reloadAt(step: CheckoutStep) {
  const dependencies = createTestContainer({
    storage: storageWith(buildCheckout({ selectedProduct: product, delivery, step })),
  });
  return renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });
}

describe('CheckoutPage', () => {
  it('redirects to / when there is no selection', async () => {
    const { router } = renderWithProviders(null, { routes: appRoutes, route: '/checkout' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  });

  it('shows the product restored from store:v4 without calling the repository', () => {
    const dependencies = createTestContainer({
      storage: storageWith(buildCheckout({ selectedProduct: product, delivery })),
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
        checkout: buildCheckout({
          selectedProduct: { ...product, stock: 0 },
          delivery,
          step: 'idle',
        }),
      },
    });
    expect(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' })).toBeDisabled();
  });

  it('opens the payment form when the pay button is pressed', async () => {
    const user = userEvent.setup();
    const { store } = renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      preloadedState: {
        checkout: buildCheckout({ selectedProduct: product, delivery, step: 'idle' }),
      },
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
        checkout: buildCheckout({ selectedProduct: product, delivery, step: 'summary' }),
        payment: buildPayment({ card }),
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
        checkout: buildCheckout({ selectedProduct: product, delivery, step: 'summary' }),
        payment: buildPayment({ card }),
      },
    });
    const [firstButton] = await screen.findAllByRole('button', { name: 'Pagar' });
    await user.click(firstButton!);

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(store.getState().payment.card).toEqual(EMPTY_CARD_FORM);
    expect(store.getState().checkout.delivery).toEqual(delivery);
    expect(store.getState().checkout.step).toBe('idle');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never writes card data to localStorage["store:v4"]', async () => {
    const user = userEvent.setup();
    const dependencies = createTestContainer({ storage: new LocalStorageAdapter() });
    renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      dependencies,
      preloadedState: {
        checkout: buildCheckout({ selectedProduct: product, delivery, step: 'idle' }),
      },
    });
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));
    await user.type(screen.getByLabelText('Número de tarjeta'), '5555555555554444');
    await user.type(screen.getByLabelText('Titular'), 'Pedro Pérez');
    await user.type(screen.getByLabelText('Vencimiento (MM/AA)'), '1134');
    await user.type(screen.getByLabelText('CVC'), '987');
    await user.selectOptions(screen.getByLabelText('Tipo de identificación'), 'PP');
    await user.type(screen.getByLabelText('Número de identificación'), 'XK998877');
    await user.clear(screen.getByLabelText('Ciudad'));
    await user.type(screen.getByLabelText('Ciudad'), 'Pasto');

    const saved = window.localStorage.getItem(PERSISTENCE_KEY);
    expect(saved).toContain('Pasto');
    for (const value of [
      '5555555555554444',
      '4444',
      'Pedro Pérez',
      '11/34',
      '987',
      'XK998877',
      'PP',
    ]) {
      expect(saved).not.toContain(value);
    }
  });

  it('links back to the page and search the product was chosen from', () => {
    renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      preloadedState: {
        checkout: buildCheckout({ selectedProduct: product, catalogSearch: '?page=2' }),
      },
    });
    expect(screen.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute(
      'href',
      '/?page=2',
    );
  });

  it('pays, saves the id before the POST and returns to the catalog with fresh stock', async () => {
    const user = userEvent.setup();
    const storage = new MemoryStorage();
    let savedBeforePost: unknown;
    const dependencies = createTestContainer({
      storage,
      findPage: jest.fn(async () => Result.ok(buildPage(undefined, { page: 2, totalPages: 3 }))),
      createTransaction: jest.fn(async () => {
        savedBeforePost = storage.load(PERSISTENCE_KEY);
        return Result.ok(buildTransaction({ status: 'APPROVED', deliveryStatus: 'ASSIGNED' }));
      }),
    });
    const { router, store } = renderWithProviders(null, {
      routes: appRoutes,
      route: '/checkout',
      dependencies,
      preloadedState: {
        checkout: buildCheckout({
          selectedProduct: product,
          catalogSearch: '?page=2&filter=camisa',
          delivery,
          step: 'confirm',
        }),
        payment: buildPayment({ card }),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));
    const dialog = await screen.findByRole('dialog', { name: '¡Pago aprobado!' });
    expect(savedBeforePost).toMatchObject({
      state: { checkout: { step: 'payment', transactionId: TRANSACTION_ID } },
    });
    expect(store.getState().payment.card).toEqual(EMPTY_CARD_FORM);

    expect(dependencies.findPage).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Volver al catálogo' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.location.search).toBe('?page=2&filter=camisa');
    await waitFor(() =>
      expect(dependencies.findPage).toHaveBeenCalledWith({ page: 2, filter: 'camisa' }),
    );
    expect(store.getState().checkout).toMatchObject({ selectedProduct: null, transactionId: null });
  });

  it('resumes the polling after a reload without sending another POST', async () => {
    const dependencies = createTestContainer({
      storage: storageWith(
        buildCheckout({
          selectedProduct: product,
          delivery,
          step: 'payment',
          transactionId: TRANSACTION_ID,
        }),
      ),
      findTransaction: jest.fn(async () =>
        Result.ok(buildTransaction({ status: 'APPROVED', deliveryStatus: 'ASSIGNED' })),
      ),
    });
    renderWithProviders(null, { routes: appRoutes, route: '/checkout', dependencies });

    expect(await screen.findByRole('dialog', { name: '¡Pago aprobado!' })).toBeInTheDocument();
    expect(dependencies.findTransaction).toHaveBeenCalledWith(TRANSACTION_ID);
    expect(dependencies.createTransaction).not.toHaveBeenCalled();
  });
});
