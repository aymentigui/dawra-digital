'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Smartphone,
  Upload,
  Check,
  X,
  RotateCcw,
  Ban,
  Trash2,
  Copy,
  LogOut,
  Plus,
  Loader2,
  Search,
  MessageSquare,
} from 'lucide-react';

interface KeyRow {
  id: string;
  license_key: string;
  buyer_name: string;
  buyer_phone: string;
  notes: string;
  is_active: boolean;
  device_label: string | null;
  device_locked_at: string | null;
  last_seen_at: string | null;
  last_ip: string | null;
  created_at: string;
}

interface DeviceReq {
  id: string;
  key_id: string;
  new_device_label: string;
  request_ip: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  license_keys: {
    license_key: string;
    buyer_name: string;
    buyer_phone: string;
    device_label: string | null;
  } | null;
}

interface Stats {
  total: number;
  active: number;
  locked: number;
  pendingRequests: number;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [requests, setRequests] = useState<DeviceReq[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, locked: 0, pendingRequests: 0 });
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Create key form
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Book upload form
  const [bookTitle, setBookTitle] = useState('الدليل الشامل لتجارة المنتجات الرقمية في الجزائر');
  const [bookSubtitle, setBookSubtitle] = useState('الإصدار الاحترافي V2 PRO — قراءة محمية مع تحديثات مستمرة');
  const [bookVersion, setBookVersion] = useState('v1');
  const [bookFile, setBookFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadAll = useCallback(async () => {
    const [kRes, rRes, bRes] = await Promise.all([
      fetch('/api/admin/keys', { cache: 'no-store' }),
      fetch('/api/admin/requests', { cache: 'no-store' }),
      fetch('/api/admin/book', { cache: 'no-store' }),
    ]);
    if (kRes.status === 401) {
      setAuthed(false);
      setChecking(false);
      return;
    }
    const kData = await kRes.json();
    const rData = await rRes.json();
    const bData = await bRes.json();
    setKeys(kData.keys || []);
    setStats(kData.stats || { total: 0, active: 0, locked: 0, pendingRequests: 0 });
    setRequests(rData.requests || []);
    if (bData.book) {
      setBookTitle(bData.book.title || '');
      setBookSubtitle(bData.book.subtitle || '');
      setBookVersion(bData.book.version || 'v1');
    }
    setAuthed(true);
    setChecking(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginErr(null);
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setLoginErr(data.error || 'خطأ في الدخول.');
      return;
    }
    setPassword('');
    loadAll();
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (!buyerName.trim()) return;
    setCreating(true);
    const res = await fetch('/api/admin/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyerName, buyerPhone, notes }),
    });
    const data = await res.json();
    setCreating(false);
    if (res.ok && data.ok) {
      setBuyerName('');
      setBuyerPhone('');
      setNotes('');
      showToast(`تم توليد المفتاح: ${data.key.license_key}`);
      loadAll();
    } else {
      showToast(data.error || 'فشل الإنشاء');
    }
  }

  async function keyAction(id: string, action: string, extra: Record<string, unknown> = {}) {
    const res = await fetch('/api/admin/keys', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, ...extra }),
    });
    if (res.ok) {
      showToast('تم تحديث المفتاح بنجاح ✓');
      loadAll();
    }
  }

  async function handleRequest(id: string, decision: 'APPROVE' | 'REJECT') {
    const res = await fetch('/api/admin/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, decision }),
    });
    if (res.ok) {
      showToast(decision === 'APPROVE' ? 'تمت الموافقة ونقل الجهاز ✓' : 'تم رفض الطلب');
      loadAll();
    }
  }

  async function handleUploadBook(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    const fd = new FormData();
    fd.append('title', bookTitle);
    fd.append('subtitle', bookSubtitle);
    fd.append('version', bookVersion);
    if (bookFile) fd.append('file', bookFile);
    const res = await fetch('/api/admin/book', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    if (res.ok && data.ok) {
      setBookFile(null);
      showToast('تم تحديث الكتاب المحمي بنجاح ✓');
      loadAll();
    } else {
      showToast(data.error || 'فشل رفع الملف');
    }
  }

  function copyDmMessage(k: KeyRow) {
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    const msg = `أهلاً بك ${k.buyer_name} في ConanStore 👋\n\n📘 هذا رابط القارئ المحمي الخاص بك:\n${appUrl}\n\n🔑 مفتاح التفعيل الخاص بك:\n${k.license_key}\n\n📌 ملاحظة: المفتاح مرتبط بجهاز واحد فقط ومطبوع باسمك لحماية نسختك. أي تحديث جديد للكتاب يظهر لك تلقائياً داخل القارئ!`;
    navigator.clipboard.writeText(msg);
    showToast('تم نسخ رسالة التسليم للزبون ✓');
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070B19]">
        <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
      </div>
    );
  }

  if (!authed) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 cyber-grid">
        <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800 rounded-3xl p-7 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <ShieldCheck className="w-10 h-10 text-sky-400 mb-3" />
            <h1 className="text-xl font-black">لوحة تحكم القارئ</h1>
            <p className="text-xs text-slate-400 mt-1">ConanStore Admin — dawra-digital</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة مرور الأدمن"
              className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 text-white outline-none focus:border-sky-400 text-center"
            />
            {loginErr && <p className="text-xs text-rose-400 text-center">{loginErr}</p>}
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black transition"
            >
              دخول للوحة التحكم
            </button>
          </form>
        </div>
      </main>
    );
  }

  const pendingReqs = requests.filter((r) => r.status === 'PENDING');
  const filteredKeys = keys.filter((k) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      k.license_key.toLowerCase().includes(q) ||
      k.buyer_name.toLowerCase().includes(q) ||
      k.buyer_phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#070B19] text-slate-100 p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-emerald-500 text-slate-950 font-black px-5 py-2.5 rounded-full shadow-2xl text-sm">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-sky-400" />
            إدارة مفاتيح الدليل المحمي
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            توليد المفاتيح • الموافقة على الأجهزة • رفع إصدارات PDF الجديدة
          </p>
        </div>
        <button
          onClick={async () => {
            await fetch('/api/admin/logout', { method: 'POST' });
            setAuthed(false);
          }}
          className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-sm font-bold inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          خروج
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'إجمالي المفاتيح', val: stats.total, color: 'text-white' },
          { label: 'المفاتيح النشطة', val: stats.active, color: 'text-emerald-400' },
          { label: 'أجهزة مربوطة', val: stats.locked, color: 'text-sky-400' },
          { label: 'طلبات تغيير جهاز', val: stats.pendingRequests, color: 'text-amber-400' },
        ].map((s) => (
          <div key={s.label} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className={`text-3xl font-black font-mono ${s.color}`}>{s.val}</div>
            <div className="text-xs text-slate-400 mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Pending Device Transfer Requests */}
      {pendingReqs.length > 0 && (
        <section className="bg-amber-500/10 border border-amber-500/35 rounded-3xl p-5 space-y-3">
          <h2 className="font-black text-amber-300 flex items-center gap-2">
            <Smartphone className="w-5 h-5" />
            طلبات تغيير الجهاز بانتظار موافقتك ({pendingReqs.length})
          </h2>
          <div className="space-y-2.5">
            {pendingReqs.map((r) => (
              <div
                key={r.id}
                className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="text-sm space-y-1">
                  <div className="font-bold text-white">
                    {r.license_keys?.buyer_name}{' '}
                    <span dir="ltr" className="text-sky-400 font-mono text-xs mr-2">
                      {r.license_keys?.license_key}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    من: {r.license_keys?.device_label || 'غير محدد'} ← إلى:{' '}
                    <span className="text-amber-300 font-bold">{r.new_device_label}</span> ({r.request_ip})
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleRequest(r.id, 'APPROVE')}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                  >
                    <Check className="w-4 h-4" /> موافقة
                  </button>
                  <button
                    onClick={() => handleRequest(r.id, 'REJECT')}
                    className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs inline-flex items-center gap-1"
                  >
                    <X className="w-4 h-4" /> رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Row: Generate Key + Upload PDF */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Key */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5">
          <h2 className="font-black text-base mb-4 flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-sky-400" />
            توليد مفتاح جديد لزبون
          </h2>
          <form onSubmit={handleCreateKey} className="space-y-3">
            <input
              required
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="اسم الزبون (سيظهر في العلامة المائية)"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="رقم الهاتف / حساب IG (اختياري)"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
              />
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظة (BaridiMob / CCP...)"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
              />
            </div>
            <button
              disabled={creating}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              توليد Key جديد
            </button>
          </form>
        </section>

        {/* Upload PDF */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5">
          <h2 className="font-black text-base mb-4 flex items-center gap-2">
            <Upload className="w-5 h-5 text-emerald-400" />
            رفع أو تحديث ملف الكتاب (PDF خاص)
          </h2>
          <form onSubmit={handleUploadBook} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="عنوان الكتاب"
                className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
              />
              <input
                dir="ltr"
                value={bookVersion}
                onChange={(e) => setBookVersion(e.target.value)}
                placeholder="v2"
                className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-center font-mono outline-none focus:border-emerald-400"
              />
            </div>
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setBookFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-300 file:mr-0 file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white file:font-bold hover:file:bg-slate-700"
            />
            <button
              disabled={uploading}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              حفظ / رفع الإصدار الجديد
            </button>
          </form>
        </section>
      </div>

      {/* Keys Table */}
      <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-black text-base">جميع المفاتيح ({filteredKeys.length})</h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو المفتاح..."
              className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="text-slate-400 text-xs border-b border-slate-800">
                <th className="py-2.5 px-2">الزبون</th>
                <th className="py-2.5 px-2">المفتاح</th>
                <th className="py-2.5 px-2">الجهاز المربوط</th>
                <th className="py-2.5 px-2">الحالة</th>
                <th className="py-2.5 px-2 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredKeys.map((k) => (
                <tr key={k.id} className="hover:bg-slate-800/30">
                  <td className="py-3 px-2">
                    <div className="font-bold text-white">{k.buyer_name}</div>
                    {k.buyer_phone && <div className="text-xs text-slate-400">{k.buyer_phone}</div>}
                  </td>
                  <td className="py-3 px-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(k.license_key);
                        showToast('تم نسخ المفتاح ✓');
                      }}
                      dir="ltr"
                      className="font-mono text-xs bg-slate-950 border border-slate-700 px-2.5 py-1 rounded-lg text-sky-300 inline-flex items-center gap-1.5 hover:border-sky-400"
                    >
                      {k.license_key}
                      <Copy className="w-3 h-3" />
                    </button>
                  </td>
                  <td className="py-3 px-2 text-xs text-slate-300">
                    {k.device_label ? (
                      <div>
                        <div className="text-amber-300 font-bold">{k.device_label}</div>
                        <div className="text-slate-500">{k.last_ip || ''}</div>
                      </div>
                    ) : (
                      <span className="text-slate-500">لم يُفعّل بعد</span>
                    )}
                  </td>
                  <td className="py-3 px-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        k.is_active
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {k.is_active ? 'نشط' : 'موقوف'}
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => copyDmMessage(k)}
                        title="نسخ رسالة التسليم للزبون"
                        className="p-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => keyAction(k.id, 'RESET_DEVICE')}
                        title="فك ارتباط الجهاز"
                        className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => keyAction(k.id, 'TOGGLE_ACTIVE', { isActive: !k.is_active })}
                        title={k.is_active ? 'إيقاف المفتاح' : 'تفعيل المفتاح'}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`حذف مفتاح ${k.buyer_name}؟`)) keyAction(k.id, 'DELETE');
                        }}
                        title="حذف"
                        className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredKeys.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                    لا توجد مفاتيح بعد — ابدأ بتوليد أول مفتاح من الأعلى!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
