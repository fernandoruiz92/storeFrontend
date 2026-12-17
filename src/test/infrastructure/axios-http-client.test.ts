import axios from 'axios';
import { RequestRejectedError } from '@domain/errors';
import { AxiosHttpClient, mapHttpError } from '@infrastructure/axios-http-client';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return {
    __esModule: true,
    default: {
      create: jest.fn(),
      isAxiosError: actual.default.isAxiosError,
      AxiosError: actual.default.AxiosError,
    },
  };
});

const mockedAxios = axios as jest.Mocked<typeof axios>;

function axiosError(status?: number, code?: string, data?: unknown) {
  const error = new axios.AxiosError('boom', code);
  if (status !== undefined) {
    error.response = { status, data } as never;
  }
  return error;
}

describe('AxiosHttpClient', () => {
  const get = jest.fn();
  const post = jest.fn();

  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    mockedAxios.create.mockReturnValue({ get, post } as never);
  });

  it('creates the axios instance with base URL and timeout from AppEnv', () => {
    new AxiosHttpClient({ apiBaseUrl: 'http://api.test/v1', httpTimeoutMs: 1234 });
    expect(mockedAxios.create).toHaveBeenCalledWith(
      expect.objectContaining({ baseURL: 'http://api.test/v1', timeout: 1234 }),
    );
  });

  it('returns Ok with the response body', async () => {
    get.mockResolvedValue({ data: [{ id: '1' }] });
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    await expect(client.get('/products')).resolves.toEqual({ ok: true, value: [{ id: '1' }] });
    expect(get).toHaveBeenCalledWith('/products', { params: {} });
  });

  it('passes query params to axios and omits undefined values', async () => {
    get.mockResolvedValue({ data: {} });
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    await client.get('/products', { page: 2, filter: 'camisa', limit: undefined });
    expect(get).toHaveBeenCalledWith('/products', { params: { page: 2, filter: 'camisa' } });
  });

  it.each([
    ['no response', axiosError(undefined, 'ERR_NETWORK'), 'NETWORK_ERROR'],
    ['timeout', axiosError(undefined, 'ECONNABORTED'), 'NETWORK_ERROR'],
    ['404', axiosError(404), 'NOT_FOUND'],
    ['500', axiosError(500), 'NETWORK_ERROR'],
    ['503', axiosError(503), 'NETWORK_ERROR'],
    ['408', axiosError(408), 'NETWORK_ERROR'],
    ['400 without a body', axiosError(400), 'REQUEST_REJECTED'],
    ['400 with another body', axiosError(400, undefined, { code: 7 }), 'REQUEST_REJECTED'],
    ['409 with a code', axiosError(409, undefined, { code: 'OUT' }), 'OUT'],
    ['304', axiosError(304), 'UNEXPECTED_ERROR'],
    ['non axios error', new Error('x'), 'UNEXPECTED_ERROR'],
  ])('maps %s to a failed Result', async (_label, error, code) => {
    get.mockRejectedValue(error);
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    const result = await client.get('/products', { page: 1 });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it('posts the body with the given timeout and returns the response body', async () => {
    post.mockResolvedValue({ data: { id: '1' } });
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    await expect(client.post('/transactions', { a: 1 }, { timeoutMs: 45_000 })).resolves.toEqual({
      ok: true,
      value: { id: '1' },
    });
    expect(post).toHaveBeenCalledWith('/transactions', { a: 1 }, { timeout: 45_000 });
  });

  it('posts with the default timeout when none is given', async () => {
    post.mockResolvedValue({ data: null });
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    await client.post('/x', {});
    expect(post).toHaveBeenCalledWith('/x', {}, {});
  });

  it('keeps the backend code when a POST is rejected', async () => {
    post.mockRejectedValue(axiosError(409, undefined, { code: 'INSUFFICIENT_STOCK' }));
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    const result = await client.post('/transactions', {});
    expect(!result.ok && result.error).toBeInstanceOf(RequestRejectedError);
    expect(!result.ok && result.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('mapHttpError handles unknown values', () => {
    expect(mapHttpError('weird').code).toBe('UNEXPECTED_ERROR');
  });
});
