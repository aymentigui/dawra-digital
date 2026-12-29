'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  LogOut,
  ShieldAlert,
  Loader2,
  Lock,
} from 'lucide-react';

interface ViewerInfo {
  buyerName: string;
  buyerPhone: string;
  licenseKey: string;
  deviceLabel: string;
  ip: string;
}

interface BookMeta {
  title: string;
  subtitle: string;
  version: string;
  updated_at: string;
}

export default function ReaderPage() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [book, setBook] = useState<BookMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [shielded, setShielded] = useState(false);

  // Anti-copy, anti-print, anti-screenshot shortcut defenses + focus blur shield
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        (e.ctrlKey || e.metaKey) &&
        ['s', 'p', 'c', 'u', 'x', 'a'].includes(k)
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (
        k === 'f12' ||
        k === 'printscreen' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c', 's'].includes(k))
      ) {
        e.preventDefault();
        setShielded(true);
        setTimeout(() => setShielded(false), 1800);
      }
    };

    const onVisibility = () => setShielded(document.hidden);
    const onBlur = () => setShielded(true);
    const onFocus = () => setShielded(false);

    document.addEventListener('contextmenu', prevent);
    document.addEventListener('copy', prevent);
    document.addEventListener('cut', prevent);
    document.addEventListener('dragstart', prevent);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('contextmenu', prevent);
      document.removeEventListener('copy', prevent);
      document.removeEventListener('cut', prevent);
      document.removeEventListener('dragstart', prevent);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Keyboard arrow navigation
  useEffect(() => {
    const onNav = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPageNum((p) => Math.min(numPages || 1, p + 1));
      if (e.key === 'ArrowRight') setPageNum((p) => Math.max(1, p - 1));
    };
    window.addEventListener('keydown', onNav);
    return () => window.removeEventListener('keydown', onNav);
  }, [numPages]);

  // Bake personal diagonal watermark directly onto the rendered canvas pixels
  const drawWatermark = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      if (!viewer) return;
      const line1 = `${viewer.buyerName}  •  ${viewer.licenseKey}`;
      const line2 = `${viewer.buyerPhone || viewer.ip}  •  ${new Date().toLocaleDateString('en-GB')}`;

      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.max(16, Math.round(width / 34))}px Tajawal, sans-serif`;
      ctx.textAlign = 'center';
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-Math.PI / 6);

      const stepX = Math.max(300, width * 0.52);
      const stepY = Math.max(190, height * 0.24);
      for (let x = -width * 1.2; x <= width * 1.2; x += stepX) {
        for (let y = -height * 1.2; y <= height * 1.2; y += stepY) {
          ctx.fillText(line1, x, y);
          ctx.fillText(line2, x, y + Math.max(24, width / 26));
        }
      }
      ctx.restore();
    },
    [viewer]
  );

  // Render current page onto canvas
  const renderPage = useCallback(
    async (num: number, zoom: number) => {
      const pdf = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!pdf || !canvas) return;

      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const page = await pdf.getPage(num);
        const viewport = page.getViewport({ scale: zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, viewport.width, viewport.height);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;

        // Permanently bake watermark into pixels
        drawWatermark(ctx, viewport.width, viewport.height);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : '';
        if (!msg.includes('Rendering cancelled')) {
          console.error('Render error:', e);
        }
      }
    },
    [drawWatermark]
  );

  // Load viewer session + PDF bytes securely
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const meRes = await fetch('/api/reader/me', { cache: 'no-store' });
        if (!meRes.ok) {
          router.replace('/');
          return;
        }
        const meData = await meRes.json();
        if (!active) return;
        setViewer(meData.viewer);
        setBook(meData.book);

        const pdfRes = await fetch('/api/reader/pdf', { cache: 'no-store' });
        if (!pdfRes.ok) {
          const errJson = await pdfRes.json().catch(() => ({}));
          setError(errJson.error || 'تعذّر تحميل ملف الكتاب.');
          setLoading(false);
          return;
        }

        const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadedPdf = await pdfjs.getDocument({
          data: pdfBytes,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          // Draw embedded glyph outlines directly on Canvas instead of browser FontFace/fillText
          // so Arabic ligatures, PUA subsets (e.g. Cairo/Tajawal), and letter spacing never break.
          disableFontFace: true,
          useSystemFonts: false,
        }).promise;
        if (!active) {
          loadedPdf.destroy?.();
          return;
        }
        pdfDocRef.current = loadedPdf;
        setNumPages(loadedPdf.numPages);
        setLoading(false);
      } catch (err) {
        console.error(err);
        if (active) {
          setError('حدث خطأ أثناء تحميل القارئ المحمي.');
          setLoading(false);
        }
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!loading && numPages > 0 && viewer) {
      renderPage(pageNum, scale);
    }
  }, [loading, numPages, pageNum, scale, viewer, renderPage]);

  // Adjust default zoom for mobile
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setScale(0.75);
    }
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/');
  }

  return (
    <div className="min-h-screen bg-[#070B19] text-white no-select flex flex-col">
      {/* Top Protected Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black truncate">{book?.title || 'الدليل المحمي'}</div>
            <div className="text-[11px] text-slate-400 truncate flex items-center gap-2">
              {book?.version && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono">
                  {book.version}
                </span>
              )}
              {viewer && <span dir="ltr">{viewer.licenseKey}</span>}
            </div>
          </div>
        </div>

        {/* Zoom + Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => setScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline text-xs font-mono text-slate-300 w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={logout}
            className="p-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </header>

      {/* Main Reader Stage */}
      <main className="flex-1 overflow-auto flex flex-col items-center justify-start p-3 sm:p-6 pb-24 relative">
        {loading && (
          <div className="flex flex-col items-center justify-center py-28 gap-4 text-slate-300">
            <Loader2 className="w-10 h-10 text-sky-400 animate-spin" />
            <p className="text-sm font-bold">جاري تجهيز الصفحات المحمية لك...</p>
          </div>
        )}

        {error && (
          <div className="max-w-md my-20 bg-rose-500/10 border border-rose-500/35 rounded-3xl p-6 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="font-bold text-rose-200">{error}</p>
          </div>
        )}

        {!loading && !error && (
          <div
            className={`relative rounded-2xl overflow-hidden shadow-2xl border border-slate-800 bg-white transition duration-150 ${
              shielded ? 'blur-2xl opacity-15' : ''
            }`}
          >
            <canvas ref={canvasRef} className="block max-w-full h-auto" />
            {/* Transparent protective layer above canvas */}
            <div className="absolute inset-0 z-10" />
          </div>
        )}

        {/* Focus-loss / Screenshot attempt curtain */}
        {shielded && !loading && !error && (
          <div className="fixed inset-0 z-50 bg-[#070B19]/92 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center">
            <ShieldAlert className="w-14 h-14 text-amber-400 mb-4" />
            <h2 className="text-xl font-black text-white">المحتوى محمي ومخفي مؤقتاً</h2>
            <p className="text-sm text-slate-400 mt-2">
              عُد إلى نافذة القارئ لمتابعة القراءة. يُمنع النسخ أو التصوير أو المشاركة.
            </p>
          </div>
        )}
      </main>

      {/* Bottom Sticky Pagination Bar */}
      {!loading && !error && numPages > 0 && (
        <footer className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 bg-slate-950/92 backdrop-blur-xl border border-slate-700/80 rounded-full px-3 py-2 shadow-2xl flex items-center gap-3">
          <button
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-35 transition"
            title="الصفحة السابقة"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-sm font-bold px-2">
            <input
              dir="ltr"
              type="number"
              min={1}
              max={numPages}
              value={pageNum}
              onChange={(e) => {
                const v = Math.max(1, Math.min(numPages, Number(e.target.value) || 1));
                setPageNum(v);
              }}
              className="w-12 py-1 rounded-lg bg-slate-900 border border-slate-700 text-center text-white font-mono text-sm outline-none focus:border-sky-400"
            />
            <span className="text-slate-400">/</span>
            <span className="font-mono text-sky-300">{numPages}</span>
          </div>

          <button
            disabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-35 transition"
            title="الصفحة التالية"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </footer>
      )}
    </div>
  );
}
