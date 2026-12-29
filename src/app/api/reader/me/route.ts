import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { DEVICE_COOKIE, getClientIp, getReaderSession, sha256 } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getReaderSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data: keyRow } = await supabase
    .from('license_keys')
    .select('id, license_key, buyer_name, buyer_phone, is_active')
    .eq('id', session.keyId)
    .maybeSingle();

  if (!keyRow || !keyRow.is_active) {
    return NextResponse.json({ ok: false, error: 'REVOKED' }, { status: 403 });
  }

  // Verify this specific device row is still present & active in key_devices
  const { data: devRow } = await supabase
    .from('key_devices')
    .select('id, is_active, device_cookie_hash, device_hash, device_label')
    .eq('id', session.deviceId)
    .eq('key_id', session.keyId)
    .maybeSingle();

  const currentCookie = req.cookies.get(DEVICE_COOKIE)?.value;
  const currentCookieHash = currentCookie ? sha256(currentCookie) : '';
  const deviceValid =
    devRow &&
    devRow.is_active &&
    ((devRow.device_cookie_hash && devRow.device_cookie_hash === currentCookieHash) ||
      (devRow.device_hash && devRow.device_hash === session.deviceHash));

  if (!deviceValid) {
    return NextResponse.json({ ok: false, error: 'DEVICE_REVOKED' }, { status: 403 });
  }

  const { data: book } = await supabase
    .from('book_settings')
    .select('title, subtitle, version, updated_at')
    .eq('id', 1)
    .maybeSingle();

  return NextResponse.json(
    {
      ok: true,
      viewer: {
        buyerName: keyRow.buyer_name,
        buyerPhone: keyRow.buyer_phone,
        licenseKey: keyRow.license_key,
        deviceLabel: devRow.device_label,
        ip: getClientIp(req),
      },
      book: book || {
        title: 'الدليل الشامل لتجارة المنتجات الرقمية في الجزائر',
        subtitle: 'الإصدار الاحترافي V2 PRO',
        version: 'v1',
        updated_at: new Date().toISOString(),
      },
    },
    { headers: { 'Cache-Control': 'no-store, private' } }
  );
}
