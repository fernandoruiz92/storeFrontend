import { EMPTY_CARD_FORM, EMPTY_DELIVERY_FORM } from '@domain/payment';
import {
  type DomainError,
  NetworkError,
  NotFoundError,
  RequestRejectedError,
  UnexpectedError,
} from '@domain/errors';
import { Result } from '@domain/result';
import { createAppStore, type RootState } from '@infrastructure/store';
import {
  checkoutReducer,
  clearCard,
  clearSelection,
  initialCheckoutState,
  initialPaymentState,
  isCheckoutState,
  paymentNotCreated,
  paymentReducer,
  type PaymentState,
  pollingStarted,
  pollingTimedOut,
  pollTransaction,
  retrySameTransaction,
  retryWithNewTransaction,
  selectCard,
  selectCheckoutStep,
  selectDelivery,
  selectProduct,
  selectSelectedProduct,
  setCheckoutStep,
  startPayment,
  updateCard,
  updateDelivery,
} from '@presentation/state/checkout.slice';
import {
  buildCard,
  buildCheckout,
  buildDelivery,
  buildPayment,
  buildProduct,
  buildTransaction,
  TRANSACTION_ID,
} from '../../fixtures';
import {
  createTestContainer,
  type TestContainerOptions,
  type TransactionResult,
} from '../../test-container';

const product = buildProduct();
const delivery = buildDelivery();
const card = buildCard();

describe('checkout slice', () => {
  it('starts idle with no selection and an empty delivery', () => {
    expect(initialCheckoutState).toEqual({
      selectedProduct: null,
      catalogSearch: '',
      transactionId: null,
      delivery: EMPTY_DELIVERY_FORM,
      step: 'idle',
    });
  });

  it('stores a copy of the product and the catalog search, which survives clearSelection', () => {
    const selected = checkoutReducer(
      initialCheckoutState,
      selectProduct({ product, catalogSearch: '?page=2' }),
    );
    expect(selected).toMatchObject({ selectedProduct: product, catalogSearch: '?page=2' });
    expect(checkoutReducer(selected, clearSelection())).toEqual(
      buildCheckout({ catalogSearch: '?page=2' }),
    );
  });

  it('selectProduct closes the flow and keeps the delivery draft', () => {
    const state = buildCheckout({
      selectedProduct: product,
      delivery,
      step: 'payment',
      transactionId: TRANSACTION_ID,
    });
    const other = buildProduct({ id: 'p-2' });
    expect(checkoutReducer(state, selectProduct({ product: other, catalogSearch: '' }))).toEqual(
      buildCheckout({ selectedProduct: other, delivery }),
    );
  });

  it('updateDelivery merges a partial draft', () => {
    const first = checkoutReducer(initialCheckoutState, updateDelivery({ city: 'Cali' }));
    const second = checkoutReducer(first, updateDelivery({ email: 'a@b.co' }));
    expect(second.delivery).toEqual({ ...EMPTY_DELIVERY_FORM, city: 'Cali', email: 'a@b.co' });
  });

  it.each(['form', 'summary', 'confirm', 'idle'] as const)('setCheckoutStep(%p)', (step) => {
    expect(checkoutReducer(initialCheckoutState, setCheckoutStep(step)).step).toBe(step);
  });

  it('selectors read the checkout slice', () => {
    const state = {
      checkout: buildCheckout({ selectedProduct: product, delivery, step: 'form' }),
      payment: buildPayment({ card }),
    } as RootState;
    expect(selectSelectedProduct(state)).toBe(product);
    expect(selectDelivery(state)).toBe(delivery);
    expect(selectCheckoutStep(state)).toBe('form');
    expect(selectCard(state)).toBe(card);
  });

  const valid = buildCheckout({ selectedProduct: product, delivery });

  it.each([
    ['no selection', { ...valid, selectedProduct: null }, true],
    ['a valid product', valid, true],
    ['a product with stock 0', { ...valid, selectedProduct: { ...product, stock: 0 } }, true],
    ['an empty delivery', { ...valid, delivery: EMPTY_DELIVERY_FORM }, true],
    ['each step', { ...valid, step: 'confirm' }, true],
    [
      'a payment in progress',
      { ...valid, step: 'payment', transactionId: TRANSACTION_ID, catalogSearch: '?page=2' },
      true,
    ],
    ['a payment without id', { ...valid, step: 'payment' }, false],
    [
      'a payment without product',
      { ...valid, selectedProduct: null, step: 'payment', transactionId: TRANSACTION_ID },
      false,
    ],
    ['an empty transaction id', { ...valid, transactionId: '' }, false],
    ['a missing catalog search', { ...valid, catalogSearch: undefined }, false],
    ['a catalog search that is not a query', { ...valid, catalogSearch: '/admin' }, false],
    ['the v3 shape', { selectedProduct: product, delivery, step: 'idle' }, false],
    ['the v1 shape', { selectedProductId: 'p-1' }, false],
    ['the v2 shape', { selectedProduct: product }, false],
    ['an empty object', {}, false],
    ['null', null, false],
    ['a string', 'x', false],
    ['a product id string', { ...valid, selectedProduct: 'p-1' }, false],
    ['missing sku', { ...valid, selectedProduct: { ...product, sku: undefined } }, false],
    ['empty id', { ...valid, selectedProduct: { ...product, id: '' } }, false],
    ['missing name', { ...valid, selectedProduct: { ...product, name: '' } }, false],
    [
      'non string description',
      { ...valid, selectedProduct: { ...product, description: 1 } },
      false,
    ],
    ['missing price', { ...valid, selectedProduct: { ...product, price: undefined } }, false],
    [
      'price without amount',
      { ...valid, selectedProduct: { ...product, price: { currency: 'COP' } } },
      false,
    ],
    [
      'decimal amount',
      { ...valid, selectedProduct: { ...product, price: { amount: 1.5, currency: 'COP' } } },
      false,
    ],
    [
      'other currency',
      { ...valid, selectedProduct: { ...product, price: { amount: 1, currency: 'USD' } } },
      false,
    ],
    ['negative stock', { ...valid, selectedProduct: { ...product, stock: -1 } }, false],
    ['missing image', { ...valid, selectedProduct: { ...product, imageUrl: '' } }, false],
    ['a null delivery', { ...valid, delivery: null }, false],
    ['a delivery without city', { ...valid, delivery: { ...delivery, city: undefined } }, false],
    ['a numeric delivery field', { ...valid, delivery: { ...delivery, phone: 3001234567 } }, false],
    ['an unknown step', { ...valid, step: 'paid' }, false],
    ['a missing step', { ...valid, step: undefined }, false],
  ])('isCheckoutState with %s is %p', (_label, value, expected) => {
    expect(isCheckoutState(value)).toBe(expected);
  });
});

