import {
  BASE_FEE,
  calculatePaymentSummary,
  detectCardBrand,
  hasErrors,
  isLuhnValid,
  isValidLegalId,
  maskCardNumber,
  EMPTY_CARD_FORM,
  sanitizeLegalId,
  SHIPPING_FEE,
  validateCard,
  validateDelivery,
} from '@domain/payment';
import { buildCard, buildDelivery, buildProduct } from '../fixtures';

// 15 June 2026.
const NOW = new Date(2026, 5, 15);

describe('detectCardBrand', () => {
  it.each([
    ['4242424242424242', 'VISA'],
    ['4', 'VISA'],
    ['5555555555554444', 'MASTERCARD'],
    ['2223003122003222', 'MASTERCARD'],
    ['4242 4242 4242 4242', 'VISA'],
    ['378282246310005', null],
    ['', null],
    ['5', null],
    ['222', null],
  ])('%p is %p', (number, brand) => {
    expect(detectCardBrand(number)).toBe(brand);
  });

  it.each([
    ['2220', null],
    ['2221', 'MASTERCARD'],
    ['2720', 'MASTERCARD'],
    ['2721', null],
    ['50', null],
    ['51', 'MASTERCARD'],
    ['55', 'MASTERCARD'],
    ['56', null],
  ])('MasterCard boundary prefix %p is %p', (prefix, brand) => {
    expect(detectCardBrand(prefix.padEnd(16, '0'))).toBe(brand);
  });
});

describe('isLuhnValid', () => {
  it.each([
    ['4242424242424242', true],
    ['5555555555554444', true],
    ['2223003122003222', true],
    ['378282246310005', true],
    ['4242424242424241', false],
    ['', false],
  ])('%p is %p', (number, valid) => {
    expect(isLuhnValid(number)).toBe(valid);
  });
});

describe('validateCard', () => {
  it('accepts a valid card', () => {
    expect(validateCard(buildCard(), NOW)).toEqual({});
  });

  it.each([
    ['VISA', '4242424242424242', undefined],
    ['MasterCard', '5555555555554444', undefined],
    ['MasterCard series 2', '2223003122003222', undefined],
    ['invalid Luhn', '4242424242424241', 'Número de tarjeta inválido'],
    ['American Express', '378282246310005', 'Solo aceptamos VISA o MasterCard'],
    ['empty number', '', 'Número de tarjeta inválido'],
    ['short VISA', '424242424242', 'Número de tarjeta inválido'],
  ])('number: %s', (_label, number, error) => {
    expect(validateCard(buildCard({ number }), NOW).number).toBe(error);
  });

  it.each([
    ['Ana María Núñez', undefined],
    ['Ana P', undefined],
    ['A'.repeat(60), undefined],
    ['Anaí', 'Escribe el nombre como aparece en la tarjeta'],
    ['  Ana  ', 'Escribe el nombre como aparece en la tarjeta'],
    ['', 'Escribe el nombre como aparece en la tarjeta'],
    ['Ana 123', 'Escribe el nombre como aparece en la tarjeta'],
    ['A'.repeat(61), 'Escribe el nombre como aparece en la tarjeta'],
  ])('holder %p', (holder, error) => {
    expect(validateCard(buildCard({ holder }), NOW).holder).toBe(error);
  });

  it.each([
    ['the current month is valid', '06/26', undefined],
    ['the previous month is expired', '05/26', 'La tarjeta está vencida'],
    ['last year is expired', '12/25', 'La tarjeta está vencida'],
    ['next year is valid', '01/27', undefined],
    ['month 13', '13/27', 'Fecha inválida'],
    ['month 00', '00/27', 'Fecha inválida'],
    ['one digit month', '1/27', 'Fecha inválida'],
    ['missing slash', '0627', 'Fecha inválida'],
    ['empty', '', 'Fecha inválida'],
  ])('expiry: %s', (_label, expiry, error) => {
    expect(validateCard(buildCard({ expiry }), NOW).expiry).toBe(error);
  });

  it.each([
    ['123', undefined],
    ['12', 'CVC inválido'],
    ['1234', 'CVC inválido'],
    ['12a', 'CVC inválido'],
  ])('cvc %p', (cvc, error) => {
    expect(validateCard(buildCard({ cvc }), NOW).cvc).toBe(error);
  });

  it('reports a number that does not match its type', () => {
    const errors = validateCard(buildCard({ legalIdType: 'NIT', legalId: '12345678' }), NOW);
    expect(errors).toEqual({ legalId: 'Número de identificación inválido' });
  });

  it('only asks for the type when the number is written without one', () => {
    const errors = validateCard(buildCard({ legalIdType: '', legalId: '1020304050' }), NOW);
    expect(errors).toEqual({ legalIdType: 'Elige el tipo de identificación' });
  });

  it('reports every field of an empty card', () => {
    expect(validateCard(EMPTY_CARD_FORM, NOW)).toEqual({
      number: 'Número de tarjeta inválido',
      holder: 'Escribe el nombre como aparece en la tarjeta',
      legalIdType: 'Elige el tipo de identificación',
      legalId: 'Número de identificación inválido',
      expiry: 'Fecha inválida',
      cvc: 'CVC inválido',
    });
  });
});

