import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CardForm, DeliveryForm } from '@domain/payment';
import { EMPTY_CARD_FORM, EMPTY_DELIVERY_FORM } from '@domain/payment';
import { CheckoutPage } from '@presentation/pages/CheckoutPage';
import {
  buildCard,
  buildCheckout,
  buildDelivery,
  buildPayment,
  buildProduct,
} from '../../fixtures';
import { renderWithProviders } from '../../render-with-providers';

// 15 June 2026: "06/26" is the current month and "05/26" the previous one.
const NOW = new Date(2026, 5, 15, 12);

const product = buildProduct({ price: { amount: 89_900, currency: 'COP' } });

function renderForm({
  card = EMPTY_CARD_FORM,
  delivery = EMPTY_DELIVERY_FORM,
}: { card?: CardForm; delivery?: DeliveryForm } = {}) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const result = renderWithProviders(<CheckoutPage />, {
    route: '/checkout',
    preloadedState: {
      checkout: buildCheckout({ selectedProduct: product, delivery, step: 'form' }),
      payment: buildPayment({ card }),
    },
  });
  const dialog = screen.getByRole('dialog', { name: 'Datos de pago' });
  return { ...result, user, dialog };
}

const numberInput = () => screen.getByLabelText('Número de tarjeta');

describe('PaymentFormModal', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('is a modal dialog with the card and delivery sections and focuses the card number', () => {
    const { dialog } = renderForm();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('group', { name: 'Tarjeta' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Entrega' })).toBeInTheDocument();
    expect(numberInput()).toHaveFocus();
  });

  it('sets the expected input attributes', () => {
    renderForm();
    expect(numberInput()).toHaveAttribute('inputmode', 'numeric');
    expect(numberInput()).toHaveAttribute('autocomplete', 'cc-number');
    expect(screen.getByLabelText('Titular')).toHaveAttribute('autocomplete', 'cc-name');
    expect(screen.getByLabelText('Vencimiento (MM/AA)')).toHaveAttribute('autocomplete', 'cc-exp');
    expect(screen.getByLabelText('CVC')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('CVC')).toHaveAttribute('autocomplete', 'cc-csc');
    expect(screen.getByLabelText('Nombre completo')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Teléfono celular')).toHaveAttribute('autocomplete', 'tel');
    expect(screen.getByLabelText('Dirección')).toHaveAttribute('autocomplete', 'street-address');
    expect(screen.getByLabelText('Ciudad')).toHaveAttribute('autocomplete', 'address-level2');
    expect(screen.getByLabelText('Departamento')).toHaveAttribute('autocomplete', 'address-level1');
    expect(screen.getByLabelText('Email')).toHaveAttribute('maxlength', '150');
    expect(screen.queryByLabelText(/Notas/)).not.toBeInTheDocument();
  });

  it('offers 4 identification types after the holder', () => {
    renderForm();
    const type = screen.getByLabelText('Tipo de identificación');
    const options = within(type)
      .getAllByRole('option')
      .filter((o) => !o.hasAttribute('disabled'));
    expect(options.map((option) => option.textContent)).toEqual([
      'Cédula de ciudadanía',
      'Cédula de extranjería',
      'NIT',
      'Pasaporte',
    ]);
  });

  it('validates the identification for its type and clears it when the type changes', async () => {
    const { user, store } = renderForm();
    const type = screen.getByLabelText('Tipo de identificación');
    const number = screen.getByLabelText('Número de identificación');

    await user.selectOptions(type, 'CC');
    await user.type(number, '12.a345');
    await user.tab();
    expect(number).toHaveValue('12345');
    expect(number).toHaveAccessibleDescription('Número de identificación inválido');
    await user.type(number, '6');
    expect(number).toHaveAttribute('aria-invalid', 'false');

    await user.selectOptions(type, 'PP');
    expect(number).toHaveValue('');
    await user.type(number, 'AB123');
    expect(store.getState().payment.card).toMatchObject({ legalIdType: 'PP', legalId: 'AB123' });
    expect(number).toHaveAttribute('aria-invalid', 'false');
  });

  it('rejects a holder of 4 letters', async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText('Titular'), 'Anaí');
    await user.tab();
    expect(screen.getByLabelText('Titular')).toHaveAccessibleDescription(
      'Escribe el nombre como aparece en la tarjeta',
    );
  });

  it('asks for the identification before opening the summary', async () => {
    const { user, store } = renderForm({
      card: buildCard({ legalIdType: '', legalId: '' }),
      delivery: buildDelivery(),
    });
    await user.click(screen.getByRole('button', { name: 'Ver resumen' }));
    expect(screen.getByText('Elige el tipo de identificación')).toBeInTheDocument();
    expect(screen.getByText('Número de identificación inválido')).toBeInTheDocument();
    expect(screen.getByLabelText('Tipo de identificación')).toHaveFocus();
    expect(store.getState().checkout.step).toBe('form');
  });

  it('formats the number in groups of 4 and shows the VISA logo', async () => {
    const { user, store } = renderForm();
    expect(screen.queryByRole('img', { name: /VISA|MasterCard/ })).not.toBeInTheDocument();
    await user.type(numberInput(), '4242424242424242');
    expect(numberInput()).toHaveValue('4242 4242 4242 4242');
    expect(store.getState().payment.card.number).toBe('4242424242424242');
    expect(screen.getByRole('img', { name: 'VISA' })).toBeInTheDocument();
  });

  it.each(['5555555555554444', '2223003122003222'])(
    'shows the MasterCard logo for %s',
    async (number) => {
      const { user } = renderForm();
      await user.type(numberInput(), number);
      expect(screen.getByRole('img', { name: 'MasterCard' })).toBeInTheDocument();
      expect(screen.queryByRole('img', { name: 'VISA' })).not.toBeInTheDocument();
    },
  );

  it('does not accept letters or more than 16 digits', async () => {
    const { user, store } = renderForm();
    await user.type(numberInput(), 'ab42-42x42424242424242999');
    expect(numberInput()).toHaveValue('4242 4242 4242 4242');
    expect(store.getState().payment.card.number).toBe('4242424242424242');
  });

  it('shows an invalid number error on blur, linked to the field', async () => {
    const { user } = renderForm();
    await user.type(numberInput(), '4242424242424241');
    expect(screen.queryByText('Número de tarjeta inválido')).not.toBeInTheDocument();
    await user.tab();
    expect(numberInput()).toHaveAttribute('aria-invalid', 'true');
    expect(numberInput()).toHaveAccessibleDescription('Número de tarjeta inválido');
  });

  it('rejects American Express', async () => {
    const { user } = renderForm();
    await user.type(numberInput(), '378282246310005');
    await user.tab();
    expect(screen.getByText('Solo aceptamos VISA o MasterCard')).toBeInTheDocument();
  });

  it('inserts the slash after the month and lets it be deleted', async () => {
    const { user } = renderForm();
    const expiry = screen.getByLabelText('Vencimiento (MM/AA)');
    await user.type(expiry, '12');
    expect(expiry).toHaveValue('12/');
    await user.type(expiry, '{Backspace}');
    expect(expiry).toHaveValue('12');
    await user.type(expiry, '34');
    expect(expiry).toHaveValue('12/34');
  });

  it('flags a card expired last month and accepts the current month', async () => {
    const { user } = renderForm();
    const expiry = screen.getByLabelText('Vencimiento (MM/AA)');
    await user.type(expiry, '0526');
    await user.tab();
    expect(expiry).toHaveAccessibleDescription('La tarjeta está vencida');

    await user.clear(expiry);
    await user.type(expiry, '0626');
    await user.tab();
    expect(expiry).toHaveAttribute('aria-invalid', 'false');
    expect(expiry).not.toHaveAttribute('aria-describedby');
  });

  it('flags a 2 digit CVC and keeps at most 3 digits', async () => {
    const { user, store } = renderForm();
    const cvc = screen.getByLabelText('CVC');
    await user.type(cvc, '12');
    await user.tab();
    expect(cvc).toHaveAccessibleDescription('CVC inválido');
    await user.type(cvc, '3a45');
    expect(store.getState().payment.card.cvc).toBe('123');
  });

  it('validates the Colombian mobile phone', async () => {
    const { user, store } = renderForm();
    const phone = screen.getByLabelText('Teléfono celular');
    await user.type(phone, '1234567890');
    await user.tab();
    expect(phone).toHaveAccessibleDescription('Teléfono celular de 10 dígitos');

    await user.clear(phone);
    await user.type(phone, '3001234567');
    expect(phone).toHaveAttribute('aria-invalid', 'false');
    expect(store.getState().checkout.delivery.phone).toBe('3001234567');
  });

  it('marks every required field on submit, focuses the first one and stays on the form', async () => {
    const { user, store } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Ver resumen' }));

    for (const message of [
      'Número de tarjeta inválido',
      'Escribe el nombre como aparece en la tarjeta',
      'Elige el tipo de identificación',
      'Número de identificación inválido',
      'Fecha inválida',
      'CVC inválido',
      'Escribe tu nombre completo',
      'Email inválido',
      'Teléfono celular de 10 dígitos',
      'Escribe la dirección de entrega',
      'Escribe la ciudad',
      'Escribe el departamento',
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(numberInput()).toHaveFocus();
    expect(store.getState().checkout.step).toBe('form');
  });

  it('focuses the first invalid field when the card is valid', async () => {
    const { user } = renderForm({ card: buildCard(), delivery: buildDelivery({ email: 'x' }) });
    await user.click(screen.getByRole('button', { name: 'Ver resumen' }));
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('opens the summary when everything is valid', async () => {
    const { user, store } = renderForm({ card: buildCard(), delivery: buildDelivery() });
    await user.click(screen.getByRole('button', { name: 'Ver resumen' }));
    expect(store.getState().checkout.step).toBe('summary');
    expect(screen.queryByRole('dialog', { name: 'Datos de pago' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Resumen del pago' })).toBeInTheDocument();
  });

  it.each([
    [
      'Cancelar',
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Cancelar' })),
    ],
    [
      'the X',
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Cerrar' })),
    ],
    ['Esc', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('closing with %s keeps what was typed and returns the focus', async (_label, closeWith) => {
    const { user, store } = renderForm();
    await user.type(numberInput(), '4242424242424242');
    await user.type(screen.getByLabelText('Ciudad'), 'Cali');

    await closeWith(user);
    expect(store.getState().checkout.step).toBe('idle');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const payButton = screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' });
    expect(payButton).toHaveFocus();

    await user.click(payButton);
    expect(numberInput()).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Cali');
  });

  it('ignores keys other than Escape', async () => {
    const { user, store } = renderForm();
    await user.keyboard('{Shift}');
    expect(store.getState().checkout.step).toBe('form');
  });
});
