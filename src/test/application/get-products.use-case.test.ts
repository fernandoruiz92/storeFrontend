import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Product, ProductRepository } from '@domain/product';
import { GetProductsUseCase } from '@application/get-products.use-case';

const products: Product[] = [
  {
    id: '1',
    name: 'P',
    description: 'D',
    price: { amountInCents: 100, currency: 'COP' },
    stock: 1,
    imageUrl: '/p.svg',
  },
];

function repositoryReturning(findAll: ProductRepository['findAll']): ProductRepository {
  return { findAll: jest.fn(findAll) };
}

describe('GetProductsUseCase', () => {
  it('returns the products from the repository', async () => {
    const repository = repositoryReturning(async () => Result.ok(products));
    const result = await new GetProductsUseCase(repository).execute();
    expect(result).toEqual(Result.ok(products));
    expect(repository.findAll).toHaveBeenCalledTimes(1);
  });

  it('propagates repository failures as a failed Result', async () => {
    const error = new NetworkError();
    const repository = repositoryReturning(async () => Result.fail(error));
    await expect(new GetProductsUseCase(repository).execute()).resolves.toEqual(Result.fail(error));
  });

  it('does not throw when the repository throws', async () => {
    const repository = repositoryReturning(async () => {
      throw new Error('boom');
    });
    const result = await new GetProductsUseCase(repository).execute();
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('UNEXPECTED_ERROR');
  });
});
