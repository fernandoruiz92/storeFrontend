import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import {
  MAX_FILTER_LENGTH,
  type Page,
  type Product,
  type ProductQuery,
  type ProductRepository,
} from '@domain/product';

/** Trims the filter, drops it when empty and caps it at MAX_FILTER_LENGTH. */
function normalizeFilter(filter: string | undefined): string | undefined {
  const trimmed = filter?.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_FILTER_LENGTH);
}

export class GetProductsUseCase {
  private readonly repository: ProductRepository;

  constructor(repository: ProductRepository) {
    this.repository = repository;
  }

  /** Never throws: any unexpected exception from the adapter becomes a failed Result. */
  async execute(query: ProductQuery): Promise<Result<Page<Product>, DomainError>> {
    const filter = normalizeFilter(query.filter);
    const normalized: ProductQuery = filter ? { page: query.page, filter } : { page: query.page };
    try {
      return await this.repository.findPage(normalized);
    } catch {
      return Result.fail(new UnexpectedError());
    }
  }
}
