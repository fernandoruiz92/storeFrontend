import {
  createSlice,
  type PayloadAction,
  type ThunkAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { NotFoundError, RequestRejectedError } from '@domain/errors';
import {
  type CardForm,
  type DeliveryForm,
  DELIVERY_FIELDS,
  EMPTY_CARD_FORM,
  EMPTY_DELIVERY_FORM,
} from '@domain/payment';
import type { Product } from '@domain/product';
import { isFinalTransaction, type Transaction } from '@domain/transaction';
import type { UseCases } from '@infrastructure/container';
import type { RootState } from '@infrastructure/store';
import type { SerializedError } from './product.slice';

export type CheckoutStep = 'idle' | 'form' | 'summary' | 'confirm' | 'payment';

export const CHECKOUT_STEPS: readonly CheckoutStep[] = [
  'idle',
  'form',
  'summary',
  'confirm',
  'payment',
];

/**
 * Persisted. Keeps a copy of the chosen product (with pagination it may not be on the loaded
 * page, and there is no detail endpoint yet), the delivery draft, the step of the flow and the
 * id of the payment, which is saved before sending it so a reload never loses a charge.
 */
export type CheckoutState = {
  selectedProduct: Product | null;
  /** Query string of the catalog the product was chosen from: '' or '?page=2&filter=camisa'. */
  catalogSearch: string;
  /** Draft: may be incomplete. */
  delivery: DeliveryForm;
  step: CheckoutStep;
  /** Payment in progress, or the one to repeat if it never reached the server. */
  transactionId: string | null;
};

export const initialCheckoutState: CheckoutState = {
  selectedProduct: null,
  catalogSearch: '',
  delivery: EMPTY_DELIVERY_FORM,
  step: 'idle',
  transactionId: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    /** Keeps the delivery draft. The card draft is cleared by the payment slice. */
    selectProduct: (state, action: PayloadAction<{ product: Product; catalogSearch: string }>) => {
      state.selectedProduct = action.payload.product;
      state.catalogSearch = action.payload.catalogSearch;
      state.step = 'idle';
      state.transactionId = null;
    },
    updateDelivery: (state, action: PayloadAction<Partial<DeliveryForm>>) => {
      state.delivery = { ...state.delivery, ...action.payload };
    },
    setCheckoutStep: (state, action: PayloadAction<CheckoutStep>) => {
      state.step = action.payload;
    },
    /** Keeps catalogSearch: the page uses it to go back to the catalog. */
    clearSelection: (state) => {
      state.selectedProduct = null;
      state.step = 'idle';
      state.transactionId = null;
    },
    paymentStarted: (state, action: PayloadAction<string>) => {
      state.step = 'payment';
      state.transactionId = action.payload;
    },
    /** After a final failure or a refusal: the next attempt is another transaction. */
    retryWithNewTransaction: (state) => {
      state.step = 'form';
      state.transactionId = null;
    },
    /** The request never arrived: repeating the same id cannot charge twice. */
    retrySameTransaction: (state) => {
      state.step = 'confirm';
    },
  },
});

export const {
  selectProduct,
  updateDelivery,
  setCheckoutStep,
  clearSelection,
  paymentStarted,
  retryWithNewTransaction,
  retrySameTransaction,
} = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectSelectedProduct = (state: RootState) => state.checkout.selectedProduct;
export const selectDelivery = (state: RootState) => state.checkout.delivery;
export const selectCheckoutStep = (state: RootState) => state.checkout.step;
export const selectCatalogSearch = (state: RootState) => state.checkout.catalogSearch;
export const selectTransactionId = (state: RootState) => state.checkout.transactionId;

/**
 * - creating: the POST is in progress.
 * - polling: the transaction is PENDING, or the outcome of the POST is unknown.
 * - slow: the polling limit passed without a final status.
 * - final: the transaction has a final status.
 * - rejected: the server refused the POST, no transaction was created.
 * - not-created: the POST never reached the server.
 */
export type PaymentPhase =
  'idle' | 'creating' | 'polling' | 'slow' | 'final' | 'rejected' | 'not-created';

/** Memory only: never persisted, so card data and identification never reach localStorage. */
export type PaymentState = {
  /** Draft: may be incomplete. */
  card: CardForm;
  /** Answers about any other transaction are ignored. */
  activeTransactionId: string | null;
  phase: PaymentPhase;
  transaction: Transaction | null;
  error: SerializedError | null;
};

export const initialPaymentState: PaymentState = {
  card: EMPTY_CARD_FORM,
  activeTransactionId: null,
  phase: 'idle',
  transaction: null,
  error: null,
};

/** Forgets the last attempt but keeps the card draft. */
const resetAttempt = (state: PaymentState): PaymentState => ({
  ...initialPaymentState,
  card: state.card,
});

