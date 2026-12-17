import type { AppEnv } from '@config/app-env';
import { CreateTransactionUseCase } from '@application/create-transaction.use-case';
import { GetProductsUseCase } from '@application/get-products.use-case';
import { GetTransactionUseCase } from '@application/get-transaction.use-case';
import { HttpProductRepository } from '@infrastructure/http-product.repository';
import { AxiosHttpClient } from '@infrastructure/axios-http-client';
import { LocalStorageAdapter } from '@infrastructure/local-storage.adapter';
import { createContainer } from '@infrastructure/container';

jest.mock('@infrastructure/http-product.repository');
jest.mock('@infrastructure/axios-http-client');

const env: AppEnv = {
  apiBaseUrl: 'http://api.test/v1',
  httpTimeoutMs: 2500,
};

describe('createContainer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('always wires the HTTP repository with an axios client', () => {
    const container = createContainer(env);
    expect(AxiosHttpClient).toHaveBeenCalledWith({
      apiBaseUrl: 'http://api.test/v1',
      httpTimeoutMs: 2500,
    });
    expect(HttpProductRepository).toHaveBeenCalledWith(
      jest.mocked(AxiosHttpClient).mock.instances[0],
    );
    expect(container.useCases.getProducts).toBeInstanceOf(GetProductsUseCase);
    expect(container.useCases.createTransaction).toBeInstanceOf(CreateTransactionUseCase);
    expect(container.useCases.getTransaction).toBeInstanceOf(GetTransactionUseCase);
    expect(container.storage).toBeInstanceOf(LocalStorageAdapter);
  });

  it('generates transaction ids with crypto.randomUUID', () => {
    const randomUUID = jest.fn(() => 'uuid-1');
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: randomUUID,
      configurable: true,
    });
    expect(createContainer(env).useCases.generateTransactionId()).toBe('uuid-1');
  });
});
