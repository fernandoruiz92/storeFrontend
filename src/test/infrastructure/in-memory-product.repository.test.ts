import {
  DUMMY_PRODUCTS,
  InMemoryProductRepository,
} from '@infrastructure/in-memory-product.repository';

describe('InMemoryProductRepository', () => {
  it('returns the dummy catalog with at least 4 products and one out of stock', async () => {
    const result = await new InMemoryProductRepository().findAll();
    expect(result.ok).toBe(true);
    const products = result.ok ? result.value : [];
    expect(products.length).toBeGreaterThanOrEqual(4);
    expect(products.some((product) => product.stock === 0)).toBe(true);
    expect(products).toEqual(DUMMY_PRODUCTS);
  });

  it('returns copies so callers cannot mutate the catalog', async () => {
    const result = await new InMemoryProductRepository().findAll();
    if (result.ok) result.value[0]!.price.amountInCents = 1;
    expect(DUMMY_PRODUCTS[0]!.price.amountInCents).not.toBe(1);
  });

  it('supports custom products and a simulated delay', async () => {
    jest.useFakeTimers();
    const promise = new InMemoryProductRepository([], 300).findAll();
    jest.advanceTimersByTime(300);
    await expect(promise).resolves.toEqual({ ok: true, value: [] });
    jest.useRealTimers();
  });
});
