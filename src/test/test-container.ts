import type { Container } from '@infrastructure/container';
import { CreateTransactionUseCase } from '@application/create-transaction.use-case';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { GetTransactionUseCase } from '@application/get-transaction.use-case';
import type { Page, Product, ProductQuery, ProductRepository } from '@domain/product';
import type { StoragePort } from '@domain/ports';
import type { DomainError } from '@domain/errors';
import { Result } from '@domain/result';
import type { NewTransaction, Transaction } from '@domain/transaction';
import { buildPage, buildTransaction, TRANSACTION_ID } from './fixtures';
import { MemoryStorage } from './memory-storage';

export type FindPageMock = jest.Mock<Promise<Result<Page<Product>, DomainError>>, [ProductQuery]>;

export type TransactionResult = Result<Transaction, DomainError>;
export type CreateTransactionMock = jest.Mock<Promise<TransactionResult>, [NewTransaction]>;
export type FindTransactionMock = jest.Mock<Promise<TransactionResult>, [string]>;

export type TestContainerOptions = {
  findPage?: (query: ProductQuery) => Promise<Result<Page<Product>, DomainError>>;
  createTransaction?: (input: NewTransaction) => Promise<TransactionResult>;
  findTransaction?: (id: string) => Promise<TransactionResult>;
  generateTransactionId?: () => string;
  storage?: StoragePort;
};

export type TestContainer = Container & {
  findPage: FindPageMock;
  createTransaction: CreateTransactionMock;
  findTransaction: FindTransactionMock;
};

/** Container with a fake repository and in-memory storage. No adapters, no network. */
export function createTestContainer(options: TestContainerOptions = {}): TestContainer {
  const findPage: FindPageMock = jest.fn(options.findPage ?? (async () => Result.ok(buildPage())));
  const repository: ProductRepository = { findPage };
  // By default the payment is created and stays PENDING.
  const pending = async () => Result.ok(buildTransaction());
  const createTransaction: CreateTransactionMock = jest.fn(options.createTransaction ?? pending);
  const findTransaction: FindTransactionMock = jest.fn(options.findTransaction ?? pending);
  const transactions = { create: createTransaction, findById: findTransaction };
  return {
    useCases: {
      getProducts: new GetProductsUseCase(repository),
      createTransaction: new CreateTransactionUseCase(transactions),
      getTransaction: new GetTransactionUseCase(transactions),
      generateTransactionId: options.generateTransactionId ?? (() => TRANSACTION_ID),
    },
    storage: options.storage ?? new MemoryStorage(),
    findPage,
    createTransaction,
    findTransaction,
  };
}
