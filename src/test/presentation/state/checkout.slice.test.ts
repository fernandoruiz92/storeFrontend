import { EMPTY_CARD_FORM, EMPTY_DELIVERY_FORM } from '@domain/payment';
import type { RootState } from '@infrastructure/store';
import {
  checkoutReducer,
  clearCard,
  clearSelection,
  initialCheckoutState,
  initialPaymentState,
  isCheckoutState,
  paymentReducer,
  selectCard,
  selectCheckoutStep,
  selectDelivery,
  selectProduct,
  selectSelectedProduct,
  setCheckoutStep,
  updateCard,
  updateDelivery,
} from '@presentation/state/checkout.slice';
import { buildCard, buildDelivery, buildProduct } from '../../fixtures';

const product = buildProduct();
const delivery = buildDelivery();
const card = buildCard();

describe('checkout slice', () => {
  it('starts idle with no selection and an empty delivery', () => {
    expect(initialCheckoutState).toEqual({
      selectedProduct: null,
      delivery: EMPTY_DELIVERY_FORM,
      step: 'idle',
    });
  });

  it('stores a copy of the selected product and clears it', () => {
    const selected = checkoutReducer(initialCheckoutState, selectProduct(product));
    expect(selected.selectedProduct).toEqual(product);
    expect(checkoutReducer(selected, clearSelection())).toEqual(initialCheckoutState);
  });

  it('selectProduct closes the flow and keeps the delivery draft', () => {
    const state = { selectedProduct: product, delivery, step: 'summary' as const };
    const other = buildProduct({ id: 'p-2' });
    expect(checkoutReducer(state, selectProduct(other))).toEqual({
      selectedProduct: other,
      delivery,
      step: 'idle',
    });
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
      checkout: { selectedProduct: product, delivery, step: 'form' },
      payment: { card },
    } as RootState;
    expect(selectSelectedProduct(state)).toBe(product);
    expect(selectDelivery(state)).toBe(delivery);
    expect(selectCheckoutStep(state)).toBe('form');
    expect(selectCard(state)).toBe(card);
  });

  const valid = { selectedProduct: product, delivery, step: 'idle' };

  it.each([
    ['no selection', { ...valid, selectedProduct: null }, true],
    ['a valid product', valid, true],
    ['a product with stock 0', { ...valid, selectedProduct: { ...product, stock: 0 } }, true],
    ['an empty delivery', { ...valid, delivery: EMPTY_DELIVERY_FORM }, true],
    ['each step', { ...valid, step: 'confirm' }, true],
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
    ['a delivery without notes', { ...valid, delivery: { ...delivery, notes: undefined } }, false],
    ['a numeric delivery field', { ...valid, delivery: { ...delivery, phone: 3001234567 } }, false],
    ['an unknown step', { ...valid, step: 'paid' }, false],
    ['a missing step', { selectedProduct: product, delivery }, false],
  ])('isCheckoutState with %s is %p', (_label, value, expected) => {
    expect(isCheckoutState(value)).toBe(expected);
  });
});

describe('payment slice', () => {
  it('starts with an empty card', () => {
    expect(initialPaymentState).toEqual({ card: EMPTY_CARD_FORM });
  });

  it('updateCard merges a partial draft and clearCard empties it', () => {
    const first = paymentReducer(initialPaymentState, updateCard({ number: '4242' }));
    const second = paymentReducer(first, updateCard({ cvc: '12' }));
    expect(second.card).toEqual({ ...EMPTY_CARD_FORM, number: '4242', cvc: '12' });
    expect(paymentReducer(second, clearCard())).toEqual(initialPaymentState);
  });

  it('empties the card when a product is selected', () => {
    expect(paymentReducer({ card }, selectProduct(product))).toEqual(initialPaymentState);
  });
});
