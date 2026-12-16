/**
 * jsdom does not provide the Fetch API globals that React Router uses to build
 * navigation requests. Expose Node's implementations (and its AbortController,
 * so the signals they receive are compatible).
 */
const { TestEnvironment } = require('jest-environment-jsdom');

class JsdomWithFetchEnvironment extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    Object.assign(this.global, {
      fetch,
      Request,
      Response,
      Headers,
      AbortController,
      AbortSignal,
      TextEncoder,
      TextDecoder,
      ReadableStream,
    });
  }
}

module.exports = JsdomWithFetchEnvironment;
