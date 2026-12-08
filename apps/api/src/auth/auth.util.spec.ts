import { hashPassword, verifyPassword } from './password.util.js';
import { signAccessToken, verifyAccessToken } from './token.util.js';

describe('Auth utilities', () => {
  it('hashes and verifies passwords with unique random salts', () => {
    const hashA = hashPassword('super-secret-123');
    const hashB = hashPassword('super-secret-123');

    expect(hashA).not.toBe(hashB);
    expect(verifyPassword('super-secret-123', hashA)).toBe(true);
    expect(verifyPassword('wrong-password', hashA)).toBe(false);
  });

  it('signs and verifies HMAC-SHA256 access tokens and rejects tampered tokens', () => {
    const token = signAccessToken({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'aldric@temple.dev',
      displayName: 'Aldric',
    });

    const verified = verifyAccessToken(token);
    expect(verified?.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(verified?.email).toBe('aldric@temple.dev');

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifyAccessToken(tampered)).toBeNull();
  });
});