describe('payment slice', () => {
  it('starts with an empty card', () => {
    expect(initialPaymentState).toEqual({
      card: EMPTY_CARD_FORM,
      activeTransactionId: null,
      phase: 'idle',
      transaction: null,
      error: null,
    });
  });

  it('updateCard merges a partial draft and clearCard empties it', () => {
    const first = paymentReducer(initialPaymentState, updateCard({ number: '4242' }));
    const second = paymentReducer(first, updateCard({ cvc: '12' }));
    expect(second.card).toEqual({ ...EMPTY_CARD_FORM, number: '4242', cvc: '12' });
    expect(paymentReducer(second, clearCard())).toEqual(initialPaymentState);
  });

  it('empties the card when a product is selected', () => {
    expect(
      paymentReducer(buildPayment({ card }), selectProduct({ product, catalogSearch: '' })),
    ).toEqual(initialPaymentState);
  });
});

describe('payment flow', () => {
  function setup(options: TestContainerOptions = {}, payment: Partial<PaymentState> = {}) {
    const container = createTestContainer(options);
    const store = createAppStore({
      container,
      preloadedState: {
        checkout: buildCheckout({ selectedProduct: product, delivery, step: 'confirm' }),
        payment: buildPayment({ card, ...payment }),
      },
    });
    return { store, ...container };
  }

  const failing = (error: DomainError) => ({
    createTransaction: jest.fn(async (): Promise<TransactionResult> => Result.fail(error)),
  });

  function deferred() {
    let resolve!: (value: TransactionResult) => void;
    const promise = new Promise<TransactionResult>((res) => {
      resolve = res;
    });
    return { promise, resolve };
  }

  it('moves to "creating" with the id stored before the POST is answered', async () => {
    const answer = deferred();
    const { store } = setup({ createTransaction: jest.fn(() => answer.promise) });
    const payment = store.dispatch(startPayment());

    expect(store.getState().checkout).toMatchObject({
      step: 'payment',
      transactionId: TRANSACTION_ID,
    });
    expect(store.getState().payment).toMatchObject({
      phase: 'creating',
      activeTransactionId: TRANSACTION_ID,
      card,
    });
    answer.resolve(Result.ok(buildTransaction()));
    await payment;
  });

  it('a PENDING 201 starts the polling and clears the card', async () => {
    const { store } = setup();
    await store.dispatch(startPayment());
    expect(store.getState().payment).toEqual(
      buildPayment({
        activeTransactionId: TRANSACTION_ID,
        phase: 'polling',
        transaction: buildTransaction(),
      }),
    );
  });

  it.each(['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const)(
    'a 201 %s is final',
    async (status) => {
      const { store } = setup({
        createTransaction: jest.fn(async () => Result.ok(buildTransaction({ status }))),
      });
      await store.dispatch(startPayment());
      expect(store.getState().payment.phase).toBe('final');
    },
  );

  it.each([
    [new RequestRejectedError('INSUFFICIENT_STOCK'), 'INSUFFICIENT_STOCK'],
    [new NotFoundError(), 'NOT_FOUND'],
  ])('a 4xx is rejected and keeps the card (%p)', async (error, code) => {
    const { store } = setup(failing(error));
    await store.dispatch(startPayment());
    expect(store.getState().payment).toMatchObject({ phase: 'rejected', card, error: { code } });
  });

  it.each([new NetworkError(), new UnexpectedError()])(
    'an unknown outcome starts the polling with the same id and keeps the card (%p)',
    async (error) => {
      const { store } = setup(failing(error));
      await store.dispatch(startPayment());
      expect(store.getState().checkout.transactionId).toBe(TRANSACTION_ID);
      expect(store.getState().payment).toMatchObject({ phase: 'polling', card, error: null });
    },
  );

  it.each(['idle', 'form', 'summary', 'payment'] as const)(
    'does nothing in the step %s',
    async (step) => {
      const { store, createTransaction } = setup();
      store.dispatch(setCheckoutStep(step));
      await store.dispatch(startPayment());
      expect(createTransaction).not.toHaveBeenCalled();
      expect(store.getState().checkout.step).toBe(step);
    },
  );

  it('does nothing without a product', async () => {
    const { store, createTransaction } = setup();
    store.dispatch(clearSelection());
    store.dispatch(setCheckoutStep('confirm'));
    await store.dispatch(startPayment());
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it.each([
    ['success', Result.ok(buildTransaction({ status: 'APPROVED' }))],
    ['rejection', Result.fail(new RequestRejectedError('CARD_EXPIRED'))],
    ['network failure', Result.fail(new NetworkError())],
  ])('ignores a late %s after another product was chosen', async (_label, late) => {
    const answer = deferred();
    const { store } = setup({ createTransaction: jest.fn(() => answer.promise) });
    const payment = store.dispatch(startPayment());
    store.dispatch(selectProduct({ product: buildProduct({ id: 'p-2' }), catalogSearch: '' }));
    answer.resolve(late);
    await payment;
    expect(store.getState().payment).toEqual(initialPaymentState);
  });

  it('a retry with a new transaction uses another id; repeating the same one does not', async () => {
    const ids = ['id-1', 'id-2'];
    const { store, createTransaction } = setup({ generateTransactionId: () => ids.shift()! });
    await store.dispatch(startPayment());

    store.dispatch(retrySameTransaction());
    expect(store.getState().checkout.step).toBe('confirm');
    expect(store.getState().payment.phase).toBe('idle');
    await store.dispatch(startPayment());

    store.dispatch(retryWithNewTransaction());
    expect(store.getState().checkout).toMatchObject({
      step: 'form',
      transactionId: null,
      delivery,
    });
    store.dispatch(setCheckoutStep('confirm'));
    await store.dispatch(startPayment());

    expect(createTransaction.mock.calls.map(([input]) => input.id)).toEqual([
      'id-1',
      'id-1',
      'id-2',
    ]);
  });

  it.each([
    ['found', Result.ok(buildTransaction({ status: 'APPROVED' })), 'final'],
    ['found', Result.ok(buildTransaction()), 'polling'],
    ['not-found', Result.fail(new NotFoundError()), 'polling'],
    ['unavailable', Result.fail(new NetworkError()), 'polling'],
    ['unavailable', Result.fail(new RequestRejectedError('TOO_MANY_REQUESTS')), 'polling'],
  ] as const)('pollTransaction answers %s', async (outcome, answer, phase) => {
    const { store } = setup({ findTransaction: jest.fn(async () => answer) });
    store.dispatch(pollingStarted(TRANSACTION_ID));
    expect(await store.dispatch(pollTransaction(TRANSACTION_ID))).toBe(outcome);
    expect(store.getState().payment.phase).toBe(phase);
  });

  it('a late PENDING keeps "slow" and a late final status replaces it', async () => {
    const findTransaction = jest.fn(async () => Result.ok(buildTransaction()));
    const { store } = setup({ findTransaction });
    store.dispatch(pollingStarted(TRANSACTION_ID));
    store.dispatch(pollingTimedOut(TRANSACTION_ID));
    await store.dispatch(pollTransaction(TRANSACTION_ID));
    expect(store.getState().payment.phase).toBe('slow');

    findTransaction.mockResolvedValue(Result.ok(buildTransaction({ status: 'DECLINED' })));
    await store.dispatch(pollTransaction(TRANSACTION_ID));
    expect(store.getState().payment.phase).toBe('final');
  });

  it('the limits only apply to the active transaction while polling', () => {
    const polling = buildPayment({ phase: 'polling', activeTransactionId: 'a' });
    const final = buildPayment({ phase: 'final', activeTransactionId: 'a' });
    for (const limit of [pollingTimedOut, paymentNotCreated]) {
      expect(paymentReducer(polling, limit('b'))).toEqual(polling);
      expect(paymentReducer(final, limit('a'))).toEqual(final);
    }
    expect(paymentReducer(polling, paymentNotCreated('a')).phase).toBe('not-created');
  });
});
