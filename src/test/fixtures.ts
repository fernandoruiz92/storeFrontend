import type { CardForm, DeliveryForm } from '@domain/payment';
import type { Page, PageMeta, Product } from '@domain/product';
import type { Transaction } from '@domain/transaction';
import {
  type CheckoutState,
  initialCheckoutState,
  initialPaymentState,
  type PaymentState,
} from '@presentation/state/checkout.slice';

export const TRANSACTION_ID = '3f0c8a52-7d0e-4c55-9b1a-2f6f0a7f1c11';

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
    legalIdType: 'CC',
    legalId: '1020304050',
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
    ...overrides,
  };
}

export function buildTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: TRANSACTION_ID,
    reference: 'TX-20261217-AB12CD34',
    status: 'PENDING',
    statusMessage: null,
    total: { amount: 100_900, currency: 'COP' },
    cardBrand: 'VISA',
    cardLastFour: '4242',
    deliveryStatus: 'PENDING',
    ...overrides,
  };
}

export function buildCheckout(overrides: Partial<CheckoutState> = {}): CheckoutState {
  return { ...initialCheckoutState, ...overrides };
}

export function buildPayment(overrides: Partial<PaymentState> = {}): PaymentState {
  return { ...initialPaymentState, ...overrides };
}
