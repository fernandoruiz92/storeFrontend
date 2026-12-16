import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient } from '@domain/ports';
import { HttpProductRepository, PRODUCTS_PATH } from '@infrastructure/http-product.repository';

const dto = {
  id: 'a1',
  name: 'Name',
  description: 'Desc',
  priceInCents: 500000,
  currency: 'COP',
  stock: 2,
  imageUrl: '/images/a.svg',
};

function httpReturning(result: Awaited<ReturnType<HttpClient['get']>>): HttpClient {
  return { get: jest.fn().mockResolvedValue(result) };
}

describe('HttpProductRepository', () => {
  it('requests GET /products and maps DTOs to products', async () => {
    const http = httpReturning(Result.ok([dto]));
    const result = await new HttpProductRepository(http).findAll();
    expect(http.get).toHaveBeenCalledWith(PRODUCTS_PATH);
    expect(result).toEqual(
      Result.ok([
        {
          id: 'a1',
          name: 'Name',
          description: 'Desc',
          price: { amountInCents: 500000, currency: 'COP' },
          stock: 2,
          imageUrl: '/images/a.svg',
        },
      ]),
    );
  });

  it('propagates HTTP failures', async () => {
    const error = new NetworkError();
    const result = await new HttpProductRepository(httpReturning(Result.fail(error))).findAll();
    expect(result).toEqual(Result.fail(error));
  });

  it.each([
    ['not an array', { items: [] }],
    ['invalid item', [{ ...dto, priceInCents: 'free' }]],
  ])('fails with UnexpectedError when the body is %s', async (_label, body) => {
    const result = await new HttpProductRepository(httpReturning(Result.ok(body))).findAll();
    expect(!result.ok && result.error.code).toBe('UNEXPECTED_ERROR');
  });
});
