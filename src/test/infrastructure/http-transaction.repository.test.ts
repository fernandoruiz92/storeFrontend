import { NetworkError } from '@domain/errors';
import type { HttpClient } from '@domain/ports';
import { Result } from '@domain/result';
import { HttpTransactionRepository } from '@infrastructure/http-transaction.repository';
import {
  buildCard,
  buildDelivery,
  buildProduct,
  buildTransaction,
  TRANSACTION_ID,
} from '../fixtures';

const dto = {
  id: TRANSACTION_ID,
  reference: 'TX-20261217-AB12CD34',
  status: 'PENDING',
  statusMessage: null,
  productId: 'p-1',
  quantity: 1,
  amounts: { productAmount: 89_900, baseFee: 3000, deliveryFee: 8000, totalAmount: 100_900 },
  currency: 'COP',
  cardBrand: 'VISA',
  cardLastFour: '4242',
  installments: 1,
  createdAt: '2026-12-17T15:00:00.000Z',
  finalizedAt: null,
  delivery: { id: 'd-1', status: 'PENDING' },
};

const input = {
  id: TRANSACTION_ID,
  product: buildProduct({ price: { amount: 89_900, currency: 'COP' } }),
  card: buildCard({ holder: ' ANA PEREZ ', expiry: '12/30' }),
  delivery: buildDelivery({ fullName: ' Luis Gómez ', email: ' ana@example.com ' }),
};

type Answer = Awaited<ReturnType<HttpClient['get']>>;

function setup(answer: Answer) {
  const http = {
    get: jest.fn().mockResolvedValue(answer),
    post: jest.fn().mockResolvedValue(answer),
  };
  return { http, repository: new HttpTransactionRepository(http) };
}

describe('HttpTransactionRepository', () => {
  it('posts exactly the body of the contract with a 45 s timeout', async () => {
    const { http, repository } = setup(Result.ok(dto));
    const result = await repository.create(input);

    expect(http.post).toHaveBeenCalledTimes(1);
    const [path, body, options] = http.post.mock.calls[0]!;
    expect(path).toBe('/transactions');
    expect(options).toEqual({ timeoutMs: 45_000 });
    expect(body).toStrictEqual({
      id: TRANSACTION_ID,
      productId: 'p-1',
      quantity: 1,
      amounts: { productAmount: 89_900, baseFee: 3000, deliveryFee: 8000, totalAmount: 100_900 },
      customer: {
        fullName: 'ANA PEREZ',
        email: 'ana@example.com',
        phoneNumber: '3001234567',
        legalIdType: 'CC',
        legalId: '1020304050',
      },
      card: {
        number: '4242424242424242',
        cvc: '123',
        expMonth: '12',
        expYear: '30',
        cardHolder: 'ANA PEREZ',
        installments: 1,
      },
      delivery: {
        recipientName: 'Luis Gómez',
        phoneNumber: '3001234567',
        addressLine1: 'Calle 10 # 20-30',
        city: 'Medellín',
        region: 'Antioquia',
        country: 'CO',
      },
    });
    expect(result).toEqual(Result.ok(buildTransaction()));
  });

  it('gets a transaction by id', async () => {
    const { http, repository } = setup(
      Result.ok({ ...dto, status: 'APPROVED', delivery: { id: 'd-1', status: 'ASSIGNED' } }),
    );
    const result = await repository.findById(TRANSACTION_ID);
    expect(http.get).toHaveBeenCalledWith(`/transactions/${TRANSACTION_ID}`);
    expect(result).toEqual(
      Result.ok(buildTransaction({ status: 'APPROVED', deliveryStatus: 'ASSIGNED' })),
    );
  });

  it('propagates HTTP failures', async () => {
    const failure = Result.fail(new NetworkError());
    const { repository } = setup(failure);
    expect(await repository.create(input)).toEqual(failure);
    expect(await repository.findById(TRANSACTION_ID)).toEqual(failure);
  });

  it.each([
    ['null', null],
    ['empty id', { ...dto, id: '' }],
    ['missing reference', { ...dto, reference: undefined }],
    ['unknown status', { ...dto, status: 'PAID' }],
    ['numeric statusMessage', { ...dto, statusMessage: 1 }],
    ['missing amounts', { ...dto, amounts: undefined }],
    ['decimal total', { ...dto, amounts: { totalAmount: 1.5 } }],
    ['zero total', { ...dto, amounts: { totalAmount: 0 } }],
    ['text total', { ...dto, amounts: { totalAmount: '100' } }],
    ['other currency', { ...dto, currency: 'USD' }],
    ['unknown brand', { ...dto, cardBrand: 'AMEX' }],
    ['full card number', { ...dto, cardLastFour: '4242424242424242' }],
    ['numeric last four', { ...dto, cardLastFour: 4242 }],
    ['missing delivery', { ...dto, delivery: null }],
    ['unknown delivery status', { ...dto, delivery: { status: 'LOST' } }],
  ])('fails with UnexpectedError on a response with %s', async (_label, body) => {
    const { repository } = setup(Result.ok(body));
    const created = await repository.create(input);
    const found = await repository.findById(TRANSACTION_ID);
    expect(!created.ok && created.error.code).toBe('UNEXPECTED_ERROR');
    expect(!found.ok && found.error.code).toBe('UNEXPECTED_ERROR');
  });
});
