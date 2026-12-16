import type { Page, PageMeta, Product } from '@domain/product';

/** Item of GET /api/v1/products. `price` is in whole COP pesos. */
export type ProductDto = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  imageUrl: string;
};

/** Contract of GET /api/v1/products?page&filter. */
export type ProductPageDto = {
  items: ProductDto[];
  meta: PageMeta;
};

type UnknownRecord = Record<string, unknown>;

const isObject = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

const isIntAtLeast = (value: unknown, min: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min;

export function isProductDto(value: unknown): value is ProductDto {
  if (!isObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.sku) &&
    isNonEmptyString(value.name) &&
    typeof value.description === 'string' &&
    isIntAtLeast(value.price, 1) &&
    isIntAtLeast(value.stock, 0) &&
    isNonEmptyString(value.imageUrl)
  );
}

function isPageMeta(value: unknown): value is PageMeta {
  if (!isObject(value)) return false;
  return (
    isIntAtLeast(value.page, 1) &&
    isIntAtLeast(value.limit, 1) &&
    isIntAtLeast(value.totalItems, 0) &&
    isIntAtLeast(value.totalPages, 0)
  );
}

export function isProductPageDto(value: unknown): value is ProductPageDto {
  if (!isObject(value)) return false;
  return Array.isArray(value.items) && value.items.every(isProductDto) && isPageMeta(value.meta);
}

export function toProduct(dto: ProductDto): Product {
  return {
    id: dto.id,
    sku: dto.sku,
    name: dto.name,
    description: dto.description,
    price: { amount: dto.price, currency: 'COP' },
    stock: dto.stock,
    imageUrl: dto.imageUrl,
  };
}

export function toProductPage(dto: ProductPageDto): Page<Product> {
  const { page, limit, totalItems, totalPages } = dto.meta;
  return {
    items: dto.items.map(toProduct),
    meta: { page, limit, totalItems, totalPages },
  };
}
