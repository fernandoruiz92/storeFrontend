import type { CardForm, DeliveryForm } from '@domain/payment';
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

/** A valid VISA test card. Its expiry is far in the future. */
export function buildCard(overrides: Partial<CardForm> = {}): CardForm {
  return {
    number: '4242424242424242',
    holder: 'Ana María Núñez',
    expiry: '12/35',
    cvc: '123',
    ...overrides,
  };
}

export function buildDelivery(overrides: Partial<DeliveryForm> = {}): DeliveryForm {
  return {
    fullName: 'Ana María Núñez',
    email: 'ana@correo.co',
    phone: '3001234567',
    address: 'Calle 10 # 20-30',
    city: 'Medellín',
    department: 'Antioquia',
    notes: '',
    ...overrides,
  };
}
