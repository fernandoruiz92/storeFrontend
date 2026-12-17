import { type DomainError, UnexpectedError } from '@domain/errors';
import type { HttpClient } from '@domain/ports';
import { Result } from '@domain/result';
import {
  CREATE_TRANSACTION_TIMEOUT_MS,
  type NewTransaction,
  type Transaction,
  type TransactionRepository,
} from '@domain/transaction';
import { isTransactionDto, toCreateTransactionBody, toTransaction } from './transaction.mapper';

export const TRANSACTIONS_PATH = '/transactions';

function parseTransaction(body: unknown): Result<Transaction, DomainError> {
  if (!isTransactionDto(body)) {
    return Result.fail(new UnexpectedError('La respuesta de la transacción no es válida.'));
  }
  return Result.ok(toTransaction(body));
}

export class HttpTransactionRepository implements TransactionRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async create(input: NewTransaction): Promise<Result<Transaction, DomainError>> {
    const response = await this.http.post<unknown>(
      TRANSACTIONS_PATH,
      toCreateTransactionBody(input),
      { timeoutMs: CREATE_TRANSACTION_TIMEOUT_MS },
    );
    return Result.flatMap(response, parseTransaction);
  }

  async findById(id: string): Promise<Result<Transaction, DomainError>> {
    const response = await this.http.get<unknown>(`${TRANSACTIONS_PATH}/${encodeURIComponent(id)}`);
    return Result.flatMap(response, parseTransaction);
  }
}
