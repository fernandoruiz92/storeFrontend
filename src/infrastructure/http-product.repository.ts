import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient } from '@domain/ports';
import type { Page, Product, ProductQuery, ProductRepository } from '@domain/product';
import { isProductPageDto, toProductPage } from './product.mapper';

export const PRODUCTS_PATH = '/products';

export class HttpProductRepository implements ProductRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  /** `limit` is never sent: the backend default (5) applies. */
  async findPage({ page, filter }: ProductQuery): Promise<Result<Page<Product>, DomainError>> {
    const response = await this.http.get<unknown>(PRODUCTS_PATH, { page, filter });
    return Result.flatMap(response, (body) => {
      if (!isProductPageDto(body)) {
        return Result.fail(new UnexpectedError('La respuesta de productos no es válida.'));
      }
      return Result.ok(toProductPage(body));
    });
  }
}
