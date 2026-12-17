import { act, fireEvent, screen, within } from '@testing-library/react';
import { NetworkError, NotFoundError, RequestRejectedError } from '@domain/errors';
import type { CardForm } from '@domain/payment';
import { EMPTY_CARD_FORM } from '@domain/payment';
import { Result } from '@domain/result';
import type { Transaction } from '@domain/transaction';
import { appRoutes } from '@presentation/App';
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
import { renderWithProviders } from '../../render-with-providers';
import {
  createTestContainer,
  type FindTransactionMock,
  type TestContainerOptions,
  type TransactionResult,
} from '../../test-container';

const NOW = new Date(2026, 5, 15, 12);
const product = buildProduct();
const delivery = buildDelivery();

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const flush = () => advance(0);
const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await flush();
};

const answering = (result: TransactionResult): FindTransactionMock =>
  (jest.fn() as FindTransactionMock).mockResolvedValue(result);
const found = (overrides: Partial<Transaction> = {}) =>
  answering(Result.ok(buildTransaction(overrides)));

/** Mounts /checkout in the step "confirm" and presses "Confirmar pago". */
async function pay(options: TestContainerOptions = {}) {
  const findPage = jest.fn(async () => Result.ok(buildPage(undefined, { page: 2, totalPages: 3 })));
  const dependencies = createTestContainer({ findPage, ...options });
  const result = renderWithProviders(null, {
    routes: appRoutes,
    route: '/checkout',
    dependencies,
    preloadedState: {
      checkout: buildCheckout({
        selectedProduct: product,
        catalogSearch: '?page=2',
        delivery,
        step: 'confirm',
      }),
      payment: buildPayment({ card: buildCard() }),
    },
  });
  await click('Confirmar pago');
  return result;
}

/** Mounts /checkout as after a reload: the id was persisted but the card is gone. */
async function reload(options: TestContainerOptions = {}, card: CardForm = EMPTY_CARD_FORM) {
  const dependencies = createTestContainer(options);
  const result = renderWithProviders(null, {
    routes: appRoutes,
    route: '/checkout',
    dependencies,
    preloadedState: {
      checkout: buildCheckout({
        selectedProduct: product,
        delivery,
        step: 'payment',
        transactionId: TRANSACTION_ID,
      }),
      payment: buildPayment({ card }),
    },
  });
  await flush();
  return result;
}

const payWith = (overrides: Partial<Transaction>) =>
  pay({ createTransaction: jest.fn(async () => Result.ok(buildTransaction(overrides))) });

const dialog = (name: string) => screen.getByRole('dialog', { name });