describe('isValidLegalId', () => {
  it.each([
    ['CC', '12345', false],
    ['CC', '123456', true],
    ['CC', '1234567890', true],
    ['CC', '12345678901', false],
    ['CE', '12345', false],
    ['CE', '123456', true],
    ['CE', '1234567890', true],
    ['CE', '12345678901', false],
    ['NIT', '12345678', false],
    ['NIT', '123456789', true],
    ['NIT', '1234567890', true],
    ['NIT', '900123456-7', false],
    ['PP', 'AB12', false],
    ['PP', 'AB123', true],
    ['PP', 'A'.repeat(20), true],
    ['PP', 'A'.repeat(21), false],
  ] as const)('%s %p is %p', (type, value, valid) => {
    expect(isValidLegalId(type, value)).toBe(valid);
  });
});

describe('sanitizeLegalId', () => {
  it.each([
    ['CC', '1.020-304 050999', '1020304050'],
    ['NIT', '900123456-7', '9001234567'],
    ['PP', 'ab-12 3ñ', 'ab123'],
    ['PP', 'A'.repeat(25), 'A'.repeat(20)],
    ['', 'AB 12', 'AB12'],
  ] as const)('%p %p becomes %p', (type, value, expected) => {
    expect(sanitizeLegalId(type, value)).toBe(expected);
  });
});

describe('validateDelivery', () => {
  it('accepts a valid delivery', () => {
    expect(validateDelivery(buildDelivery())).toEqual({});
  });

  it.each([
    ['fullName', 'Ana', undefined],
    ['fullName', '  Al  ', 'Escribe tu nombre completo'],
    ['fullName', 'A'.repeat(81), 'Escribe tu nombre completo'],
    ['email', 'ana@correo.co', undefined],
    ['email', 'ana@correo', 'Email inválido'],
    ['email', 'ana correo.co', 'Email inválido'],
    ['email', '', 'Email inválido'],
    ['email', `${'a'.repeat(145)}@b.co`, undefined],
    ['email', `${'a'.repeat(146)}@b.co`, 'Email inválido'],
    ['phone', '3001234567', undefined],
    ['phone', '1234567890', 'Teléfono celular de 10 dígitos'],
    ['phone', '300123456', 'Teléfono celular de 10 dígitos'],
    ['phone', '30012345678', 'Teléfono celular de 10 dígitos'],
    ['address', 'Cl 1 ', 'Escribe la dirección de entrega'],
    ['address', 'Cra 1', undefined],
    ['address', 'A'.repeat(121), 'Escribe la dirección de entrega'],
    ['city', 'Ca', undefined],
    ['city', ' C ', 'Escribe la ciudad'],
    ['city', 'C'.repeat(61), 'Escribe la ciudad'],
    ['department', 'Valle', undefined],
    ['department', '', 'Escribe el departamento'],
    ['department', 'D'.repeat(61), 'Escribe el departamento'],
  ] as const)('%s %p', (field, value, error) => {
    expect(validateDelivery(buildDelivery({ [field]: value }))[field]).toBe(error);
  });
});

describe('hasErrors', () => {
  it('is false for an empty object and true otherwise', () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ cvc: 'CVC inválido' })).toBe(true);
  });
});

describe('calculatePaymentSummary', () => {
  it('adds one unit of the product and the fixed fees', () => {
    const product = buildProduct({ price: { amount: 89_900, currency: 'COP' } });
    expect(calculatePaymentSummary(product)).toEqual({
      productAmount: { amount: 89_900, currency: 'COP' },
      baseFee: { amount: 3000, currency: 'COP' },
      shippingFee: { amount: 8000, currency: 'COP' },
      total: { amount: 100_900, currency: 'COP' },
    });
    expect(BASE_FEE.amount).toBe(3000);
    expect(SHIPPING_FEE.amount).toBe(8000);
  });
});

describe('maskCardNumber', () => {
  it('shows only the last 4 digits', () => {
    expect(maskCardNumber('4242424242424242')).toBe('•••• 4242');
    expect(maskCardNumber('5555 5555 5555 4444')).toBe('•••• 4444');
  });
});
