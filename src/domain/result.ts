import type { DomainError } from './errors';

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Fail<E> = { readonly ok: false; readonly error: E };
export type Result<T, E extends DomainError = DomainError> = Ok<T> | Fail<E>;

function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

function fail<E extends DomainError>(error: E): Fail<E> {
  return { ok: false, error };
}

function isOk<T, E extends DomainError>(result: Result<T, E>): result is Ok<T> {
  return result.ok;
}

function isFail<T, E extends DomainError>(result: Result<T, E>): result is Fail<E> {
  return !result.ok;
}

function map<T, U, E extends DomainError>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}

function flatMap<T, U, E extends DomainError, F extends DomainError>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, F>,
): Result<U, E | F> {
  return result.ok ? fn(result.value) : result;
}

async function flatMapAsync<T, U, E extends DomainError, F extends DomainError>(
  result: Result<T, E> | Promise<Result<T, E>>,
  fn: (value: T) => Promise<Result<U, F>> | Result<U, F>,
): Promise<Result<U, E | F>> {
  const resolved = await result;
  return resolved.ok ? fn(resolved.value) : resolved;
}

function mapError<T, E extends DomainError, F extends DomainError>(
  result: Result<T, E>,
  fn: (error: E) => F,
): Result<T, F> {
  return result.ok ? result : fail(fn(result.error));
}

function match<T, E extends DomainError, R>(
  result: Result<T, E>,
  handlers: { ok: (value: T) => R; fail: (error: E) => R },
): R {
  return result.ok ? handlers.ok(result.value) : handlers.fail(result.error);
}

/** Railway-oriented helpers. Use cases return Result instead of throwing. */
export const Result = { ok, fail, isOk, isFail, map, flatMap, flatMapAsync, mapError, match };
