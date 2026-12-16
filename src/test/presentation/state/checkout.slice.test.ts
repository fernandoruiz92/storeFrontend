import type { RootState } from '@infrastructure/store';
import {
  checkoutReducer,
  clearSelection,
  initialCheckoutState,
  isCheckoutState,
  selectProduct,
  selectSelectedProductId,
} from '@presentation/state/checkout.slice';

describe('checkout slice', () => {
  it('selects and clears a product', () => {
    const selected = checkoutReducer(initialCheckoutState, selectProduct('p-1'));
    expect(selected.selectedProductId).toBe('p-1');
    expect(checkoutReducer(selected, clearSelection())).toEqual(initialCheckoutState);
  });

  it('selectSelectedProductId reads the id', () => {
    const state = { checkout: { selectedProductId: 'x' } } as RootState;
    expect(selectSelectedProductId(state)).toBe('x');
  });

  it.each([
    [{ selectedProductId: null }, true],
    [{ selectedProductId: 'p-1' }, true],
    [{ selectedProductId: '' }, false],
    [{ selectedProductId: 5 }, false],
    [{}, false],
    [null, false],
    ['x', false],
  ])('isCheckoutState(%p) is %p', (value, expected) => {
    expect(isCheckoutState(value)).toBe(expected);
  });
});
