import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, isSecureCookie, signPayload } from '@/lib/security';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const { password } = await req.json();
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'ADMIN_PASSWORD غير مضبوط في Vercel.' }, { status: 500 });
  }

  const a = Buffer.from(String(password || ''));
  const b = Buffer.from(expected);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'كلمة المرور غير صحيحة.' }, { status: 401 });
  }

  const token = signPayload({
    role: 'admin',
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
