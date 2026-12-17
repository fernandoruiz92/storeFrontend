import { calculatePaymentSummary, type CardBrand } from '@domain/payment';
import type {
  DeliveryStatus,
  NewTransaction,
  Transaction,
  TransactionStatus,
} from '@domain/transaction';

/** Fields the frontend uses from the response of POST and GET /api/v1/transactions. */
export type TransactionDto = {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  amounts: { totalAmount: number };
  currency: 'COP';
  cardBrand: CardBrand;
  cardLastFour: string;
  delivery: { status: DeliveryStatus };
};

const STATUSES: readonly unknown[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
] satisfies TransactionStatus[];

const DELIVERY_STATUSES: readonly unknown[] = [
  'PENDING',
  'ASSIGNED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] satisfies DeliveryStatus[];

const CARD_BRANDS: readonly unknown[] = ['VISA', 'MASTERCARD'] satisfies CardBrand[];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

export function isTransactionDto(value: unknown): value is TransactionDto {
  if (!isObject(value) || !isObject(value.amounts) || !isObject(value.delivery)) return false;
  const { totalAmount } = value.amounts;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.reference) &&
    STATUSES.includes(value.status) &&
    (value.statusMessage === null || typeof value.statusMessage === 'string') &&
    typeof totalAmount === 'number' &&
    Number.isInteger(totalAmount) &&
    totalAmount > 0 &&
    value.currency === 'COP' &&
    CARD_BRANDS.includes(value.cardBrand) &&
    typeof value.cardLastFour === 'string' &&
    /^\d{4}$/.test(value.cardLastFour) &&
    DELIVERY_STATUSES.includes(value.delivery.status)
  );
}

export function toTransaction(dto: TransactionDto): Transaction {
  return {
    id: dto.id,
    reference: dto.reference,
    status: dto.status,
    statusMessage: dto.statusMessage,
    total: { amount: dto.amounts.totalAmount, currency: dto.currency },
    cardBrand: dto.cardBrand,
    cardLastFour: dto.cardLastFour,
    deliveryStatus: dto.delivery.status,
  };
}

/**
 * Body of POST /api/v1/transactions. The customer is the card holder; the email and the phone
 * come from the delivery section. The backend rejects any field that is not declared.
 */
export function toCreateTransactionBody({ id, product, card, delivery }: NewTransaction) {
  const summary = calculatePaymentSummary(product);
  const holder = card.holder.trim();
  const phoneNumber = delivery.phone.trim();
  const [expMonth, expYear] = card.expiry.split('/');
  return {
    id,
    productId: product.id,
    quantity: 1,
    amounts: {
      productAmount: summary.productAmount.amount,
      baseFee: summary.baseFee.amount,
      deliveryFee: summary.shippingFee.amount,
      totalAmount: summary.total.amount,
    },
    customer: {
      fullName: holder,
      email: delivery.email.trim(),
      phoneNumber,
      legalIdType: card.legalIdType,
      legalId: card.legalId,
    },
    card: {
      number: card.number,
      cvc: card.cvc,
      expMonth,
      expYear,
      cardHolder: holder,
      installments: 1,
    },
    delivery: {
      recipientName: delivery.fullName.trim(),
      phoneNumber,
      addressLine1: delivery.address.trim(),
      city: delivery.city.trim(),
      region: delivery.department.trim(),
      country: 'CO',
    },
  };
}
