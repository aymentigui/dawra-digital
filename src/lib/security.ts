import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

export const READER_COOKIE = 'cs_reader_session';
export const DEVICE_COOKIE = 'cs_device_token';
export const ADMIN_COOKIE = 'cs_admin_session';

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET env var must be set (min 16 chars) in production');
    }
    return 'dev-only-local-fallback-secret-12345';
  }
  return secret;
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value + ':' + getSecret()).digest('hex');
}

export function generateLicenseKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = (n: number) =>
    Array.from(crypto.randomBytes(n))
      .map((b) => chars[b % chars.length])
      .join('');
  return `CONAN-${block(4)}-${block(4)}`;
}

export function generateDeviceToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function signPayload(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySignedPayload<T>(token: string | undefined | null): T | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T & { exp?: number };
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface ReaderSession {
  keyId: string;
  deviceId: string;
  licenseKey: string;
  deviceCookieHash: string;
  deviceHash: string;
  exp: number;
}

export interface AdminSession {
  role: 'admin';
  exp: number;
}

export function getReaderSession(): ReaderSession | null {
  const token = cookies().get(READER_COOKIE)?.value;
  return verifySignedPayload<ReaderSession>(token);
}

export function getAdminSession(): AdminSession | null {
  const token = cookies().get(ADMIN_COOKIE)?.value;
  const sess = verifySignedPayload<AdminSession>(token);
  if (!sess || sess.role !== 'admin') return null;
  return sess;
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function parseDeviceLabel(ua: string | null): string {
  if (!ua) return 'Unknown Device';
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
    ? 'iPad'
    : /Android/.test(ua)
    ? 'Android'
    : /Windows/.test(ua)
    ? 'Windows PC'
    : /Mac OS X/.test(ua)
    ? 'Mac'
    : /Linux/.test(ua)
    ? 'Linux'
    : 'Device';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
    ? 'Chrome'
    : /Safari\//.test(ua) && !/Chrome\//.test(ua)
    ? 'Safari'
    : /Firefox\//.test(ua)
    ? 'Firefox'
    : 'Browser';
  return `${os} • ${browser}`;
}

export function isSecureCookie() {
  return process.env.NODE_ENV === 'production';
}
