import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit';
import type { Product } from '@domain/product';
import type { UseCases } from '@infrastructure/container';
import type { RootState } from '@infrastructure/store';

export type SerializedError = { code: string; message: string };

export type ProductStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export type ProductState = {
  items: Product[];
  status: ProductStatus;
  error: SerializedError | null;
};

export const initialProductState: ProductState = {
  items: [],
  status: 'idle',
  error: null,
};

const createAppAsyncThunk = createAsyncThunk.withTypes<{
  state: RootState;
  extra: UseCases;
  rejectValue: SerializedError;
}>();

/** Translates the use case Result into fulfilled or rejectWithValue({ code, message }). */
export const fetchProducts = createAppAsyncThunk<Product[], void>(
  'product/fetchAll',
  async (_, { extra, rejectWithValue }) => {
    const result = await extra.getProducts.execute();
    if (!result.ok) {
      return rejectWithValue({ code: result.error.code, message: result.error.message });
    }
    return result.value;
  },
  {
    // Avoid duplicate requests while one is in flight (e.g. StrictMode double effects).
    condition: (_, { getState }) => getState().product.status !== 'loading',
  },
);

const productSlice = createSlice({
  name: 'product',
  initialState: initialProductState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? {
          code: 'UNEXPECTED_ERROR',
          message: action.error.message ?? 'Ocurrió un error inesperado.',
        };
      });
  },
});

export const productReducer = productSlice.reducer;

export const selectProducts = (state: RootState) => state.product.items;
export const selectProductStatus = (state: RootState) => state.product.status;
export const selectProductError = (state: RootState) => state.product.error;

export const selectProductById = createSelector(
  [selectProducts, (_: RootState, id: string | null) => id],
  (products, id) => (id === null ? undefined : products.find((product) => product.id === id)),
);
