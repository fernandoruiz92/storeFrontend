import type { AppEnv } from '@config/app-env';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { HttpProductRepository } from '@infrastructure/http-product.repository';
import { InMemoryProductRepository } from '@infrastructure/in-memory-product.repository';
import { AxiosHttpClient } from '@infrastructure/axios-http-client';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';
import { createContainer } from '@infrastructure/container';

jest.mock('@infrastructure/http-product.repository');
jest.mock('@infrastructure/in-memory-product.repository');
jest.mock('@infrastructure/axios-http-client');

const env: AppEnv = {
  apiBaseUrl: 'http://api.test/v1',
  useMockApi: true,
  httpTimeoutMs: 2500,
};

describe('createContainer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('wires the in-memory repository when useMockApi is true', () => {
    const container = createContainer(env);
    expect(InMemoryProductRepository).toHaveBeenCalledTimes(1);
    expect(HttpProductRepository).not.toHaveBeenCalled();
    expect(AxiosHttpClient).not.toHaveBeenCalled();
    expect(container.useCases.getProducts).toBeInstanceOf(GetProductsUseCase);
    expect(container.storage).toBeInstanceOf(LocalStorageAdapter);
  });

  it('wires the HTTP repository with an axios client when useMockApi is false', () => {
    createContainer({ ...env, useMockApi: false });
    expect(AxiosHttpClient).toHaveBeenCalledWith({
      apiBaseUrl: 'http://api.test/v1',
      httpTimeoutMs: 2500,
    });
    expect(HttpProductRepository).toHaveBeenCalledWith(
      jest.mocked(AxiosHttpClient).mock.instances[0],
    );
    expect(InMemoryProductRepository).not.toHaveBeenCalled();
  });
});