describe('PaymentResult', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('shows the progress without buttons and ignores Esc and the backdrop', async () => {
    const { store } = await pay();
    const processing = dialog('Procesando tu pago…');
    expect(processing).toHaveAttribute('aria-modal', 'true');
    expect(processing).toHaveAttribute('aria-busy', 'true');
    expect(processing).toHaveFocus();
    expect(within(processing).getByRole('status')).toHaveTextContent(/unos segundos/);
    expect(within(processing).queryByRole('button')).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('payment-result-backdrop'));
    await flush();
    expect(store.getState().checkout.step).toBe('payment');
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
  });

  it('asks every 3 s while the transaction is PENDING and stops at the final status', async () => {
    const findTransaction = found();
    await pay({ findTransaction });
    expect(findTransaction).toHaveBeenCalledTimes(1);
    await advance(2_999);
    expect(findTransaction).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(findTransaction).toHaveBeenCalledTimes(2);
    await advance(3_000);
    expect(findTransaction).toHaveBeenCalledTimes(3);

    findTransaction.mockResolvedValue(Result.ok(buildTransaction({ status: 'DECLINED' })));
    await advance(3_000);
    expect(dialog('Pago rechazado')).toBeInTheDocument();
    await advance(30_000);
    expect(findTransaction).toHaveBeenCalledTimes(4);
  });

  it('approved: shows the reference, the total and the card, and returns after 8 s', async () => {
    const { router, dependencies } = await payWith({
      status: 'APPROVED',
      deliveryStatus: 'ASSIGNED',
    });
    const approved = dialog('¡Pago aprobado!');
    expect(within(approved).getByText('TX-20261217-AB12CD34')).toBeInTheDocument();
    expect(within(approved).getByText(/\$\s100\.900/)).toBeInTheDocument();
    expect(within(approved).getByText('VISA •••• 4242')).toBeInTheDocument();

    await advance(7_999);
    expect(router.state.location.pathname).toBe('/checkout');
    await advance(1);
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toBe('?page=2');
    expect(dependencies.findPage).toHaveBeenCalledWith({ page: 2 });
    expect(dependencies.findTransaction).not.toHaveBeenCalled();
  });

  it.each([
    [
      'approved without units',
      { status: 'APPROVED', deliveryStatus: 'CANCELLED' },
      'Pago aprobado, pero sin unidades disponibles',
      'Guarda la referencia para gestionar el reembolso.',
      ['Volver al catálogo'],
    ],
    [
      'declined with a reason',
      { status: 'DECLINED', statusMessage: 'Fondos insuficientes' },
      'Pago rechazado',
      'Motivo: Fondos insuficientes',
      ['Intentar de nuevo', 'Volver al catálogo'],
    ],
    [
      'voided',
      { status: 'VOIDED' },
      'Pago rechazado',
      'Tu banco no aprobó el pago. Prueba con otra tarjeta.',
      ['Intentar de nuevo', 'Volver al catálogo'],
    ],
    [
      'error, without its internal code',
      { status: 'ERROR', statusMessage: 'GATEWAY_REJECTED' },
      'No pudimos procesar el pago',
      'Ocurrió un problema y el cobro no se completó. Puedes intentarlo de nuevo.',
      ['Intentar de nuevo', 'Volver al catálogo'],
    ],
  ] as const)('%s: shows its result and never redirects', async (_l, tx, title, text, buttons) => {
    const { router } = await payWith(tx);
    const result = dialog(title);
    expect(within(result).getByRole('status')).toHaveTextContent(text);
    expect(
      within(result)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(buttons);
    expect(within(result).getByText('TX-20261217-AB12CD34')).toBeInTheDocument();

    await advance(60_000);
    expect(router.state.location.pathname).toBe('/checkout');
    await click('Volver al catálogo');
    expect(router.state.location.pathname).toBe('/');
  });

  it('"Intentar de nuevo" after a decline opens the form with an empty card and a new id', async () => {
    const { store } = await payWith({ status: 'DECLINED' });
    await click('Intentar de nuevo');
    const form = dialog('Datos de pago');
    expect(within(form).getByLabelText('Número de tarjeta')).toHaveValue('');
    expect(within(form).getByLabelText('Número de identificación')).toHaveValue('');
    expect(within(form).getByLabelText('Dirección')).toHaveValue(delivery.address);
    expect(store.getState().checkout.transactionId).toBeNull();
  });

  it('after 60 s PENDING stops, and "Consultar de nuevo" resumes', async () => {
    const findTransaction = found();
    await pay({ findTransaction });
    await advance(59_999);
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
    await advance(1);
    const slow = dialog('Tu pago sigue en proceso');
    expect(within(slow).getByRole('button', { name: 'Volver al catálogo' })).toBeInTheDocument();
    const calls = findTransaction.mock.calls.length;
    await advance(30_000);
    expect(findTransaction).toHaveBeenCalledTimes(calls);

    await click('Consultar de nuevo');
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
    expect(findTransaction).toHaveBeenCalledTimes(calls + 1);
    findTransaction.mockResolvedValue(
      Result.ok(buildTransaction({ status: 'APPROVED', deliveryStatus: 'ASSIGNED' })),
    );
    await advance(3_000);
    expect(dialog('¡Pago aprobado!')).toBeInTheDocument();
  });

  it('a network failure of the POST polls the same id without showing an error', async () => {
    const findTransaction = found();
    await pay({
      createTransaction: jest.fn(async () => Result.fail(new NetworkError())),
      findTransaction,
    });
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
    expect(findTransaction).toHaveBeenCalledWith(TRANSACTION_ID);
  });

  it('failures of the GET other than 404 do not stop the polling nor add up', async () => {
    const findTransaction = (jest.fn() as FindTransactionMock)
      .mockResolvedValueOnce(Result.fail(new NotFoundError()))
      .mockResolvedValueOnce(Result.fail(new NotFoundError()))
      .mockResolvedValueOnce(Result.fail(new RequestRejectedError('TOO_MANY_REQUESTS')))
      .mockResolvedValueOnce(Result.fail(new NotFoundError()))
      .mockResolvedValueOnce(Result.fail(new NetworkError()))
      .mockResolvedValue(Result.ok(buildTransaction({ status: 'DECLINED' })));
    await reload({ findTransaction });
    await advance(12_000);
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
    await advance(3_000);
    expect(dialog('Pago rechazado')).toBeInTheDocument();
  });

  it('three 404 in a row: the payment never started and the retry uses the same id', async () => {
    const createTransaction = jest
      .fn<Promise<TransactionResult>, []>()
      .mockResolvedValueOnce(Result.fail(new NetworkError()))
      .mockResolvedValue(Result.ok(buildTransaction({ status: 'DECLINED' })));
    let generated = 0;
    const { dependencies } = await pay({
      createTransaction,
      findTransaction: answering(Result.fail(new NotFoundError())),
      generateTransactionId: () => `id-${(generated += 1)}`,
    });
    await advance(5_999);
    expect(dialog('Procesando tu pago…')).toBeInTheDocument();
    await advance(1);
    expect(dialog('El pago no llegó a iniciarse')).toBeInTheDocument();
    await advance(30_000);
    expect(dependencies.findTransaction).toHaveBeenCalledTimes(3);

    await click('Intentar de nuevo');
    expect(dialog('Confirma tu pago')).toBeInTheDocument();
    await click('Confirmar pago');
    expect(dependencies.createTransaction.mock.calls.map(([input]) => input.id)).toEqual([
      'id-1',
      'id-1',
    ]);
  });

  it('retrying a payment that never started asks for the card again if it is gone', async () => {
    const { store } = await reload({
      findTransaction: answering(Result.fail(new NotFoundError())),
    });
    await advance(6_000);
    await click('Intentar de nuevo');
    expect(dialog('Datos de pago')).toBeInTheDocument();
    expect(store.getState().checkout.transactionId).toBe(TRANSACTION_ID);
  });

  it.each([
    ['INSUFFICIENT_STOCK', 'Ya no quedan unidades de este producto.'],
    ['CARD_EXPIRED', 'La tarjeta está vencida.'],
    ['INVALID_CARD_NUMBER', 'Número de tarjeta inválido.'],
    ['UNSUPPORTED_CARD_BRAND', 'Solo aceptamos VISA o MasterCard.'],
    ['INVALID_LEGAL_ID', 'Número de identificación inválido.'],
    ['TOO_MANY_REQUESTS', 'Hay demasiadas solicitudes. Espera un minuto.'],
    ['BAD_REQUEST', 'Revisa los datos e inténtalo de nuevo.'],
  ])('rejected with %s: shows "%s"', async (code, message) => {
    await pay({
      createTransaction: jest.fn(async () => Result.fail(new RequestRejectedError(code))),
    });
    expect(within(dialog('No pudimos iniciar el pago')).getByRole('status')).toHaveTextContent(
      message,
    );
  });

  it('rejected with 404: the product is gone; "Editar datos" keeps everything typed', async () => {
    const { store, dependencies } = await pay({
      createTransaction: jest.fn(async () => Result.fail(new NotFoundError())),
    });
    expect(screen.getByText('Este producto ya no está disponible.')).toBeInTheDocument();
    expect(dependencies.findTransaction).not.toHaveBeenCalled();

    await click('Editar datos');
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByLabelText('Dirección')).toHaveValue(delivery.address);
    expect(store.getState().checkout.transactionId).toBeNull();
  });

  it('cancels its timers when it unmounts', async () => {
    const { unmount, dependencies } = await reload();
    unmount();
    await advance(70_000);
    expect(dependencies.findTransaction).toHaveBeenCalledTimes(1);
  });
});
