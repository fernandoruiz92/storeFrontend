import type { Product } from '@domain/product';

/** Contract of GET /api/v1/products (array of ProductDto). */
export type ProductDto = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  currency: 'COP';
  stock: number;
  imageUrl: string;
};

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

const isNonNegativeInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

export function isProductDto(value: unknown): value is ProductDto {
  if (typeof value !== 'object' || value === null) return false;
  const dto = value as Record<string, unknown>;
  return (
    isNonEmptyString(dto.id) &&
    isNonEmptyString(dto.name) &&
    typeof dto.description === 'string' &&
    isNonNegativeInt(dto.priceInCents) &&
    dto.currency === 'COP' &&
    isNonNegativeInt(dto.stock) &&
    isNonEmptyString(dto.imageUrl)
  );
}

export function toProduct(dto: ProductDto): Product {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description,
    price: { amountInCents: dto.priceInCents, currency: dto.currency },
    stock: dto.stock,
    imageUrl: dto.imageUrl,
  };
}