const paymentSlice = createSlice({
  name: 'payment',
  initialState: initialPaymentState,
  reducers: {
    updateCard: (state, action: PayloadAction<Partial<CardForm>>) => {
      state.card = { ...state.card, ...action.payload };
    },
    clearCard: (state) => {
      state.card = EMPTY_CARD_FORM;
    },
    /** Also resumes the polling after a reload or with "Consultar de nuevo". */
    pollingStarted: (state, action: PayloadAction<string>) => {
      state.activeTransactionId = action.payload;
      state.phase = 'polling';
      state.error = null;
    },
    /** Once the transaction exists the card is not needed anymore, so it leaves the memory. */
    transactionReceived: (
      state,
      action: PayloadAction<{ id: string; transaction: Transaction }>,
    ) => {
      const { id, transaction } = action.payload;
      if (id !== state.activeTransactionId) return;
      state.transaction = transaction;
      state.card = EMPTY_CARD_FORM;
      if (isFinalTransaction(transaction)) state.phase = 'final';
      else if (state.phase === 'creating') state.phase = 'polling';
    },
    paymentRejected: (state, action: PayloadAction<{ id: string; error: SerializedError }>) => {
      if (action.payload.id !== state.activeTransactionId) return;
      state.phase = 'rejected';
      state.error = action.payload.error;
    },
    pollingTimedOut: (state, action: PayloadAction<string>) => {
      if (action.payload !== state.activeTransactionId || state.phase !== 'polling') return;
      state.phase = 'slow';
    },
    paymentNotCreated: (state, action: PayloadAction<string>) => {
      if (action.payload !== state.activeTransactionId || state.phase !== 'polling') return;
      state.phase = 'not-created';
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(selectProduct, () => initialPaymentState)
      .addCase(clearSelection, () => initialPaymentState)
      .addCase(retryWithNewTransaction, resetAttempt)
      .addCase(retrySameTransaction, resetAttempt)
      .addCase(paymentStarted, (state, action) => ({
        ...resetAttempt(state),
        activeTransactionId: action.payload,
        phase: 'creating',
      }));
  },
});

export const {
  updateCard,
  clearCard,
  pollingStarted,
  transactionReceived,
  paymentRejected,
  pollingTimedOut,
  paymentNotCreated,
} = paymentSlice.actions;
export const paymentReducer = paymentSlice.reducer;

export const selectCard = (state: RootState) => state.payment.card;
export const selectPayment = (state: RootState) => state.payment;

type AppThunk<R> = ThunkAction<Promise<R>, RootState, UseCases, UnknownAction>;

/**
 * Creates the transaction and charges the card. Everything up to the POST is synchronous: a
 * double click finds the step already changed, and the id is persisted before sending anything.
 */
export const startPayment = (): AppThunk<void> => async (dispatch, getState, useCases) => {
  const { checkout, payment } = getState();
  const { selectedProduct: product, delivery, step } = checkout;
  if (step !== 'confirm' || !product) return;

  const id = checkout.transactionId ?? useCases.generateTransactionId();
  dispatch(paymentStarted(id));

  const result = await useCases.createTransaction.execute({
    id,
    product,
    card: payment.card,
    delivery,
  });
  if (result.ok) {
    dispatch(transactionReceived({ id, transaction: result.value }));
    return;
  }
  const { error } = result;
  if (error instanceof RequestRejectedError || error instanceof NotFoundError) {
    dispatch(paymentRejected({ id, error: { code: error.code, message: error.message } }));
  } else if (getState().payment.activeTransactionId === id) {
    // Network, timeout, 5xx or an unreadable answer: it may have been charged, so ask.
    dispatch(pollingStarted(id));
  }
};

export type PollOutcome = 'found' | 'not-found' | 'unavailable';

/** Asks for the transaction once. Failures other than 404 do not change the state. */
export const pollTransaction =
  (id: string): AppThunk<PollOutcome> =>
  async (dispatch, _getState, useCases) => {
    const result = await useCases.getTransaction.execute(id);
    if (result.ok) {
      dispatch(transactionReceived({ id, transaction: result.value }));
      return 'found';
    }
    return result.error instanceof NotFoundError ? 'not-found' : 'unavailable';
  };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

const isIntAtLeast = (value: unknown, min: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min;

function isProduct(value: unknown): value is Product {
  if (!isObject(value) || !isObject(value.price)) return false;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.sku) &&
    isNonEmptyString(value.name) &&
    typeof value.description === 'string' &&
    isIntAtLeast(value.price.amount, 1) &&
    value.price.currency === 'COP' &&
    isIntAtLeast(value.stock, 0) &&
    isNonEmptyString(value.imageUrl)
  );
}

function isDeliveryForm(value: unknown): value is DeliveryForm {
  if (!isObject(value)) return false;
  return DELIVERY_FIELDS.every((field) => typeof value[field] === 'string');
}

const isCheckoutStep = (value: unknown): value is CheckoutStep =>
  CHECKOUT_STEPS.includes(value as CheckoutStep);

/** Guard used when rehydrating the persisted checkout slice. */
export function isCheckoutState(value: unknown): value is CheckoutState {
  if (!isObject(value)) return false;
  // A payment without its product or its id cannot be resumed.
  if (value.step === 'payment' && !(value.selectedProduct && value.transactionId)) return false;
  return (
    typeof value.catalogSearch === 'string' &&
    /^(\?.*)?$/.test(value.catalogSearch) &&
    (value.transactionId === null || isNonEmptyString(value.transactionId)) &&
    (value.selectedProduct === null || isProduct(value.selectedProduct)) &&
    isDeliveryForm(value.delivery) &&
    isCheckoutStep(value.step)
  );
}
