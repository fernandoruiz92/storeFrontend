import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { NewTransaction, Transaction, TransactionRepository } from '@domain/transaction';

export class CreateTransactionUseCase {
  private readonly repository: TransactionRepository;

  constructor(repository: TransactionRepository) {
    this.repository = repository;
  }

  /** Never throws: any unexpected exception from the adapter becomes a failed Result. */
  async execute(input: NewTransaction): Promise<Result<Transaction, DomainError>> {
    try {
      return await this.repository.create(input);
    } catch {
      return Result.fail(new UnexpectedError());
    }
  }
}
