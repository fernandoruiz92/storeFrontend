import type { Page, PageMeta, Product } from '@domain/product';

export function buildProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    sku: 'SKU-001',
    name: 'Producto de prueba',
    description: 'Descripción de prueba',
    price: { amount: 150_000, currency: 'COP' },
    stock: 5,
    imageUrl: 'https://cdn.test/test.jpg',
    ...overrides,
  };
}

export const testProducts: Product[] = [
  buildProduct({ id: 'p-1', sku: 'AUD-001', name: 'Audífonos', stock: 3 }),
  buildProduct({ id: 'p-2', sku: 'CAM-002', name: 'Cámara agotada', stock: 0 }),
];

export function buildMeta(overrides: Partial<PageMeta> = {}): PageMeta {
  return { page: 1, limit: 5, totalItems: 2, totalPages: 1, ...overrides };
}

export function buildPage(
  items: Product[] = testProducts,
  meta: Partial<PageMeta> = {},
): Page<Product> {
  return { items, meta: buildMeta({ totalItems: items.length, ...meta }) };
}
