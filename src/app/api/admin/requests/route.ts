import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { getAdminSession } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();

  const [{ data, error }, { data: allDevices }] = await Promise.all([
    supabase
      .from('device_requests')
      .select('*, license_keys(id, license_key, buyer_name, buyer_phone, max_devices)')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('key_devices').select('id, key_id, device_label, is_active, last_ip, last_seen_at'),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const devMap = new Map<string, typeof allDevices>();
  for (const d of allDevices || []) {
    const arr = devMap.get(d.key_id) || [];
    arr.push(d);
    devMap.set(d.key_id, arr);
  }

  const enriched = (data || []).map((r) => {
    const currentDevices = devMap.get(r.key_id) || [];
    return {
      ...r,
      active_devices_count: currentDevices.filter((d) => d.is_active).length,
      total_devices_count: currentDevices.length,
      current_devices: currentDevices,
    };
  });

  return NextResponse.json({ ok: true, requests: enriched });
}

export async function POST(req: NextRequest) {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id, decision } = await req.json();
  if (!id || !['APPROVE_ADD', 'APPROVE_REPLACE', 'REJECT'].includes(decision)) {
    return NextResponse.json({ ok: false, error: 'Invalid request' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: reqRow, error: getErr } = await supabase
    .from('device_requests')
    .select('*, license_keys(max_devices)')
    .eq('id', id)
    .single();

  if (getErr || !reqRow) {
    return NextResponse.json({ ok: false, error: 'Request not found' }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (decision === 'APPROVE_REPLACE') {
    await supabase.from('key_devices').delete().eq('key_id', reqRow.key_id);
    await supabase.from('key_devices').insert({
      key_id: reqRow.key_id,
      device_hash: reqRow.new_device_hash,
      device_cookie_hash: reqRow.new_device_cookie_hash,
      device_label: reqRow.new_device_label,
      is_active: true,
      last_ip: reqRow.request_ip,
      first_seen_at: now,
      last_seen_at: now,
    });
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

  if (decision === 'APPROVE_ADD') {
    const currentMax = Number(reqRow.license_keys?.max_devices || 1);
    const { count: activeCount } = await supabase
      .from('key_devices')
      .select('id', { count: 'exact', head: true })
      .eq('key_id', reqRow.key_id)
      .eq('is_active', true);

    const newMax = Math.max(currentMax, (activeCount || 0) + 1);
    await supabase
      .from('license_keys')
      .update({ max_devices: newMax, last_ip: reqRow.request_ip })
      .eq('id', reqRow.key_id);

    await supabase.from('key_devices').insert({
      key_id: reqRow.key_id,
      device_hash: reqRow.new_device_hash,
      device_cookie_hash: reqRow.new_device_cookie_hash,
      device_label: reqRow.new_device_label,
      is_active: true,
      last_ip: reqRow.request_ip,
      first_seen_at: now,
      last_seen_at: now,
    });
  }

  await supabase
    .from('device_requests')
    .update({
      status: decision === 'REJECT' ? 'REJECTED' : 'APPROVED',
      resolved_at: now,
    })
    .eq('id', id);

  return NextResponse.json({ ok: true });
}
