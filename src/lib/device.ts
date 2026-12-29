'use client';

import FingerprintJS from '@fingerprintjs/fingerprintjs';

export async function getClientDeviceFingerprint(): Promise<string> {
  try {
    const fp = await FingerprintJS.load();
    const res = await fp.get();
    return res.visitorId;
  } catch {
    // Fallback deterministic browser traits if FingerprintJS is blocked by an extension
    const raw = [
      navigator.userAgent,
      navigator.language,
      screen.width + 'x' + screen.height,
      screen.colorDepth,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      navigator.hardwareConcurrency || 0,
    ].join('|');
    const enc = new TextEncoder().encode(raw);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
