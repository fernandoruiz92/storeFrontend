import { InvalidEnvError, parseEnv } from '@config/app-env';

const valid = {
  VITE_API_BASE_URL: 'http://localhost:3000/api/v1',
  VITE_USE_MOCK_API: 'true',
  VITE_HTTP_TIMEOUT_MS: '5000',
};

describe('parseEnv', () => {
  it('returns a typed config from valid values', () => {
    expect(parseEnv(valid)).toEqual({
      apiBaseUrl: 'http://localhost:3000/api/v1',
      useMockApi: true,
      httpTimeoutMs: 5000,
    });
  });

  it('parses useMockApi=false and strips trailing slashes from the base URL', () => {
    const result = parseEnv({
      ...valid,
      VITE_USE_MOCK_API: 'false',
      VITE_API_BASE_URL: 'https://api.example.com/v1/',
    });
    expect(result.useMockApi).toBe(false);
    expect(result.apiBaseUrl).toBe('https://api.example.com/v1');
  });

  it('defaults the timeout to 10000 ms when missing or blank', () => {
    expect(parseEnv({ ...valid, VITE_HTTP_TIMEOUT_MS: undefined }).httpTimeoutMs).toBe(10000);
    expect(parseEnv({ ...valid, VITE_HTTP_TIMEOUT_MS: '  ' }).httpTimeoutMs).toBe(10000);
  });

  it.each([
    [{ VITE_API_BASE_URL: undefined }, /VITE_API_BASE_URL is required/],
    [{ VITE_API_BASE_URL: 'not a url' }, /must be a valid URL/],
    [{ VITE_API_BASE_URL: 'ftp://host' }, /must use http or https/],
    [{ VITE_USE_MOCK_API: 'yes' }, /VITE_USE_MOCK_API must be "true" or "false"/],
    [{ VITE_USE_MOCK_API: undefined }, /got ""/],
    [{ VITE_HTTP_TIMEOUT_MS: '0' }, /positive integer/],
    [{ VITE_HTTP_TIMEOUT_MS: '1.5' }, /positive integer/],
    [{ VITE_HTTP_TIMEOUT_MS: 'abc' }, /positive integer/],
  ])('rejects invalid input %p', (override, message) => {
    expect(() => parseEnv({ ...valid, ...override })).toThrow(InvalidEnvError);
    expect(() => parseEnv({ ...valid, ...override })).toThrow(message);
  });

  it('accepts boolean values as provided by some tooling', () => {
    expect(parseEnv({ ...valid, VITE_USE_MOCK_API: false }).useMockApi).toBe(false);
  });
});
