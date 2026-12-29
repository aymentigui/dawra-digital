import type { Metadata } from 'next';
import { Tajawal } from 'next/font/google';
import './globals.css';

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700', '800', '900'],
  variable: '--font-tajawal',
});

export const metadata: Metadata = {
  title: 'ConanStore Reader — قارئ الدليل المحمي',
  description: 'منصة القراءة المحمية لدليل المنتجات الرقمية من ConanStore',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={tajawal.variable}>
      <body className="bg-[#070B19] text-slate-100 font-tajawal antialiased selection:bg-transparent">
        {children}
      </body>
    </html>
  );
}
