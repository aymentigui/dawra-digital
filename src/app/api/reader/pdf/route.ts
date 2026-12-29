import { NextRequest, NextResponse } from 'next/server';
import { BOOK_BUCKET, getSupabaseAdmin } from '@/lib/supabase';
import { DEVICE_COOKIE, getClientIp, getReaderSession, sha256 } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getReaderSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data: keyRow } = await supabase
    .from('license_keys')
    .select('id, is_active')
    .eq('id', session.keyId)
    .maybeSingle();

  if (!keyRow || !keyRow.is_active) {
    return NextResponse.json({ error: 'Key revoked' }, { status: 403 });
  }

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
    return NextResponse.json({ error: 'Device revoked' }, { status: 403 });
  }

  const { data: book } = await supabase
    .from('book_settings')
    .select('storage_path')
    .eq('id', 1)
    .maybeSingle();

  const storagePath = book?.storage_path || 'guide-latest.pdf';
  const { data: fileBlob, error: dlErr } = await supabase.storage
    .from(BOOK_BUCKET)
    .download(storagePath);

  if (dlErr || !fileBlob) {
    return NextResponse.json(
      { error: 'لم يتم رفع ملف الكتاب بعد. ارفعه من لوحة /admin.' },
      { status: 404 }
    );
  }

  const arrayBuffer = await fileBlob.arrayBuffer();

  await supabase.from('access_logs').insert({
    key_id: keyRow.id,
    event: 'READ_BOOK',
    ip: getClientIp(req),
    device_label: devRow.device_label || '',
  });

  return new NextResponse(arrayBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}
