import { NetworkError } from '@domain/errors';
import { Result } from '@domain/result';
import { MAX_FILTER_LENGTH, type ProductRepository } from '@domain/product';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { buildPage } from '../fixtures';

function repositoryReturning(findPage: ProductRepository['findPage']) {
  return { findPage: jest.fn(findPage) };
}

const page = buildPage();

describe('GetProductsUseCase', () => {
  it('returns the page from the repository', async () => {
    const repository = repositoryReturning(async () => Result.ok(page));
    const result = await new GetProductsUseCase(repository).execute({ page: 2 });
    expect(result).toEqual(Result.ok(page));
    expect(repository.findPage).toHaveBeenCalledWith({ page: 2 });
  });

  it('trims the filter', async () => {
    const repository = repositoryReturning(async () => Result.ok(page));
    await new GetProductsUseCase(repository).execute({ page: 1, filter: '  camisa ' });
    expect(repository.findPage).toHaveBeenCalledWith({ page: 1, filter: 'camisa' });
  });

  it.each([[''], ['   '], [undefined]])('drops an empty filter (%p)', async (filter) => {
    const repository = repositoryReturning(async () => Result.ok(page));
    await new GetProductsUseCase(repository).execute({ page: 1, filter });
    expect(repository.findPage).toHaveBeenCalledWith({ page: 1 });
  });

  it('caps the filter at MAX_FILTER_LENGTH characters', async () => {
    const repository = repositoryReturning(async () => Result.ok(page));
    await new GetProductsUseCase(repository).execute({ page: 1, filter: 'a'.repeat(250) });
    expect(repository.findPage).toHaveBeenCalledWith({
      page: 1,
      filter: 'a'.repeat(MAX_FILTER_LENGTH),
    });
  });

  it('propagates repository failures as a failed Result', async () => {
    const error = new NetworkError();
    const repository = repositoryReturning(async () => Result.fail(error));
    await expect(new GetProductsUseCase(repository).execute({ page: 1 })).resolves.toEqual(
      Result.fail(error),
    );
  });

  it('does not throw when the repository throws', async () => {
    const repository = repositoryReturning(async () => {
      throw new Error('boom');
    });
    const result = await new GetProductsUseCase(repository).execute({ page: 1 });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('UNEXPECTED_ERROR');
  });
});
