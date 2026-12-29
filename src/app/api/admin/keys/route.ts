import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { generateLicenseKey, getAdminSession } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();

  const { data: keys, error } = await supabase
    .from('license_keys')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { count: pendingCount } = await supabase
    .from('device_requests')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'PENDING');

  const list = keys || [];
  return NextResponse.json({
    ok: true,
    keys: list,
    stats: {
      total: list.length,
      active: list.filter((k) => k.is_active).length,
      locked: list.filter((k) => Boolean(k.device_hash)).length,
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

  if (action === 'RESET_DEVICE') {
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
