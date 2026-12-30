// Unit tests run without a network. A mock that was forgotten fails here and never reaches Google.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (/^https?:/.test(url) && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/|$)/.test(url)) throw new Error(`Blocked by tests/no-network.ts: ${new URL(url).host}`);
  return real(input, init);
};
