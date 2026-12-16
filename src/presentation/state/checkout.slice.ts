import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Product } from '@domain/product';
import type { RootState } from '@infrastructure/store';

/**
 * Keeps a copy of the chosen product: with pagination it may not be on the loaded page,
 * and there is no detail endpoint yet.
 */
export type CheckoutState = {
  selectedProduct: Product | null;
};

export const initialCheckoutState: CheckoutState = {
  selectedProduct: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    selectProduct: (state, action: PayloadAction<Product>) => {
      state.selectedProduct = action.payload;
    },
    clearSelection: (state) => {
      state.selectedProduct = null;
    },
  },
});

export const { selectProduct, clearSelection } = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectSelectedProduct = (state: RootState) => state.checkout.selectedProduct;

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

/** Guard used when rehydrating the persisted checkout slice. Validates the whole product. */
export function isCheckoutState(value: unknown): value is CheckoutState {
  if (!isObject(value)) return false;
  return value.selectedProduct === null || isProduct(value.selectedProduct);
}
