import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadWorkspaceEnv } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  displayName: string;
  iat: number;
  exp: number;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getAuthSecret(): string {
  loadWorkspaceEnv();
  return (
    process.env.AUTH_SECRET?.trim() || 'temple_of_dreams_dev_auth_secret_local'
  );
}

function encodeBase64Url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function signSegment(signingInput: string, secret: string): string {
  return createHmac('sha256', secret).update(signingInput).digest('base64url');
}

export function signAccessToken(user: {
  id: string;
  email: string;
  displayName: string;
}): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      iat: nowSeconds,
      exp: nowSeconds + TOKEN_TTL_SECONDS,
    } satisfies AccessTokenPayload),
  );

  const signingInput = `${header}.${payload}`;
  const signature = signSegment(signingInput, getAuthSecret());
  return `${signingInput}.${signature}`;
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) {
    return null;
  }

  const expectedSignature = signSegment(
    `${header}.${payload}`,
    getAuthSecret(),
  );
  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as Partial<AccessTokenPayload>;

    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      typeof decoded.displayName !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }

    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return decoded as AccessTokenPayload;
  } catch {
    return null;
  }
}
