import { CreateTransactionUseCase } from '@application/create-transaction.use-case';
import { GetTransactionUseCase } from '@application/get-transaction.use-case';
import { NotFoundError } from '@domain/errors';
import { Result } from '@domain/result';
import {
  buildCard,
  buildDelivery,
  buildProduct,
  buildTransaction,
  TRANSACTION_ID,
} from '../fixtures';

const input = {
  id: TRANSACTION_ID,
  product: buildProduct(),
  card: buildCard(),
  delivery: buildDelivery(),
};

const repositoryWith = (answer: () => Promise<Result<ReturnType<typeof buildTransaction>>>) => ({
  create: jest.fn(answer),
  findById: jest.fn(answer),
});

describe('transaction use cases', () => {
  it('return what the repository answers', async () => {
    const ok = Result.ok(buildTransaction());
    const repository = repositoryWith(async () => ok);
    expect(await new CreateTransactionUseCase(repository).execute(input)).toBe(ok);
    expect(await new GetTransactionUseCase(repository).execute(TRANSACTION_ID)).toBe(ok);
    expect(repository.create).toHaveBeenCalledWith(input);
    expect(repository.findById).toHaveBeenCalledWith(TRANSACTION_ID);
  });

  it('propagate failures', async () => {
    const failure = Result.fail(new NotFoundError());
    const repository = repositoryWith(async () => failure);
    expect(await new CreateTransactionUseCase(repository).execute(input)).toBe(failure);
    expect(await new GetTransactionUseCase(repository).execute(TRANSACTION_ID)).toBe(failure);
  });

  it('never throw', async () => {
    const repository = repositoryWith(async () => {
      throw new Error('boom');
    });
    const created = await new CreateTransactionUseCase(repository).execute(input);
    const found = await new GetTransactionUseCase(repository).execute(TRANSACTION_ID);
    expect(!created.ok && created.error.code).toBe('UNEXPECTED_ERROR');
    expect(!found.ok && found.error.code).toBe('UNEXPECTED_ERROR');
  });
});
