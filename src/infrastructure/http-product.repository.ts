import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { HttpClient } from '@domain/ports';
import type { Product, ProductRepository } from '@domain/product';
import { isProductDto, type ProductDto, toProduct } from './product.mapper';

export const PRODUCTS_PATH = '/products';

export class HttpProductRepository implements ProductRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async findAll(): Promise<Result<Product[], DomainError>> {
    const response = await this.http.get<unknown>(PRODUCTS_PATH);
    return Result.flatMap(response, (body) => {
      if (!Array.isArray(body) || !body.every(isProductDto)) {
        return Result.fail(new UnexpectedError('La respuesta de productos no es válida.'));
      }
      return Result.ok((body as ProductDto[]).map(toProduct));
    });
  }
}
