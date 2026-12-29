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
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';

interface DeviceRow {
  id: string;
  key_id: string;
  device_label: string;
  is_active: boolean;
  last_ip: string;
  first_seen_at?: string;
  last_seen_at: string;
}

interface KeyRow {
  id: string;
  license_key: string;
  buyer_name: string;
  buyer_phone: string;
  notes: string;
  max_devices: number;
  is_active: boolean;
  device_label: string | null;
  last_seen_at: string | null;
  last_ip: string | null;
  created_at: string;
  devices: DeviceRow[];
}

interface DeviceReq {
  id: string;
  key_id: string;
  new_device_label: string;
  request_ip: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  active_devices_count: number;
  total_devices_count: number;
  current_devices: DeviceRow[];
  license_keys: {
    id: string;
    license_key: string;
    buyer_name: string;
    buyer_phone: string;
    max_devices: number;
  } | null;
}

interface Stats {
  total: number;
  active: number;
  locked: number;
  pendingRequests: number;
}

type AdminTab = 'KEYS' | 'REQUESTS' | 'BOOK';

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('KEYS');
  const [expandedKeyId, setExpandedKeyId] = useState<string | null>(null);

  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [requests, setRequests] = useState<DeviceReq[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, active: 0, locked: 0, pendingRequests: 0 });
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Create key form
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [maxDevices, setMaxDevices] = useState(1);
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
      body: JSON.stringify({ buyerName, buyerPhone, notes, maxDevices }),
    });
    const data = await res.json();
    setCreating(false);
    if (res.ok && data.ok) {
      setBuyerName('');
      setBuyerPhone('');
      setNotes('');
      setMaxDevices(1);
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
      showToast('تم التحديث بنجاح ✓');
      loadAll();
    } else {
      showToast('حدث خطأ أثناء التحديث');
    }
  }

  async function handleRequest(id: string, decision: 'APPROVE_ADD' | 'APPROVE_REPLACE' | 'REJECT') {
    const res = await fetch('/api/admin/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, decision }),
    });
    if (res.ok) {
      showToast(
        decision === 'APPROVE_ADD'
          ? 'تمت إضافة الجهاز الجديد ورفع الحد ✓'
          : decision === 'APPROVE_REPLACE'
          ? 'تم استبدال الجهاز القديم بالجديد ✓'
          : 'تم رفض الطلب'
      );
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
    const msg = `أهلاً بك ${k.buyer_name} في ConanStore 👋\n\n📘 هذا رابط القارئ المحمي الخاص بك:\n${appUrl}\n\n🔑 مفتاح التفعيل الخاص بك:\n${k.license_key}\n\n📱 عدد الأجهزة المسموح بها: ${k.max_devices || 1}\n📌 ملاحظة: المفتاح مطبوع باسمك لحماية نسختك، وأي تحديث جديد للكتاب يظهر لك تلقائياً داخل القارئ!`;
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
            لوحة تحكم الدليل المحمي
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            تحكم كامل في المفاتيح • أجهزة متعددة • الموافقة والإخراج الفوري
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
          { label: 'أجهزة نشطة مربوطة', val: stats.locked, color: 'text-sky-400' },
          { label: 'طلبات أجهزة معلّقة', val: stats.pendingRequests, color: 'text-amber-400' },
        ].map((s) => (
          <div key={s.label} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className={`text-3xl font-black font-mono ${s.color}`}>{s.val}</div>
            <div className="text-xs text-slate-400 mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Dedicated Tabs */}
      <div className="flex flex-wrap gap-2 bg-slate-900/80 border border-slate-800 p-1.5 rounded-2xl">
        <button
          onClick={() => setTab('KEYS')}
          className={`flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm font-black inline-flex items-center justify-center gap-2 transition ${
            tab === 'KEYS'
              ? 'bg-sky-500 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          المفاتيح والأجهزة ({keys.length})
        </button>

        <button
          onClick={() => setTab('REQUESTS')}
          className={`flex-1 min-w-[150px] py-2.5 px-4 rounded-xl text-sm font-black inline-flex items-center justify-center gap-2 transition ${
            tab === 'REQUESTS'
              ? 'bg-amber-400 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          طلبات الأجهزة
          {pendingReqs.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-rose-500 text-white">
              {pendingReqs.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setTab('BOOK')}
          className={`flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm font-black inline-flex items-center justify-center gap-2 transition ${
            tab === 'BOOK'
              ? 'bg-emerald-500 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          الكتاب والإصدارات
        </button>
      </div>

      {/* ==================== TAB 1: KEYS & MULTI-DEVICE MANAGEMENT ==================== */}
      {tab === 'KEYS' && (
        <div className="space-y-5">
          {/* Create Key Card */}
          <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5">
            <h2 className="font-black text-base mb-4 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-sky-400" />
              توليد مفتاح جديد لزبون
            </h2>
            <form onSubmit={handleCreateKey} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="اسم الزبون (يظهر بالعلامة المائية)"
                className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
              />
              <input
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="الهاتف / IG (اختياري)"
                className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
              />
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظة (BaridiMob / CCP)"
                className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-sky-400"
              />
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-3">
                <span className="text-xs text-slate-400 whitespace-nowrap">عدد الأجهزة:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxDevices}
                  onChange={(e) => setMaxDevices(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full py-2 bg-transparent text-center font-mono font-bold text-sky-300 outline-none"
                />
              </div>
              <button
                disabled={creating}
                type="submit"
                className="py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                توليد Key
              </button>
            </form>
          </section>

          {/* Keys List with Expandable Devices */}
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

            <div className="space-y-3">
              {filteredKeys.map((k) => {
                const activeCount = (k.devices || []).filter((d) => d.is_active).length;
                const isOpen = expandedKeyId === k.id;
                return (
                  <div
                    key={k.id}
                    className="bg-slate-950/75 border border-slate-800 rounded-2xl overflow-hidden"
                  >
                    {/* Key Summary Row */}
                    <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 min-w-0">
                        <div>
                          <div className="font-bold text-white flex items-center gap-2">
                            {k.buyer_name}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                k.is_active
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {k.is_active ? 'نشط' : 'موقوف'}
                            </span>
                          </div>
                          {k.buyer_phone && (
                            <div className="text-xs text-slate-400 mt-0.5">{k.buyer_phone}</div>
                          )}
                        </div>

                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(k.license_key);
                            showToast('تم نسخ المفتاح ✓');
                          }}
                          dir="ltr"
                          className="font-mono text-xs bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg text-sky-300 inline-flex items-center gap-1.5 hover:border-sky-400"
                        >
                          {k.license_key}
                          <Copy className="w-3 h-3" />
                        </button>

                        {/* Devices count + quick +/- max limit */}
                        <div className="inline-flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs">
                          <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                          <span className="font-mono font-bold text-white">
                            {activeCount}/{k.max_devices}
                          </span>
                          <button
                            onClick={() =>
                              keyAction(k.id, 'SET_MAX_DEVICES', {
                                maxDevices: Math.max(1, k.max_devices - 1),
                              })
                            }
                            className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 font-bold text-slate-300"
                            title="إنقاص الحد"
                          >
                            -
                          </button>
                          <button
                            onClick={() =>
                              keyAction(k.id, 'SET_MAX_DEVICES', {
                                maxDevices: Math.min(20, k.max_devices + 1),
                              })
                            }
                            className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 font-bold text-emerald-300"
                            title="زيادة الحد"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setExpandedKeyId(isOpen ? null : k.id)}
                          className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          الأجهزة ({(k.devices || []).length})
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => copyDmMessage(k)}
                          title="نسخ رسالة التسليم"
                          className="p-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => keyAction(k.id, 'RESET_DEVICE')}
                          title="إخراج كل الأجهزة"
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
                          title="حذف المفتاح"
                          className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Per-Device Control Panel */}
                    {isOpen && (
                      <div className="border-t border-slate-800 bg-slate-900/50 p-4 space-y-2.5">
                        {(k.devices || []).length === 0 ? (
                          <p className="text-xs text-slate-500">
                            لم يدخل الزبون بأي جهاز بعد.
                          </p>
                        ) : (
                          k.devices.map((d) => (
                            <div
                              key={d.id}
                              className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/90 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-3">
                                <Smartphone
                                  className={`w-4 h-4 ${
                                    d.is_active ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                />
                                <div>
                                  <div className="font-bold text-white flex items-center gap-2">
                                    {d.device_label}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        d.is_active
                                          ? 'bg-emerald-500/15 text-emerald-300'
                                          : 'bg-rose-500/15 text-rose-300'
                                      }`}
                                    >
                                      {d.is_active ? 'مسموح' : 'محظور'}
                                    </span>
                                  </div>
                                  <div className="text-slate-500 font-mono text-[11px]">
                                    IP: {d.last_ip || '—'} • آخر ظهور:{' '}
                                    {d.last_seen_at
                                      ? new Date(d.last_seen_at).toLocaleString('fr-DZ')
                                      : '—'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() =>
                                    keyAction(k.id, 'TOGGLE_DEVICE', {
                                      deviceId: d.id,
                                      isActive: !d.is_active,
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-lg font-bold ${
                                    d.is_active
                                      ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                      : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                  }`}
                                >
                                  {d.is_active ? 'حظر الجهاز' : 'تفعيل الجهاز'}
                                </button>
                                <button
                                  onClick={() =>
                                    keyAction(k.id, 'REMOVE_DEVICE', { deviceId: d.id })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 font-bold"
                                >
                                  إخراج
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredKeys.length === 0 && (
                <div className="py-10 text-center text-slate-500 text-sm">
                  لا توجد مفاتيح مطابقة — ولّد أول مفتاح من الأعلى!
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: DEDICATED DEVICE REQUESTS ==================== */}
      {tab === 'REQUESTS' && (
        <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-base flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-amber-400" />
              طلبات الأجهزة ({requests.length})
            </h2>
            <span className="text-xs text-slate-400">
              معلّقة الآن: <strong className="text-amber-300">{pendingReqs.length}</strong>
            </span>
          </div>

          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className={`rounded-2xl p-4 border space-y-3 ${
                  r.status === 'PENDING'
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-slate-950/60 border-slate-800 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-white">
                        {r.license_keys?.buyer_name || 'زبون'}
                      </span>
                      <span dir="ltr" className="font-mono text-xs bg-slate-900 border border-slate-700 px-2 py-0.5 rounded text-sky-300">
                        {r.license_keys?.license_key}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-900 border border-slate-700 text-amber-300">
                        الأجهزة الحالية: {r.active_devices_count} / {r.license_keys?.max_devices || 1}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.status === 'PENDING'
                            ? 'bg-amber-400 text-slate-950'
                            : r.status === 'APPROVED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {r.status === 'PENDING'
                          ? 'بانتظار الموافقة'
                          : r.status === 'APPROVED'
                          ? 'تمت الموافقة'
                          : 'مرفوض'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-300">
                      الجهاز الجديد المطلوب:{' '}
                      <strong className="text-amber-200">{r.new_device_label}</strong>{' '}
                      <span className="text-slate-500 font-mono">
                        ({r.request_ip} • {new Date(r.created_at).toLocaleString('fr-DZ')})
                      </span>
                    </div>

                    {(r.current_devices || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {r.current_devices.map((cd) => (
                          <span
                            key={cd.id}
                            className={`text-[11px] px-2 py-0.5 rounded-lg border ${
                              cd.is_active
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            }`}
                          >
                            {cd.device_label} ({cd.is_active ? 'نشط' : 'محظور'})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {r.status === 'PENDING' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleRequest(r.id, 'APPROVE_ADD')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                      >
                        <Check className="w-4 h-4" />
                        إضافة الجهاز (+1)
                      </button>
                      <button
                        onClick={() => handleRequest(r.id, 'APPROVE_REPLACE')}
                        className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        استبدال القديم
                      </button>
                      <button
                        onClick={() => handleRequest(r.id, 'REJECT')}
                        className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs inline-flex items-center gap-1"
                      >
                        <X className="w-4 h-4" />
                        رفض
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {requests.length === 0 && (
              <div className="py-12 text-center text-slate-500 text-sm">
                لا توجد طلبات تغيير أجهزة حتى الآن.
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== TAB 3: BOOK & VERSIONS ==================== */}
      {tab === 'BOOK' && (
        <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 space-y-4 max-w-2xl">
          <h2 className="font-black text-lg flex items-center gap-2">
            <Upload className="w-5 h-5 text-emerald-400" />
            رفع أو تحديث ملف الكتاب (PDF خاص ومشفّر)
          </h2>
          <p className="text-xs text-slate-400">
            يُحفظ الملف داخل Supabase Private Storage Bucket ولا يوجد له أي رابط عام.
          </p>
          <form onSubmit={handleUploadBook} className="space-y-4">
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
              value={bookSubtitle}
              onChange={(e) => setBookSubtitle(e.target.value)}
              placeholder="وصف قصير يظهر أعلى القارئ"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
            />
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setBookFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-300 file:mr-0 file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white file:font-bold hover:file:bg-slate-700"
            />
            <button
              disabled={uploading}
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              حفظ / رفع الإصدار الجديد
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
