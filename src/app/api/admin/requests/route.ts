import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { getAdminSession } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('device_requests')
    .select('*, license_keys(license_key, buyer_name, buyer_phone, device_label)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, requests: data || [] });
}

export async function POST(req: NextRequest) {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id, decision } = await req.json();
  if (!id || !['APPROVE', 'REJECT'].includes(decision)) {
    return NextResponse.json({ ok: false, error: 'Invalid request' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: reqRow, error: getErr } = await supabase
    .from('device_requests')
    .select('*')
    .eq('id', id)
    .single();

  if (getErr || !reqRow) {
    return NextResponse.json({ ok: false, error: 'Request not found' }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (decision === 'APPROVE') {
    await supabase
      .from('license_keys')
      .update({
        device_hash: reqRow.new_device_hash,
        device_cookie_hash: reqRow.new_device_cookie_hash,
        device_label: reqRow.new_device_label,
        device_locked_at: now,
        last_ip: reqRow.request_ip,
      })
      .eq('id', reqRow.key_id);
  }

  await supabase
    .from('device_requests')
    .update({
      status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      resolved_at: now,
    })
    .eq('id', id);

  return NextResponse.json({ ok: true });
}
