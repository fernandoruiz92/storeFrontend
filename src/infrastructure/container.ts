import type { AppEnv } from '@config/app-env';
import { GetProductsUseCase } from '@application/get-products.use-case';
import type { ProductRepository } from '@domain/product';
import { HttpProductRepository } from '@infrastructure/http-product.repository';
import { InMemoryProductRepository } from '@infrastructure/in-memory-product.repository';
import type { StoragePort } from '@domain/ports';
import { AxiosHttpClient } from '@infrastructure/axios-http-client';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';

export type UseCases = {
  getProducts: GetProductsUseCase;
};

export type Container = {
  useCases: UseCases;
  storage: StoragePort;
};

/** Simulated latency of the in-memory catalog, so the loading state is visible in dev. */
const MOCK_API_DELAY_MS = 600;

function createProductRepository(env: AppEnv): ProductRepository {
  if (env.useMockApi) {
    return new InMemoryProductRepository(undefined, MOCK_API_DELAY_MS);
  }
  const http = new AxiosHttpClient({
    apiBaseUrl: env.apiBaseUrl,
    httpTimeoutMs: env.httpTimeoutMs,
  });
  return new HttpProductRepository(http);
}

/**
 * Composition root: the only place that instantiates adapters and use cases.
 */
export function createContainer(env: AppEnv): Container {
  const productRepository = createProductRepository(env);
  return {
    useCases: {
      getProducts: new GetProductsUseCase(productRepository),
    },
    storage: new LocalStorageAdapter(),
  };
}
