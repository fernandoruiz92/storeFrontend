import type { AppEnv } from '@config/app-env';
import { CreateTransactionUseCase } from '@application/create-transaction.use-case';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { GetTransactionUseCase } from '@application/get-transaction.use-case';
import { HttpProductRepository } from '@infrastructure/http-product.repository';
import { HttpTransactionRepository } from '@infrastructure/http-transaction.repository';
import type { StoragePort } from '@domain/ports';
import { AxiosHttpClient } from '@infrastructure/axios-http-client';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';

export type UseCases = {
  getProducts: GetProductsUseCase;
  createTransaction: CreateTransactionUseCase;
  getTransaction: GetTransactionUseCase;
  /** UUID v4 that identifies a payment before it is sent. */
  generateTransactionId: () => string;
};

export type Container = {
  useCases: UseCases;
  storage: StoragePort;
};

/**
 * Composition root: the only place that instantiates adapters and use cases.
 */
export function createContainer(env: AppEnv): Container {
  const http = new AxiosHttpClient({
    apiBaseUrl: env.apiBaseUrl,
    httpTimeoutMs: env.httpTimeoutMs,
  });
  const productRepository = new HttpProductRepository(http);
  const transactionRepository = new HttpTransactionRepository(http);
  return {
    useCases: {
      getProducts: new GetProductsUseCase(productRepository),
      createTransaction: new CreateTransactionUseCase(transactionRepository),
      getTransaction: new GetTransactionUseCase(transactionRepository),
      generateTransactionId: () => crypto.randomUUID(),
    },
    storage: new LocalStorageAdapter(),
  };
}
