import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Page, PageMeta, Product, ProductQuery } from '@domain/product';
import type { UseCases } from '@infrastructure/container';
import type { RootState } from '@infrastructure/store';

export type SerializedError = { code: string; message: string };

export type ProductStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export type ProductState = {
  items: Product[];
  meta: PageMeta | null;
  status: ProductStatus;
  error: SerializedError | null;
  /** Only the response of this request is applied; older ones are ignored. */
  currentRequestId: string | null;
};

export const initialProductState: ProductState = {
  items: [],
  meta: null,
  status: 'idle',
  error: null,
  currentRequestId: null,
};

const createAppAsyncThunk = createAsyncThunk.withTypes<{
  state: RootState;
  extra: UseCases;
  rejectValue: SerializedError;
}>();

/** Translates the use case Result into fulfilled or rejectWithValue({ code, message }). */
export const fetchProducts = createAppAsyncThunk<Page<Product>, ProductQuery>(
  'product/fetchPage',
  async (query, { extra, rejectWithValue }) => {
    const result = await extra.getProducts.execute(query);
    if (!result.ok) {
      return rejectWithValue({ code: result.error.code, message: result.error.message });
    }
    return result.value;
  },
);

const productSlice = createSlice({
  name: 'product',
  initialState: initialProductState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state, action) => {
        state.status = 'loading';
        state.error = null;
        state.currentRequestId = action.meta.requestId;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.currentRequestId) return;
        state.status = 'succeeded';
        state.items = action.payload.items;
        state.meta = action.payload.meta;
        state.currentRequestId = null;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        if (action.meta.requestId !== state.currentRequestId) return;
        state.status = 'failed';
        state.error = action.payload ?? {
          code: 'UNEXPECTED_ERROR',
          message: action.error.message ?? 'Ocurrió un error inesperado.',
        };
        state.currentRequestId = null;
      });
  },
});

export const productReducer = productSlice.reducer;

export const selectProducts = (state: RootState) => state.product.items;
export const selectProductMeta = (state: RootState) => state.product.meta;
export const selectProductStatus = (state: RootState) => state.product.status;
export const selectProductError = (state: RootState) => state.product.error;
