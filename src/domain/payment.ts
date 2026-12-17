import type { Money, Product } from './product';

export type CardBrand = 'VISA' | 'MASTERCARD';

export type CardForm = {
  /** Digits only, no spaces, at most 16. */
  number: string;
  holder: string;
  /** "MM/AA". */
  expiry: string;
  /** 3 digits. */
  cvc: string;
};

export type DeliveryForm = {
  fullName: string;
  email: string;
  /** 10 digits, starts with 3. */
  phone: string;
  address: string;
  city: string;
  department: string;
  /** Optional, may be ''. */
  notes: string;
};

/** Spanish error message per invalid field. An empty object means the form is valid. */
export type FieldErrors<F> = Partial<Record<keyof F, string>>;

export type PaymentSummary = {
  /** Product price × 1. */
  productAmount: Money;
  baseFee: Money;
  shippingFee: Money;
  total: Money;
};

export const BASE_FEE: Money = { amount: 3000, currency: 'COP' };
export const SHIPPING_FEE: Money = { amount: 8000, currency: 'COP' };

export const CARD_NUMBER_LENGTH = 16;
export const CVC_LENGTH = 3;
export const MAX_NOTES_LENGTH = 200;

export const CARD_BRAND_LABEL: Record<CardBrand, string> = {
  VISA: 'VISA',
  MASTERCARD: 'MasterCard',
};

export const EMPTY_CARD_FORM: CardForm = { number: '', holder: '', expiry: '', cvc: '' };

export const EMPTY_DELIVERY_FORM: DeliveryForm = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  department: '',
  notes: '',
};

export const CARD_FIELDS: (keyof CardForm)[] = ['number', 'holder', 'expiry', 'cvc'];

export const DELIVERY_FIELDS: (keyof DeliveryForm)[] = [
  'fullName',
  'email',
  'phone',
  'address',
  'city',
  'department',
  'notes',
];

const digitsOf = (value: string): string => value.replace(/\D/g, '');

/** VISA starts with 4. MasterCard starts with 51–55 or 2221–2720. Anything else is null. */
export function detectCardBrand(number: string): CardBrand | null {
  const digits = digitsOf(number);
  if (digits.startsWith('4')) return 'VISA';
  const two = Number(digits.slice(0, 2));
  if (digits.length >= 2 && two >= 51 && two <= 55) return 'MASTERCARD';
  const four = Number(digits.slice(0, 4));
  if (digits.length >= 4 && four >= 2221 && four <= 2720) return 'MASTERCARD';
  return null;
}

export function isLuhnValid(number: string): boolean {
  const digits = digitsOf(number);
  if (digits.length === 0) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

const HOLDER_PATTERN = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{2,60}$/;
const EXPIRY_PATTERN = /^(\d{2})\/(\d{2})$/;
const CVC_PATTERN = /^\d{3}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^3\d{9}$/;

function cardNumberError(number: string): string | undefined {
  const digits = digitsOf(number);
  if (digits.length === 0) return 'Número de tarjeta inválido';
  if (detectCardBrand(digits) === null) return 'Solo aceptamos VISA o MasterCard';
  if (digits.length !== CARD_NUMBER_LENGTH || !isLuhnValid(digits)) {
    return 'Número de tarjeta inválido';
  }
  return undefined;
}

function expiryError(expiry: string, now: Date): string | undefined {
  const match = EXPIRY_PATTERN.exec(expiry);
  if (!match) return 'Fecha inválida';
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return 'Fecha inválida';
  const expiresAt = year * 12 + month;
  const current = now.getFullYear() * 12 + now.getMonth() + 1;
  return expiresAt < current ? 'La tarjeta está vencida' : undefined;
}

const lengthBetween = (value: string, min: number, max: number): boolean => {
  const length = value.trim().length;
  return length >= min && length <= max;
};

/** Validates the card. `now` is injected so tests do not depend on the real date. */
export function validateCard(card: CardForm, now: Date): FieldErrors<CardForm> {
  const errors: FieldErrors<CardForm> = {};
  const numberError = cardNumberError(card.number);
  if (numberError) errors.number = numberError;
  if (!HOLDER_PATTERN.test(card.holder.trim())) {
    errors.holder = 'Escribe el nombre como aparece en la tarjeta';
  }
  const expiry = expiryError(card.expiry, now);
  if (expiry) errors.expiry = expiry;
  if (!CVC_PATTERN.test(card.cvc)) errors.cvc = 'CVC inválido';
  return errors;
}

export function validateDelivery(delivery: DeliveryForm): FieldErrors<DeliveryForm> {
  const errors: FieldErrors<DeliveryForm> = {};
  if (!lengthBetween(delivery.fullName, 3, 80)) errors.fullName = 'Escribe tu nombre completo';
  if (!EMAIL_PATTERN.test(delivery.email.trim())) errors.email = 'Email inválido';
  if (!PHONE_PATTERN.test(delivery.phone.trim())) errors.phone = 'Teléfono celular de 10 dígitos';
  if (!lengthBetween(delivery.address, 5, 120)) errors.address = 'Escribe la dirección de entrega';
  if (!lengthBetween(delivery.city, 2, 60)) errors.city = 'Escribe la ciudad';
  if (!lengthBetween(delivery.department, 2, 60)) errors.department = 'Escribe el departamento';
  if (delivery.notes.length > MAX_NOTES_LENGTH) errors.notes = 'Máximo 200 caracteres';
  return errors;
}

export const hasErrors = <F>(errors: FieldErrors<F>): boolean => Object.keys(errors).length > 0;

/** Always one unit of the product plus the fixed fees. */
export function calculatePaymentSummary(product: Product): PaymentSummary {
  const productAmount: Money = { ...product.price };
  return {
    productAmount,
    baseFee: BASE_FEE,
    shippingFee: SHIPPING_FEE,
    total: {
      amount: productAmount.amount + BASE_FEE.amount + SHIPPING_FEE.amount,
      currency: productAmount.currency,
    },
  };
}

/** "•••• 4242": only the last 4 digits are visible. */
export function maskCardNumber(number: string): string {
  return `•••• ${digitsOf(number).slice(-4)}`;
}
