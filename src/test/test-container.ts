import type { Container } from '@infrastructure/container';
import { GetProductsUseCase } from '@application/get-products.use-case';
import type { Page, Product, ProductQuery, ProductRepository } from '@domain/product';
import type { StoragePort } from '@domain/ports';
import type { DomainError } from '@domain/errors';
import { Result } from '@domain/result';
import { buildPage } from './fixtures';
import { MemoryStorage } from './memory-storage';

export type FindPageMock = jest.Mock<Promise<Result<Page<Product>, DomainError>>, [ProductQuery]>;

export type TestContainerOptions = {
  findPage?: FindPageMock;
  storage?: StoragePort;
};

export type TestContainer = Container & {
  findPage: FindPageMock;
};

/** Container with a fake repository and in-memory storage. No adapters, no network. */
export function createTestContainer(options: TestContainerOptions = {}): TestContainer {
  const findPage: FindPageMock =
    options.findPage ??
    (jest.fn() as FindPageMock).mockImplementation(async () => Result.ok(buildPage()));
  const repository: ProductRepository = { findPage };
  return {
    useCases: { getProducts: new GetProductsUseCase(repository) },
    storage: options.storage ?? new MemoryStorage(),
    findPage,
  };
}
