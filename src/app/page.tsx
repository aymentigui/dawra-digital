'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, KeyRound, Lock, ShieldCheck, Smartphone, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { getClientDeviceFingerprint } from '@/lib/device';

export default function HomePage() {
  const router = useRouter();
  const [licenseKey, setLicenseKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [lockedDevice, setLockedDevice] = useState<string | null>(null);
  const [transferSent, setTransferSent] = useState(false);

  async function submitKey(requestTransfer = false) {
    setError(null);
    setErrorCode(null);
    const cleaned = licenseKey.trim().toUpperCase();
    if (!cleaned) {
      setError('يرجى إدخال مفتاح التفعيل الخاص بك.');
      return;
    }

    setLoading(true);
    try {
      const fingerprint = await getClientDeviceFingerprint();
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: cleaned, fingerprint, requestTransfer }),
      });
      const data = await res.json();

      if (res.ok && data.ok) {
        router.push('/reader');
        return;
      }

      setErrorCode(data.code || 'ERROR');
      setLockedDevice(data.lockedDevice || null);
      setError(data.error || 'تعذّر التحقق من المفتاح.');
      if (data.code === 'TRANSFER_REQUESTED') {
        setTransferSent(true);
      }
    } catch {
      setError('حدث خطأ في الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen relative overflow-hidden flex items-center justify-center p-4 cyber-grid">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-sky-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-rose-600/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-md">
        {/* Brand */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-900/90 border border-sky-400/30 mb-4">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <span dir="ltr" className="text-sm font-black tracking-wider text-white">
              CONAN<span className="text-rose-500">STORE</span> READER
            </span>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/25 mb-4">
            <BookOpen className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white leading-tight">
            قارئ الدليل المحمي
          </h1>
          <p className="text-slate-400 text-sm mt-2 leading-relaxed">
            أدخل مفتاح التفعيل الخاص بك لفتح الكتاب. يُربط كل مفتاح بجهاز واحد فقط لحماية حقوقك.
          </p>
        </div>

        {/* Card */}
        <div className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitKey(false);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-bold text-slate-200 mb-2">
                مفتاح التفعيل (License Key)
              </label>
              <div className="relative">
                <KeyRound className="w-5 h-5 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2" />
                <input
                  dir="ltr"
                  type="text"
                  value={licenseKey}
                  onChange={(e) => {
                    setLicenseKey(e.target.value.toUpperCase());
                    setTransferSent(false);
                  }}
                  placeholder="CONAN-XXXX-XXXX"
                  className="w-full pr-12 pl-4 py-3.5 rounded-2xl bg-slate-950/90 border border-slate-700 focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20 outline-none text-white text-center font-mono tracking-widest text-base placeholder:text-slate-600 transition"
                  autoComplete="off"
                />
              </div>
            </div>

            {error && (
              <div
                className={`rounded-2xl p-3.5 border text-sm leading-relaxed flex gap-2.5 items-start ${
                  transferSent
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                }`}
              >
                {transferSent ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-400" />
                )}
                <div className="space-y-2 w-full">
                  <p>{error}</p>
                  {errorCode === 'DEVICE_LOCKED' && !transferSent && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => submitKey(true)}
                      className="w-full mt-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition"
                    >
                      <Smartphone className="w-4 h-4" />
                      إرسال طلب نقل المفتاح إلى هذا الجهاز ({lockedDevice || 'جديد'})
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-60 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Lock className="w-5 h-5" />}
              {loading ? 'جاري التحقق من المفتاح والجهاز...' : 'دخول وقراءة الكتاب'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              حماية بجهاز واحد (1 Key = 1 Device)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Watermark شخصي
            </span>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-5">
          © ConanStore • جميع الحقوق محفوظة — يُمنع النسخ أو المشاركة غير المصرح بها
        </p>
      </div>
    </main>
  );
}
