# ConanStore Protected E-book Reader (`dawra-digital`)

تطبيق ويب خفيف ومحمي لقراءة الدليل الرقمي بمفتاح تفعيل (**1 Key = 1 Device**) مع:
- **تعريف قوي للأجهزة:** `@fingerprintjs/fingerprintjs` + توقيع `httpOnly` cookie (`cs_device_token`) + `User-Agent`.
- **قارئ Canvas محمي:** لا يُرسل ملف الـ PDF الخام برابط عام أبداً؛ تُعرض الصفحات على `<canvas>` مع **علامة مائية شخصية مطبوعة داخل بكسلات الصورة** (الاسم + الهاتف + المفتاح + التاريخ).
- **حماية إضافية:** تعطيل الطباعة (`@media print`)، النسخ، الزر الأيمن، `Ctrl+S/P/C/U/F12`، وإخفاء المحتوى تلقائياً عند تغيير النافذة أو فقدان التركيز.
- **لوحة `/admin` كاملة:** توليد مفاتيح، نسخ رسالة التسليم للزبون، قبول/رفض طلبات تغيير الجهاز، فك ارتباط الجهاز، إيقاف المفتاح، ورفع إصدارات PDF الجديدة داخل Supabase Private Storage.

## خطوات التشغيل والنشر (3 دقائق فقط)

### 1. Supabase
1. افتح مشروعك في [Supabase](https://supabase.com) ← **SQL Editor**.
2. الصق محتوى [`supabase/schema.sql`](./supabase/schema.sql) واضغط **Run**.
3. من **Settings → API** انسخ:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`

### 2. GitHub
من مجلد `dawra-digital`:
```bash
git init
git add .
git commit -m "Initial ConanStore protected reader"
git branch -M main
git remote add origin https://github.com/aymentigui/dawra-digital.git
git push -u origin main
```

### 3. Vercel
1. استورد الريبو `aymentigui/dawra-digital` في [Vercel](https://vercel.com).
2. أضف المتغيرات في **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_BOOK_BUCKET=books`
   - `ADMIN_PASSWORD` (كلمة مرور قوية للوحة `/admin`)
   - `SESSION_SECRET` (نص عشوائي طويل)
   - `NEXT_PUBLIC_APP_URL` (رابط Vercel تاعك)
3. اضغط **Deploy**.
4. افتح `/admin` ← ارفع `DZ_Digital_Products_Guide_2026.pdf` ← ولّد أول مفتاح وجرّبه!
