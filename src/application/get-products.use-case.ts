import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Product, ProductRepository } from '@domain/product';

export class GetProductsUseCase {
  private readonly repository: ProductRepository;

  constructor(repository: ProductRepository) {
    this.repository = repository;
  }

  /** Never throws: any unexpected exception from the adapter becomes a failed Result. */
  async execute(): Promise<Result<Product[], DomainError>> {
    try {
      return await this.repository.findAll();
    } catch {
      return Result.fail(new UnexpectedError());
    }
  }
}
