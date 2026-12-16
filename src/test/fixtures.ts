import type { Product } from '@domain/product';

export function buildProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    name: 'Producto de prueba',
    description: 'Descripción de prueba',
    price: { amountInCents: 150_000_00, currency: 'COP' },
    stock: 5,
    imageUrl: '/images/test.svg',
    ...overrides,
  };
}

export const testProducts: Product[] = [
  buildProduct({ id: 'p-1', name: 'Audífonos', stock: 3 }),
  buildProduct({ id: 'p-2', name: 'Cámara agotada', stock: 0 }),
];
