import { describe, expect, test } from 'vitest';
import { accessVerifier, TOKEN_HEADER } from '../../src/access.js';
import { token, verify } from './helpers.js';

const requestWith = async (jwt) => new Request('https://gym.example/api/me', { headers: jwt ? { [TOKEN_HEADER]: jwt } : {} });

describe('the Access token check', () => {
  test('a valid token gives the user id and email', async () => {
    expect(await verify(await requestWith(await token('user-a')))).toEqual({ userId: 'user-a', email: 'user-a@example.com' });
  });

  test.each([
    ['no token', () => null],
    ['another audience', () => token('user-a', { audience: 'otra-app' })],
    ['another issuer', () => token('user-a', { issuer: 'https://otro.cloudflareaccess.com' })],
    ['an expired token', () => token('user-a', { expires: Math.floor(Date.now() / 1000) - 60 })],
    ['a key that is not the team key', () => token('user-a', { stranger: true })],
    ['no user id', () => token(null)],
    ['text that is not a token', () => 'not-a-token'],
  ])('%s gives no user', async (_, make) => {
    expect(await verify(await requestWith(await make()))).toBeNull();
  });

  test('a Worker without Access settings has no verifier', () => {
    expect(accessVerifier({ ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '' })).toBeNull();
    expect(accessVerifier({ ACCESS_TEAM_DOMAIN: 'https://equipo.cloudflareaccess.com', ACCESS_AUD: '' })).toBeNull();
  });
});
