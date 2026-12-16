import { isAvailable, type Product } from '@domain/product';

const product = (stock: number): Product => ({
  id: '1',
  name: 'P',
  description: 'D',
  price: { amountInCents: 100, currency: 'COP' },
  stock,
  imageUrl: '/p.svg',
});

describe('isAvailable', () => {
  it('is true when there is stock', () => {
    expect(isAvailable(product(1))).toBe(true);
  });

  it('is false when stock is zero', () => {
    expect(isAvailable(product(0))).toBe(false);
  });
});
