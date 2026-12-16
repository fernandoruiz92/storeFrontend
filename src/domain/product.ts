import type { DomainError } from './errors';
import type { Result } from './result';

export type Currency = 'COP';

/** Amount in whole pesos, the same unit the backend uses. */
export type Money = {
  amount: number;
  currency: Currency;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: Money;
  stock: number;
  imageUrl: string;
};

export function isAvailable(product: Product): boolean {
  return product.stock > 0;
}

/** Longest filter the backend accepts. */
export const MAX_FILTER_LENGTH = 200;

export type ProductQuery = {
  page: number;
  filter?: string;
};

export type PageMeta = {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
};

export type Page<T> = {
  items: T[];
  meta: PageMeta;
};

/** Port: where products come from. Implemented in infrastructure. */
export interface ProductRepository {
  findPage(query: ProductQuery): Promise<Result<Page<Product>, DomainError>>;
}
