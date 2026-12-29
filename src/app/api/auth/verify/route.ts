import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  DEVICE_COOKIE,
  READER_COOKIE,
  generateDeviceToken,
  getClientIp,
  isSecureCookie,
  parseDeviceLabel,
  sha256,
  signPayload,
} from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawKey = String(body?.licenseKey || '').trim().toUpperCase();
    const rawFingerprint = String(body?.fingerprint || '').trim();
    const requestTransfer = Boolean(body?.requestTransfer);

    if (!rawKey || rawKey.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'يرجى إدخال مفتاح تفعيل صحيح.' },
        { status: 400 }
      );
    }

    if (!rawFingerprint || rawFingerprint.length < 8) {
      return NextResponse.json(
        { ok: false, error: 'تعذّر التعرّف على الجهاز. أعد المحاولة من متصفح عادي.' },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const deviceLabel = parseDeviceLabel(req.headers.get('user-agent'));
    const existingDeviceToken = req.cookies.get(DEVICE_COOKIE)?.value;
    const deviceToken = existingDeviceToken || generateDeviceToken();
    const deviceCookieHash = sha256(deviceToken);
    const deviceHash = sha256(rawFingerprint);

    const supabase = getSupabaseAdmin();

    const { data: keyRow, error } = await supabase
      .from('license_keys')
      .select('*')
      .eq('license_key', rawKey)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ ok: false, error: 'خطأ في قاعدة البيانات.' }, { status: 500 });
    }

    if (!keyRow) {
      return NextResponse.json(
        { ok: false, code: 'INVALID_KEY', error: 'مفتاح التفعيل غير موجود. تأكد من كتابته بشكل صحيح.' },
        { status: 401 }
      );
    }

    if (!keyRow.is_active) {
      await supabase.from('access_logs').insert({
        key_id: keyRow.id,
        event: 'BLOCKED_REVOKED_KEY',
        ip,
        device_label: deviceLabel,
      });
      return NextResponse.json(
        { ok: false, code: 'REVOKED', error: 'تم إيقاف هذا المفتاح. تواصل مع إدارة ConanStore.' },
        { status: 403 }
      );
    }

    // First-time activation: lock this key to this device!
    if (!keyRow.device_hash && !keyRow.device_cookie_hash) {
      const now = new Date().toISOString();
      await supabase
        .from('license_keys')
        .update({
          device_hash: deviceHash,
          device_cookie_hash: deviceCookieHash,
          device_label: deviceLabel,
          device_locked_at: now,
          last_seen_at: now,
          last_ip: ip,
        })
        .eq('id', keyRow.id);

      await supabase.from('access_logs').insert({
        key_id: keyRow.id,
        event: 'FIRST_DEVICE_LOCK',
        ip,
        device_label: deviceLabel,
      });
    } else {
      // Returning device: match EITHER the signed httpOnly device cookie OR the hardware fingerprint hash
      const cookieMatches = Boolean(keyRow.device_cookie_hash && keyRow.device_cookie_hash === deviceCookieHash);
      const fpMatches = Boolean(keyRow.device_hash && keyRow.device_hash === deviceHash);

      if (!cookieMatches && !fpMatches) {
        // Different device detected!
        if (requestTransfer) {
          const { data: existingPending } = await supabase
            .from('device_requests')
            .select('id')
            .eq('key_id', keyRow.id)
            .eq('new_device_hash', deviceHash)
            .eq('status', 'PENDING')
            .maybeSingle();

          if (!existingPending) {
            await supabase.from('device_requests').insert({
              key_id: keyRow.id,
              new_device_hash: deviceHash,
              new_device_cookie_hash: deviceCookieHash,
              new_device_label: deviceLabel,
              request_ip: ip,
              status: 'PENDING',
            });
          }

          await supabase.from('access_logs').insert({
            key_id: keyRow.id,
            event: 'DEVICE_TRANSFER_REQUESTED',
            ip,
            device_label: deviceLabel,
          });

          const res = NextResponse.json(
            {
              ok: false,
              code: 'TRANSFER_REQUESTED',
              lockedDevice: keyRow.device_label || 'جهاز آخر',
              error: 'تم إرسال طلب نقل المفتاح إلى هذا الجهاز! راسل الإدارة للموافقة السريعة.',
            },
            { status: 403 }
          );
          if (!existingDeviceToken) {
            res.cookies.set(DEVICE_COOKIE, deviceToken, {
              httpOnly: true,
              secure: isSecureCookie(),
              sameSite: 'lax',
              path: '/',
              maxAge: 60 * 60 * 24 * 365,
            });
          }
          return res;
        }

        await supabase.from('access_logs').insert({
          key_id: keyRow.id,
          event: 'BLOCKED_OTHER_DEVICE',
          ip,
          device_label: deviceLabel,
        });

        const res = NextResponse.json(
          {
            ok: false,
            code: 'DEVICE_LOCKED',
            lockedDevice: keyRow.device_label || 'جهاز آخر',
            error: `هذا المفتاح مرتبط بجهاز آخر (${keyRow.device_label || 'جهاز مسجّل'}).`,
          },
          { status: 403 }
        );
        if (!existingDeviceToken) {
          res.cookies.set(DEVICE_COOKIE, deviceToken, {
            httpOnly: true,
            secure: isSecureCookie(),
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 365,
          });
        }
        return res;
      }

      // Same device verified: refresh cookie hash if user cleared cookies (matched by fp)
      await supabase
        .from('license_keys')
        .update({
          device_cookie_hash: deviceCookieHash,
          device_hash: deviceHash,
          device_label: deviceLabel,
          last_seen_at: new Date().toISOString(),
          last_ip: ip,
        })
        .eq('id', keyRow.id);

      await supabase.from('access_logs').insert({
        key_id: keyRow.id,
        event: 'LOGIN_OK',
        ip,
        device_label: deviceLabel,
      });
    }

    const sessionToken = signPayload({
      keyId: keyRow.id,
      licenseKey: keyRow.license_key,
      deviceCookieHash,
      deviceHash,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
    });

    const res = NextResponse.json({
      ok: true,
      buyerName: keyRow.buyer_name,
    });

    res.cookies.set(DEVICE_COOKIE, deviceToken, {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    res.cookies.set(READER_COOKIE, sessionToken, {
      httpOnly: true,
      secure: isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });

    return res;
  } catch (err) {
    console.error('[auth/verify]', err);
    return NextResponse.json({ ok: false, error: 'حدث خطأ غير متوقع.' }, { status: 500 });
  }
}
