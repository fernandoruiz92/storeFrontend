import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient } from '@domain/ports';
import { HttpProductRepository, PRODUCTS_PATH } from '@infrastructure/http-product.repository';

const dto = {
  id: 'a1',
  sku: 'CAM-001',
  name: 'Name',
  description: 'Desc',
  price: 50_000,
  stock: 2,
  imageUrl: 'https://cdn.test/a.jpg',
};
const meta = { page: 1, limit: 5, totalItems: 1, totalPages: 1 };

function httpReturning(result: Awaited<ReturnType<HttpClient['get']>>): HttpClient {
  return { get: jest.fn().mockResolvedValue(result), post: jest.fn() };
}

describe('HttpProductRepository', () => {
  it('requests GET /products with page and filter and maps the page', async () => {
    const http = httpReturning(Result.ok({ items: [dto], meta }));
    const result = await new HttpProductRepository(http).findPage({ page: 2, filter: 'camisa' });
    expect(http.get).toHaveBeenCalledWith(PRODUCTS_PATH, { page: 2, filter: 'camisa' });
    expect(result).toEqual(
      Result.ok({
        items: [
          {
            id: 'a1',
            sku: 'CAM-001',
            name: 'Name',
            description: 'Desc',
            price: { amount: 50_000, currency: 'COP' },
            stock: 2,
            imageUrl: 'https://cdn.test/a.jpg',
          },
        ],
        meta,
      }),
    );
  });

  it('never sends limit and leaves filter undefined when absent', async () => {
    const http = httpReturning(Result.ok({ items: [], meta: { ...meta, totalItems: 0 } }));
    await new HttpProductRepository(http).findPage({ page: 1 });
    expect(http.get).toHaveBeenCalledWith(PRODUCTS_PATH, { page: 1, filter: undefined });
  });

  it('propagates HTTP failures', async () => {
    const error = new NetworkError();
    const result = await new HttpProductRepository(httpReturning(Result.fail(error))).findPage({
      page: 1,
    });
    expect(result).toEqual(Result.fail(error));
  });

  it.each([
    ['an array', [dto]],
    ['an item with a decimal price', { items: [{ ...dto, price: 10.5 }], meta }],
    ['missing meta', { items: [dto] }],
  ])('fails with UnexpectedError when the body is %s', async (_label, body) => {
    const result = await new HttpProductRepository(httpReturning(Result.ok(body))).findPage({
      page: 1,
    });
    expect(!result.ok && result.error.code).toBe('UNEXPECTED_ERROR');
  });
});
