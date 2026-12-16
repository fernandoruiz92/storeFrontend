import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '@infrastructure/store';

export type CheckoutState = {
  selectedProductId: string | null;
};

export const initialCheckoutState: CheckoutState = {
  selectedProductId: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    selectProduct: (state, action: PayloadAction<string>) => {
      state.selectedProductId = action.payload;
    },
    clearSelection: (state) => {
      state.selectedProductId = null;
    },
  },
});

export const { selectProduct, clearSelection } = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectSelectedProductId = (state: RootState) => state.checkout.selectedProductId;

/** Guard used when rehydrating the persisted checkout slice. */
export function isCheckoutState(value: unknown): value is CheckoutState {
  if (typeof value !== 'object' || value === null) return false;
  const { selectedProductId } = value as Record<string, unknown>;
  return (
    selectedProductId === null ||
    (typeof selectedProductId === 'string' && selectedProductId !== '')
  );
}
