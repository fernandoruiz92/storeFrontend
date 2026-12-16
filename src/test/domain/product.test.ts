import { isAvailable, MAX_FILTER_LENGTH } from '@domain/product';
import { buildProduct } from '../fixtures';

describe('isAvailable', () => {
  it('is true when there is stock', () => {
    expect(isAvailable(buildProduct({ stock: 1 }))).toBe(true);
  });

  it('is false when stock is zero', () => {
    expect(isAvailable(buildProduct({ stock: 0 }))).toBe(false);
  });
});

describe('MAX_FILTER_LENGTH', () => {
  it('matches the backend limit', () => {
    expect(MAX_FILTER_LENGTH).toBe(200);
  });
});
