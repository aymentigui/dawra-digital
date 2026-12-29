import { NextResponse } from 'next/server';
import { READER_COOKIE } from '@/lib/security';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(READER_COOKIE);
  return res;
}
