import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { generateLicenseKey, getAdminSession } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();

  const [{ data: keys, error }, { data: allDevices }, { count: pendingCount }] = await Promise.all([
    supabase.from('license_keys').select('*').order('created_at', { ascending: false }),
    supabase.from('key_devices').select('*').order('last_seen_at', { ascending: false }),
    supabase.from('device_requests').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const devMap = new Map<string, typeof allDevices>();
  for (const d of allDevices || []) {
    const arr = devMap.get(d.key_id) || [];
    arr.push(d);
    devMap.set(d.key_id, arr);
  }

  const list = (keys || []).map((k) => ({
    ...k,
    max_devices: Number(k.max_devices || 1),
    devices: devMap.get(k.id) || [],
  }));

  const totalActiveDevices = (allDevices || []).filter((d) => d.is_active).length;

  return NextResponse.json({
    ok: true,
    keys: list,
    stats: {
      total: list.length,
      active: list.filter((k) => k.is_active).length,
      locked: totalActiveDevices,
      pendingRequests: pendingCount || 0,
    },
  });
}

export async function POST(req: NextRequest) {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json();
  const buyerName = String(body?.buyerName || '').trim();
  const buyerPhone = String(body?.buyerPhone || '').trim();
  const notes = String(body?.notes || '').trim();
  const customKey = String(body?.customKey || '').trim().toUpperCase();
  const maxDevices = Math.max(1, Math.min(20, Number(body?.maxDevices || 1)));

  if (!buyerName) {
    return NextResponse.json({ ok: false, error: 'اسم الزبون مطلوب.' }, { status: 400 });
  }

  const licenseKey = customKey || generateLicenseKey();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('license_keys')
    .insert({
      license_key: licenseKey,
      buyer_name: buyerName,
      buyer_phone: buyerPhone,
      notes,
      max_devices: maxDevices,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, key: data });
}

export async function PATCH(req: NextRequest) {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json();
  const id = String(body?.id || '');
  const action = String(body?.action || '');

  if (!id) return NextResponse.json({ ok: false, error: 'Missing id' }, { status: 400 });

  const supabase = getSupabaseAdmin();

  if (action === 'SET_MAX_DEVICES') {
    const maxDevices = Math.max(1, Math.min(20, Number(body?.maxDevices || 1)));
    const { error } = await supabase
      .from('license_keys')
      .update({ max_devices: maxDevices })
      .eq('id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'RESET_DEVICE') {
    await supabase.from('key_devices').delete().eq('key_id', id);
    const { error } = await supabase
      .from('license_keys')
      .update({
        device_hash: null,
        device_cookie_hash: null,
        device_label: null,
        device_locked_at: null,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'TOGGLE_DEVICE') {
    const deviceId = String(body?.deviceId || '');
    const isActive = Boolean(body?.isActive);
    if (!deviceId) return NextResponse.json({ ok: false, error: 'Missing deviceId' }, { status: 400 });
    const { error } = await supabase
      .from('key_devices')
      .update({ is_active: isActive })
      .eq('id', deviceId)
      .eq('key_id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'REMOVE_DEVICE') {
    const deviceId = String(body?.deviceId || '');
    if (!deviceId) return NextResponse.json({ ok: false, error: 'Missing deviceId' }, { status: 400 });
    const { error } = await supabase
      .from('key_devices')
      .delete()
      .eq('id', deviceId)
      .eq('key_id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'TOGGLE_ACTIVE') {
    const isActive = Boolean(body?.isActive);
    const { error } = await supabase.from('license_keys').update({ is_active: isActive }).eq('id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'DELETE') {
    const { error } = await supabase.from('license_keys').delete().eq('id', id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: 'Invalid action' }, { status: 400 });
}
