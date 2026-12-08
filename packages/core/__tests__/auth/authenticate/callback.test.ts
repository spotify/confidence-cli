import { parseAuthCallback } from '@auth/authenticate/callback.js';

describe('parseAuthCallback', () => {
  it.each([
    'http://localhost:8084/callback?code=abc&state=x',
    'localhost:8084/callback?code=abc',
    '  http://127.0.0.1:8084/callback?code=abc  ',
  ])('reads the code from the callback address %s', (input) => {
    const sut = parseAuthCallback(input);
    expect(sut?.get('code')).toBe('abc');
  });

  it('accepts a bare code', () => {
    const sut = parseAuthCallback('Xy7_aB3-kLm9Qr2sT');
    expect(sut?.get('code')).toBe('Xy7_aB3-kLm9Qr2sT');
  });

  it('passes an error callback through', () => {
    const sut = parseAuthCallback('http://localhost:8084/callback?error=access_denied');
    expect(sut?.get('error')).toBe('access_denied');
  });

  it.each([
    ['the Confidence app URL', 'https://app.confidence.spotify.com/'],
    ['the authorize URL', 'https://auth.confidence.dev/authorize?response_type=code&client_id=x'],
    ['a callback on another port', 'http://localhost:3000/callback?code=abc'],
    ['a callback without a code', 'http://localhost:8084/callback'],
    ['an empty line', '   '],
    ['a stray word', 'help'],
  ])('rejects %s', (_, input) => {
    expect(parseAuthCallback(input)).toBeNull();
  });
});
