import axios from 'axios';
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

function axiosError(status?: number, code?: string) {
  const error = new axios.AxiosError('boom', code);
  if (status !== undefined) {
    error.response = { status } as never;
  }
  return error;
}

describe('AxiosHttpClient', () => {
  const get = jest.fn();

  beforeEach(() => {
    get.mockReset();
    mockedAxios.create.mockReturnValue({ get } as never);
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
    ['400', axiosError(400), 'UNEXPECTED_ERROR'],
    ['non axios error', new Error('x'), 'UNEXPECTED_ERROR'],
  ])('maps %s to a failed Result', async (_label, error, code) => {
    get.mockRejectedValue(error);
    const client = new AxiosHttpClient({ apiBaseUrl: 'http://api.test', httpTimeoutMs: 1000 });
    const result = await client.get('/products', { page: 1 });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it('mapHttpError handles unknown values', () => {
    expect(mapHttpError('weird').code).toBe('UNEXPECTED_ERROR');
  });
});
