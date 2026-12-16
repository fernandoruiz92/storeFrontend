import { NetworkError, NotFoundError, UnexpectedError } from '@domain/errors';
import { Result } from '@domain/result';

describe('Result', () => {
  const okResult = Result.ok(2) as Result<number>;
  const failResult = Result.fail(new NetworkError()) as Result<number>;

  it('ok and fail build tagged values', () => {
    expect(okResult).toEqual({ ok: true, value: 2 });
    expect(failResult.ok).toBe(false);
    expect(Result.isOk(okResult)).toBe(true);
    expect(Result.isFail(okResult)).toBe(false);
    expect(Result.isOk(failResult)).toBe(false);
    expect(Result.isFail(failResult)).toBe(true);
  });

  it('map transforms ok values and passes failures through', () => {
    expect(Result.map(okResult, (n) => n * 10)).toEqual(Result.ok(20));
    expect(Result.map(failResult, (n) => n * 10)).toBe(failResult);
  });

  it('flatMap chains synchronous results', () => {
    const half = (n: number): Result<number> =>
      n % 2 === 0 ? Result.ok(n / 2) : Result.fail(new UnexpectedError('odd'));
    expect(Result.flatMap(okResult, half)).toEqual(Result.ok(1));
    expect(Result.flatMap(Result.ok(3), half)).toEqual(Result.fail(new UnexpectedError('odd')));
    expect(Result.flatMap(failResult, half)).toBe(failResult);
  });

  it('flatMapAsync chains promises of results', async () => {
    const fetchDouble = async (n: number): Promise<Result<number>> => Result.ok(n * 2);
    await expect(Result.flatMapAsync(Promise.resolve(okResult), fetchDouble)).resolves.toEqual(
      Result.ok(4),
    );
    await expect(Result.flatMapAsync(okResult, (n) => Result.ok(n + 1))).resolves.toEqual(
      Result.ok(3),
    );
    await expect(Result.flatMapAsync(failResult, fetchDouble)).resolves.toBe(failResult);
  });

  it('mapError transforms only failures', () => {
    const toNotFound = () => new NotFoundError('nope');
    expect(Result.mapError(okResult, toNotFound)).toBe(okResult);
    const mapped = Result.mapError(failResult, toNotFound);
    expect(Result.isFail(mapped) && mapped.error.code).toBe('NOT_FOUND');
  });

  it('match dispatches to the right handler', () => {
    const handlers = {
      ok: (n: number) => `ok:${n}`,
      fail: (e: { code: string }) => `fail:${e.code}`,
    };
    expect(Result.match(okResult, handlers)).toBe('ok:2');
    expect(Result.match(failResult, handlers)).toBe('fail:NETWORK_ERROR');
  });
});
