import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  type CardForm,
  type DeliveryForm,
  DELIVERY_FIELDS,
  EMPTY_CARD_FORM,
  EMPTY_DELIVERY_FORM,
} from '@domain/payment';
import type { Product } from '@domain/product';
import type { RootState } from '@infrastructure/store';

export type CheckoutStep = 'idle' | 'form' | 'summary' | 'confirm';

export const CHECKOUT_STEPS: readonly CheckoutStep[] = ['idle', 'form', 'summary', 'confirm'];

/**
 * Persisted. Keeps a copy of the chosen product (with pagination it may not be on the loaded
 * page, and there is no detail endpoint yet), the delivery draft and the step of the flow.
 */
export type CheckoutState = {
  selectedProduct: Product | null;
  /** Draft: may be incomplete. */
  delivery: DeliveryForm;
  step: CheckoutStep;
};

export const initialCheckoutState: CheckoutState = {
  selectedProduct: null,
  delivery: EMPTY_DELIVERY_FORM,
  step: 'idle',
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    /** Keeps the delivery draft. The card draft is cleared by the payment slice. */
    selectProduct: (state, action: PayloadAction<Product>) => {
      state.selectedProduct = action.payload;
      state.step = 'idle';
    },
    updateDelivery: (state, action: PayloadAction<Partial<DeliveryForm>>) => {
      state.delivery = { ...state.delivery, ...action.payload };
    },
    setCheckoutStep: (state, action: PayloadAction<CheckoutStep>) => {
      state.step = action.payload;
    },
    clearSelection: (state) => {
      state.selectedProduct = null;
      state.step = 'idle';
    },
  },
});

export const { selectProduct, updateDelivery, setCheckoutStep, clearSelection } =
  checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectSelectedProduct = (state: RootState) => state.checkout.selectedProduct;
export const selectDelivery = (state: RootState) => state.checkout.delivery;
export const selectCheckoutStep = (state: RootState) => state.checkout.step;

/** Memory only: never persisted, so card data never reaches localStorage. */
export type PaymentState = {
  /** Draft: may be incomplete. */
  card: CardForm;
};

export const initialPaymentState: PaymentState = {
  card: EMPTY_CARD_FORM,
};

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
  },
  extraReducers: (builder) => {
    builder.addCase(selectProduct, (state) => {
      state.card = EMPTY_CARD_FORM;
    });
  },
});

export const { updateCard, clearCard } = paymentSlice.actions;
export const paymentReducer = paymentSlice.reducer;

export const selectCard = (state: RootState) => state.payment.card;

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
  return (
    (value.selectedProduct === null || isProduct(value.selectedProduct)) &&
    isDeliveryForm(value.delivery) &&
    isCheckoutStep(value.step)
  );
}
