import { NextRequest, NextResponse } from 'next/server';
import { BOOK_BUCKET, getSupabaseAdmin } from '@/lib/supabase';
import { getAdminSession } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('book_settings').select('*').eq('id', 1).maybeSingle();
  return NextResponse.json({ ok: true, book: data });
}

export async function POST(req: NextRequest) {
  if (!getAdminSession()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const supabase = getSupabaseAdmin();
  const form = await req.formData();

  const title = String(form.get('title') || '').trim();
  const subtitle = String(form.get('subtitle') || '').trim();
  const version = String(form.get('version') || 'v1').trim();
  const file = form.get('file') as File | null;

  let storagePath: string | undefined;

  if (file && file.size > 0) {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json({ ok: false, error: 'الملف يجب أن يكون بصيغة PDF.' }, { status: 400 });
    }
    const safeVer = version.replace(/[^a-zA-Z0-9._-]/g, '') || 'latest';
    storagePath = `guide-${safeVer}-${Date.now()}.pdf`;
    const buf = Buffer.from(await file.arrayBuffer());
    const { error: upErr } = await supabase.storage
      .from(BOOK_BUCKET)
      .upload(storagePath, buf, {
        contentType: 'application/pdf',
        upsert: true,
      });
    if (upErr) {
      return NextResponse.json({ ok: false, error: upErr.message }, { status: 500 });
    }
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (title) updates.title = title;
  if (subtitle) updates.subtitle = subtitle;
  if (version) updates.version = version;
  if (storagePath) updates.storage_path = storagePath;

  const { data, error } = await supabase
    .from('book_settings')
    .upsert({ id: 1, ...updates }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, book: data });
}
