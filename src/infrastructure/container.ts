import type { AppEnv } from '@config/app-env';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { HttpProductRepository } from '@infrastructure/http-product.repository';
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

/**
 * Composition root: the only place that instantiates adapters and use cases.
 */
export function createContainer(env: AppEnv): Container {
  const http = new AxiosHttpClient({
    apiBaseUrl: env.apiBaseUrl,
    httpTimeoutMs: env.httpTimeoutMs,
  });
  const productRepository = new HttpProductRepository(http);
  return {
    useCases: {
      getProducts: new GetProductsUseCase(productRepository),
    },
    storage: new LocalStorageAdapter(),
  };
}
