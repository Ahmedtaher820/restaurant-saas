# تشغيل المشروع محلياً وعرضه لعميل كافيه

دليل سريع لـ Ahmed: تنزيل، تشغيل، وتجربة أمام عميل غداً. هذا **عرض محلي / ديمو** — مش نشر إنتاج كامل (شوف `PRODUCTION.md`).

## 1) المتطلبات على جهازك

- Node.js 22+
- pnpm 9+
- Docker Desktop (لـ PostgreSQL)
- Git

## 2) تنزيل الكود (Windows — مسارك `A:\Projects`)

PowerShell:

```powershell
cd A:\Projects
git clone https://origin.cursor.com/git/ahmed-taher/mashawirk-booking-platform.git
cd mashawirk-booking-platform
git checkout cursor/restaurant-saas-menu-category-ux-45ac
```

أو بعد دمج الـ PRs على `main`:

```powershell
git checkout main
git pull
```

## 3) إعداد البيئة

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp packages/prisma/.env.example packages/prisma/.env
```

تأكد إن `AUTH_COOKIE_PATH_PREFIX=/backend` في `backend/.env` (مهم للـ web BFF).

## 4) تثبيت وتشغيل قاعدة البيانات

```bash
pnpm install
docker compose up -d
pnpm db:generate
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
```

حسابات الديمو بعد الـ seed / الداتا المحلية:

| الدور | الإيميل | الباسورد |
| --- | --- | --- |
| Super admin | `admin@example.com` | `ChangeMeNow!123` |
| Owner (مقهى تجريبي) | `owner@demo-cafe.test` | `OwnerPass123!` |

لو `owner@demo-cafe.test` مش موجود عندك: ادخل كـ super admin → أنشئ مطعم + مالك من لوحة المنصة.

## 5) تشغيل المشروع

```bash
pnpm dev
```

- Web: http://localhost:3000/ar  
- Login: http://localhost:3000/ar/login  
- API health: http://localhost:3001/api/v1/health  

## 6) تجهيز عرض الكافيه (قبل ما تروح)

1. ادخل `owner@demo-cafe.test` → **الطاولات وQR** → أنشئ ترابيزة → **Regenerate QR**.
2. اطبع / افتح لينك الـ QR على موبايلك (أو صورة QR).
3. جهّز المنيو (منتجات ظاهرة ومتاحة).
4. افتح على لابتوبك: **الطلبات** `/ar/admin/orders` وخليه مفتوح وقت العرض.
5. على موبايل العميل: سكان QR → اختار أصناف → Place order → صفحة التتبع تظهر رقم الترابيزة.
6. على اللابتوب: الأوردر يظهر مع **كود الترابيزة** → Accept → Preparing → Ready.
7. إلغاء العميل: وهو `PENDING` يقدر يلغى من صفحة التتبع ويعيد الطلب. بعد Accept لازم الموظف يلغي من الأدمن.

## 7) إظهار السيستم للعميل على أرض الواقع (بدون سيرفر إنتاج)

أبسط مسار غداً:

1. شغّل اللابتوب على نفس شبكة الواي فاي بتاعة المكان (أو hotspot من موبايلك).
2. اعرف IP الجهاز: مثلاً `ipconfig` / `ifconfig` → مثل `192.168.1.20`.
3. في `.env` و `backend/.env` خلّي:
   - `CORS_ORIGINS=http://192.168.1.20:3000`
   - `PUBLIC_APP_URL=http://192.168.1.20:3000`
   - `MEDIA_PUBLIC_BASE_URL=http://192.168.1.20:3001/api/v1`
4. أعد تشغيل `pnpm dev`.
5. افتح من موبايل العميل: `http://192.168.1.20:3000/ar`.
6. أعد توليد QR بعد تغيير `PUBLIC_APP_URL` عشان اللينكات تبقى صح.

بديل أقوى لو الشبكة مقفولة: `cloudflared tunnel` أو `ngrok http 3000` ووجّه الـ API كمان (أعقد شوية — استخدم LAN أولاً).

## 8) إيه اللي مش جاهز للبيع كـ SaaS إنتاج

- أسرار حقيقية، HTTPS، نسخ احتياطي، مراقبة، دومين.
- راجع `docs/PRODUCTION.md` و `docs/DEPLOY.md` قبل أي نشر عام.

## 9) سيناريو التعديل/الإلغاء (منتج)

| الحالة | العميل يعمل إيه |
| --- | --- |
| الطلب `PENDING` | إلغاء من صفحة التتبع → سكان QR → طلب جديد |
| بعد `ACCEPTED` | يكلّم الموظف؛ الموظف يغيّر الحالة من لوحة الطلبات |
| تعديل أصناف بعد الإرسال | مش مدعوم كـ edit مباشر — إلغاء (لو PENDING) وإعادة طلب |
