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
      return NextResponse.json({ ok: false, error: 'يرجى إدخال مفتاح تفعيل صحيح.' }, { status: 400 });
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

    const maxDevices = Math.max(1, Number(keyRow.max_devices || 1));

    // Fetch all registered devices for this key
    const { data: devicesList } = await supabase
      .from('key_devices')
      .select('*')
      .eq('key_id', keyRow.id)
      .order('first_seen_at', { ascending: true });

    const devices = devicesList || [];
    const matched = devices.find(
      (d) =>
        (d.device_cookie_hash && d.device_cookie_hash === deviceCookieHash) ||
        (d.device_hash && d.device_hash === deviceHash)
    );

    const attachDeviceCookie = (res: NextResponse) => {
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
    };

    let activeDeviceId = '';
    const now = new Date().toISOString();

    if (matched) {
      if (!matched.is_active) {
        await supabase.from('access_logs').insert({
          key_id: keyRow.id,
          event: 'BLOCKED_DISABLED_DEVICE',
          ip,
          device_label: deviceLabel,
        });
        return attachDeviceCookie(
          NextResponse.json(
            {
              ok: false,
              code: 'DEVICE_BLOCKED',
              error: 'تم حظر هذا الجهاز من قِبل الإدارة. تواصل مع ConanStore للمساعدة.',
            },
            { status: 403 }
          )
        );
      }

      // Authorized returning device: update metadata
      activeDeviceId = matched.id;
      await supabase
        .from('key_devices')
        .update({
          device_cookie_hash: deviceCookieHash,
          device_hash: deviceHash,
          device_label: deviceLabel,
          last_ip: ip,
          last_seen_at: now,
        })
        .eq('id', matched.id);

      await supabase
        .from('license_keys')
        .update({ last_seen_at: now, last_ip: ip })
        .eq('id', keyRow.id);

      await supabase.from('access_logs').insert({
        key_id: keyRow.id,
        event: 'LOGIN_OK',
        ip,
        device_label: deviceLabel,
      });
    } else {
      // New unknown device — check if slot is available
      const activeCount = devices.filter((d) => d.is_active).length;

      if (activeCount < maxDevices) {
        const { data: createdDev, error: insErr } = await supabase
          .from('key_devices')
          .insert({
            key_id: keyRow.id,
            device_hash: deviceHash,
            device_cookie_hash: deviceCookieHash,
            device_label: deviceLabel,
            is_active: true,
            last_ip: ip,
            first_seen_at: now,
            last_seen_at: now,
          })
          .select('id')
          .single();

        if (insErr || !createdDev) {
          return NextResponse.json({ ok: false, error: 'تعذّر تسجيل الجهاز.' }, { status: 500 });
        }

        activeDeviceId = createdDev.id;

        // Keep legacy summary fields fresh for quick viewing
        await supabase
          .from('license_keys')
          .update({
            device_hash: deviceHash,
            device_cookie_hash: deviceCookieHash,
            device_label: deviceLabel,
            device_locked_at: keyRow.device_locked_at || now,
            last_seen_at: now,
            last_ip: ip,
          })
          .eq('id', keyRow.id);

        await supabase.from('access_logs').insert({
          key_id: keyRow.id,
          event: activeCount === 0 ? 'FIRST_DEVICE_LOCK' : 'NEW_DEVICE_AUTHORIZED',
          ip,
          device_label: deviceLabel,
        });
      } else {
        // Max devices reached!
        const lockedSummary = devices
          .filter((d) => d.is_active)
          .map((d) => d.device_label)
          .join(' • ');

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

          return attachDeviceCookie(
            NextResponse.json(
              {
                ok: false,
                code: 'TRANSFER_REQUESTED',
                lockedDevice: lockedSummary || 'جهاز مسجّل',
                error: 'تم إرسال طلب إضافة/نقل هذا الجهاز للإدارة! راسلنا للموافقة السريعة.',
              },
              { status: 403 }
            )
          );
        }

        await supabase.from('access_logs').insert({
          key_id: keyRow.id,
          event: 'BLOCKED_MAX_DEVICES',
          ip,
          device_label: deviceLabel,
        });

        return attachDeviceCookie(
          NextResponse.json(
            {
              ok: false,
              code: 'DEVICE_LOCKED',
              lockedDevice: `${activeCount}/${maxDevices} (${lockedSummary || 'جهاز مسجّل'})`,
              error: `وصل هذا المفتاح للحد الأقصى من الأجهزة (${activeCount}/${maxDevices}).`,
            },
            { status: 403 }
          )
        );
      }
    }

    const sessionToken = signPayload({
      keyId: keyRow.id,
      deviceId: activeDeviceId,
      licenseKey: keyRow.license_key,
      deviceCookieHash,
      deviceHash,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 14,
    });

    const res = attachDeviceCookie(
      NextResponse.json({ ok: true, buyerName: keyRow.buyer_name })
    );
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
