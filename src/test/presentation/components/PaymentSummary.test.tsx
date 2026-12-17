import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CardForm } from '@domain/payment';
import { PaymentSummary } from '@presentation/components/PaymentSummary';
import { CheckoutPage } from '@presentation/pages/CheckoutPage';
import type { CheckoutStep } from '@presentation/state/checkout.slice';
import {
  buildCard,
  buildCheckout,
  buildDelivery,
  buildPayment,
  buildProduct,
  TRANSACTION_ID,
} from '../../fixtures';
import { renderWithProviders } from '../../render-with-providers';

const product = buildProduct({ name: 'Camisa azul', price: { amount: 89_900, currency: 'COP' } });
const delivery = buildDelivery();

function renderSummary({
  step = 'summary',
  card = buildCard(),
}: { step?: CheckoutStep; card?: CardForm } = {}) {
  const user = userEvent.setup();
  const result = renderWithProviders(<CheckoutPage />, {
    route: '/checkout',
    preloadedState: {
      checkout: buildCheckout({ selectedProduct: product, delivery, step }),
      payment: buildPayment({ card }),
    },
  });
  return { ...result, user };
}

const summaryDialog = () => screen.getByRole('dialog', { name: 'Resumen del pago' });

describe('PaymentSummary', () => {
  it('is a modal dialog with the product, the fees and the total in COP', () => {
    renderSummary();
    const dialog = summaryDialog();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('Camisa azul')).toBeInTheDocument();
    expect(within(dialog).getByText(/\$\s89\.900/)).toBeInTheDocument();
    expect(within(dialog).getByText('Tarifa base').nextSibling).toHaveTextContent(/\$\s3\.000/);
    expect(within(dialog).getByText('Envío').nextSibling).toHaveTextContent(/\$\s8\.000/);
    expect(within(dialog).getByText('Total').nextSibling).toHaveTextContent(/\$\s100\.900/);
    expect(
      within(dialog).getByRole('button', { name: /^Pagar\s\$\s100\.900$/ }),
    ).toBeInTheDocument();
  });

  it('shows the masked card and the delivery address, never the full number or the CVC', () => {
    renderSummary({ card: buildCard({ cvc: '987' }) });
    const dialog = summaryDialog();
    expect(within(dialog).getByText(/VISA •••• 4242/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Calle 10 # 20-30, Medellín, Antioquia/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('4242424242424242');
    expect(dialog).not.toHaveTextContent('4242 4242 4242 4242');
    expect(dialog).not.toHaveTextContent('987');
  });

  it('labels a MasterCard card', () => {
    renderSummary({ card: buildCard({ number: '5555555555554444' }) });
    expect(within(summaryDialog()).getByText(/MasterCard •••• 4444/)).toBeInTheDocument();
  });

  it('"Pagar" opens the confirmation with the total and "Confirmar pago" enabled', async () => {
    const { user, store } = renderSummary();
    await user.click(screen.getByRole('button', { name: /^Pagar\s\$/ }));

    expect(store.getState().checkout.step).toBe('confirm');
    const dialog = screen.getByRole('dialog', { name: 'Confirma tu pago' });
    expect(within(dialog).getByText(/\$\s100\.900/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar pago' })).toBeEnabled();
    expect(within(dialog).queryByText(/pasarela/)).not.toBeInTheDocument();
  });

  it('"Confirmar pago" sends a single payment, also with a double click', async () => {
    const { user, store, dependencies } = renderSummary({ step: 'confirm' });
    await user.dblClick(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(dependencies.createTransaction).toHaveBeenCalledTimes(1);
    expect(dependencies.createTransaction).toHaveBeenCalledWith({
      id: TRANSACTION_ID,
      product,
      card: buildCard(),
      delivery,
    });
    expect(store.getState().checkout.step).toBe('payment');
    expect(screen.getByRole('dialog', { name: 'Procesando tu pago…' })).toBeInTheDocument();
  });

  it('"Volver" goes back from the confirmation to the summary', async () => {
    const { user, store } = renderSummary({ step: 'confirm' });
    await user.click(screen.getByRole('button', { name: 'Volver' }));
    expect(store.getState().checkout.step).toBe('summary');
    expect(summaryDialog()).toBeInTheDocument();
  });

  it('"Editar datos" goes back to the form with the data intact', async () => {
    const { user, store } = renderSummary();
    await user.click(screen.getByRole('button', { name: 'Editar datos' }));
    expect(store.getState().checkout.step).toBe('form');
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByLabelText('Dirección')).toHaveValue(delivery.address);
  });

  it('Esc goes back to the form from the summary', async () => {
    const { user, store } = renderSummary();
    await user.keyboard('{Escape}');
    expect(store.getState().checkout.step).toBe('form');
    expect(screen.getByRole('dialog', { name: 'Datos de pago' })).toBeInTheDocument();
  });

  it('Esc goes back to the summary from the confirmation', async () => {
    const { user, store } = renderSummary({ step: 'confirm' });
    await user.keyboard('{Escape}');
    expect(store.getState().checkout.step).toBe('summary');
  });

  it('ignores keys other than Escape', async () => {
    const { user, store } = renderSummary();
    await user.keyboard('{Shift}');
    expect(store.getState().checkout.step).toBe('summary');
  });

  it('a click on the backdrop goes back to the form; a click inside the panel does not', async () => {
    const { user, store } = renderSummary();
    await user.click(screen.getByText('Tarifa base'));
    expect(store.getState().checkout.step).toBe('summary');

    await user.click(screen.getByTestId('payment-backdrop'));
    expect(store.getState().checkout.step).toBe('form');
    expect(screen.getByLabelText('Ciudad')).toHaveValue(delivery.city);
  });

  it('renders nothing without a selected product', () => {
    renderWithProviders(<PaymentSummary />, {
      preloadedState: {
        checkout: buildCheckout({ selectedProduct: null, delivery, step: 'summary' }),
        payment: buildPayment({ card: buildCard() }),
      },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
