import type { RootState } from '@infrastructure/store';
import {
  checkoutReducer,
  clearSelection,
  initialCheckoutState,
  isCheckoutState,
  selectProduct,
  selectSelectedProduct,
} from '@presentation/state/checkout.slice';
import { buildProduct } from '../../fixtures';

const product = buildProduct();

describe('checkout slice', () => {
  it('stores a copy of the selected product and clears it', () => {
    const selected = checkoutReducer(initialCheckoutState, selectProduct(product));
    expect(selected.selectedProduct).toEqual(product);
    expect(checkoutReducer(selected, clearSelection())).toEqual(initialCheckoutState);
  });

  it('selectSelectedProduct reads the product', () => {
    const state = { checkout: { selectedProduct: product } } as RootState;
    expect(selectSelectedProduct(state)).toBe(product);
  });

  it.each([
    ['no selection', { selectedProduct: null }, true],
    ['a valid product', { selectedProduct: product }, true],
    ['a product with stock 0', { selectedProduct: { ...product, stock: 0 } }, true],
    ['the v1 shape', { selectedProductId: 'p-1' }, false],
    ['an empty object', {}, false],
    ['null', null, false],
    ['a string', 'x', false],
    ['a product id string', { selectedProduct: 'p-1' }, false],
    ['missing sku', { selectedProduct: { ...product, sku: undefined } }, false],
    ['empty id', { selectedProduct: { ...product, id: '' } }, false],
    ['missing name', { selectedProduct: { ...product, name: '' } }, false],
    ['non string description', { selectedProduct: { ...product, description: 1 } }, false],
    ['missing price', { selectedProduct: { ...product, price: undefined } }, false],
    [
      'price without amount',
      { selectedProduct: { ...product, price: { currency: 'COP' } } },
      false,
    ],
    [
      'decimal amount',
      { selectedProduct: { ...product, price: { amount: 1.5, currency: 'COP' } } },
      false,
    ],
    [
      'other currency',
      { selectedProduct: { ...product, price: { amount: 1, currency: 'USD' } } },
      false,
    ],
    ['negative stock', { selectedProduct: { ...product, stock: -1 } }, false],
    ['missing image', { selectedProduct: { ...product, imageUrl: '' } }, false],
  ])('isCheckoutState with %s is %p', (_label, value, expected) => {
    expect(isCheckoutState(value)).toBe(expected);
  });
});
