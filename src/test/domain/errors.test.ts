import {
  DomainError,
  NetworkError,
  NotFoundError,
  RequestRejectedError,
  UnexpectedError,
} from '@domain/errors';

describe('domain errors', () => {
  it.each([
    [new NetworkError(), 'NETWORK_ERROR'],
    [new NotFoundError(), 'NOT_FOUND'],
    [new RequestRejectedError(), 'REQUEST_REJECTED'],
    [new RequestRejectedError('CARD_EXPIRED'), 'CARD_EXPIRED'],
    [new UnexpectedError(), 'UNEXPECTED_ERROR'],
  ])('%p has code %s and a default message', (error, code) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe(code);
    expect(error.message.length).toBeGreaterThan(0);
  });

  it('accepts a custom message and serializes to a plain object', () => {
    const error = new NotFoundError('missing');
    expect(error.toJSON()).toEqual({ code: 'NOT_FOUND', message: 'missing' });
    expect(JSON.parse(JSON.stringify(error))).toEqual({ code: 'NOT_FOUND', message: 'missing' });
  });

  it('is not an Error instance: errors are values, not exceptions', () => {
    expect(new UnexpectedError()).not.toBeInstanceOf(Error);
  });
});
