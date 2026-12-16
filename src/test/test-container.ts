import type { Container } from '@infrastructure/container';
import { GetProductsUseCase } from '@application/get-products.use-case';
import type { Product, ProductRepository } from '@domain/product';
import type { StoragePort } from '@domain/ports';
import type { DomainError } from '@domain/errors';
import { Result } from '@domain/result';
import { testProducts } from './fixtures';
import { MemoryStorage } from './memory-storage';

export type TestContainerOptions = {
  findAll?: jest.Mock<Promise<Result<Product[], DomainError>>, []>;
  storage?: StoragePort;
};

export type TestContainer = Container & {
  findAll: jest.Mock<Promise<Result<Product[], DomainError>>, []>;
};

/** Container with a fake repository and in-memory storage. No adapters, no network. */
export function createTestContainer(options: TestContainerOptions = {}): TestContainer {
  const findAll = options.findAll ?? jest.fn(async () => Result.ok(testProducts));
  const repository: ProductRepository = { findAll };
  return {
    useCases: { getProducts: new GetProductsUseCase(repository) },
    storage: options.storage ?? new MemoryStorage(),
    findAll,
  };
}
