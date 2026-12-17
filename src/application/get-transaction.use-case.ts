import { type DomainError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Transaction, TransactionRepository } from '@domain/transaction';

export class GetTransactionUseCase {
  private readonly repository: TransactionRepository;

  constructor(repository: TransactionRepository) {
    this.repository = repository;
  }

  /** Never throws: any unexpected exception from the adapter becomes a failed Result. */
  async execute(id: string): Promise<Result<Transaction, DomainError>> {
    try {
      return await this.repository.findById(id);
    } catch {
      return Result.fail(new UnexpectedError());
    }
  }
}
