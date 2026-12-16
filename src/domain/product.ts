import type { DomainError } from './errors';
import type { Result } from './result';

export type Currency = 'COP';

export type Money = {
  amountInCents: number;
  currency: Currency;
};

export type Product = {
  id: string;
  name: string;
  description: string;
  price: Money;
  stock: number;
  imageUrl: string;
};

export function isAvailable(product: Product): boolean {
  return product.stock > 0;
}

/** Port: where products come from. Implemented in infrastructure. */
export interface ProductRepository {
  findAll(): Promise<Result<Product[], DomainError>>;
}
