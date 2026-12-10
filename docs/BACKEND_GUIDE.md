# دليل الـ Backend لمبتدئين — Restaurant SaaS

هذا الدليل مكتوب لشخص **ما يعرفش حاجة عن الـ Backend**.  
هشرح كل حاجة ببساطة، مع تشبيه من الحياة اليومية، وهسيب المصطلحات التقنية بالإنجليزي بين أقواس.

> **مهم:** الدليل ده مبني على الكود الفعلي في الريبو. لو حصل تعارض، الكود هو المصدر الصحيح.

---

## فهرس سريع

1. [تشبيه المطعم كله](#1-تشبيه-المطعم-كله--architecture)
2. [الهيكل العام (Frontend vs API vs Database vs Realtime)](#2-الهيكل-العام)
3. [قاعدة البيانات](#3-قاعدة-البيانات-postgresql--prisma)
4. [التسجيل والصلاحيات (Auth & Roles)](#4-التسجيل-والصلاحيات-auth--roles)
5. [كل الـ API Endpoints](#5-كل-الـ-api-endpoints)
6. [Socket.IO — الطلبات اللحظية](#6-socketio--الطلبات-اللحظية)
7. [التحقق من البيانات (Validation)](#7-التحقق-من-البيانات-validation)
8. [متغيرات البيئة (Environment Variables)](#8-متغيرات-البيئة-environment-variables)
9. [طريقة النشر (Deploy)](#9-طريقة-النشر-deploy)
10. [حل المشاكل (Troubleshooting)](#10-حل-المشاكل-troubleshooting)
11. [قاموس المصطلحات](#11-قاموس-المصطلحات-glossary)

---

## 1. تشبيه المطعم كله — Architecture

تخيّل سلسلة مطاعم:

| الجزء | التشبيه | في المشروع |
|-------|---------|------------|
| **Frontend** (الواجهة) | قاعة المطعم + المنيو الورقي اللي العميل يشوفه | تطبيق Next.js في مجلد `frontend/` |
| **API / Backend** (الخادم) | المطبخ والمدير اللي يستقبل الطلبات ويطبّق القواعد | NestJS في مجلد `backend/` |
| **Database** (قاعدة البيانات) | الدفتر الكبير اللي فيه كل الأكل والطاولات والطلبات | PostgreSQL + Prisma في `packages/prisma/` |
| **Socket.IO** (البث اللحظي) | جرس المطبخ اللي يرن فورًا لما طلب جديد يوصل | بوابة في `backend/src/modules/orders/orders.gateway.ts` |
| **Shared** (المشترك) | الوصفات الموحدة عشان المطبخ والصالة يتكلموا بنفس اللغة | Zod schemas في `packages/shared/` |

**ليش مفصولين؟**  
عشان العميل ما يشوفش أسرار المطعم (كلمات السر، الأسعار الحقيقية قبل الحساب، صلاحيات الموظفين). الواجهة تعرض، والـ API يقرر، وقاعدة البيانات تحفظ.

---

## 2. الهيكل العام

### 2.1 Frontend — Next.js

- **إيه هو؟** الصفحة اللي بتفتحها في المتصفح (قائمة العميل، لوحة الأدمن، سوبر أدمن).
- **ليش؟** عشان واجهة سريعة ومتعددة اللغات (عربي/إنجليزي).
- **فين؟** `frontend/`
- **مثال:** العميل يفتح `/ar/r/demo-cafe` ويشوف المنيو. المتصفح ينادي الـ API عبر المسار `/backend/...` (الـ Frontend بيعمل proxy داخلي).

### 2.2 API — NestJS

- **إيه هو؟** خادم يستقبل طلبات HTTP ويرجع JSON.
- **ليش؟** مكان واحد لتطبيق القواعد: مين يقدر يعدّل المنيو؟ إزاي نحسب السعر؟ إزاي نغيّر حالة الطلب؟
- **فين؟** `backend/src/`
- **مثال:** `GET http://localhost:3001/api/v1/health` → `{ "status": "ok", ... }`

كل مسارات الـ API تبدأ بـ: **`/api/v1`**  
وثائق Swagger (لو مفعّلة): **`/api/docs`**

### 2.3 Database — PostgreSQL

- **إيه هو؟** مخزن منظم للبيانات (جداول وعلاقات).
- **ليش؟** عشان الطلبات والأعضاء والصور ما تتبخرش لما السيرفر يعيد التشغيل.
- **فين الاتصال؟** عبر Prisma: `packages/prisma/prisma/schema.prisma`
- **مثال محلي:**  
  `postgresql://restaurant:restaurant@localhost:5432/restaurant_saas?schema=public`

### 2.4 Realtime — Socket.IO

- **إيه هو؟** قناة مفتوحة بين السيرفر والمتصفح بدون ما المتصفح يسأل كل ثانية.
- **ليش؟** لوحة الطلبات الحية عند الموظفين.
- **فين؟** namespace اسمها `/orders`، والمسار التقني `/socket.io`
- **مثال:** السيرفر يبعت حدث `order.event` لما طلب جديد يتسجل.

### 2.5 مسار الطلب من العميل (Journey)

```text
1) العميل يمسح QR → POST /api/v1/public/qr/validate
2) يشوف المنيو → GET /api/v1/public/restaurants/:slug/menu
3) يطلب أكل → POST /api/v1/public/orders  (+ cookie order_session)
4) يتابع الحالة → GET /api/v1/public/orders/track/:trackingToken
5) موظف المطعم يشوف التحديث فورًا عبر Socket.IO (order.event)
```

---

## 3. قاعدة البيانات (PostgreSQL + Prisma)

### 3.1 PostgreSQL

- **إيه هو؟** قاعدة بيانات علائقية (زي إكسل متقدم فيه علاقات بين الجداول).
- **ليش؟** موثوقة، تدعم معاملات (transactions)، ومناسبة للطلبات والمدفوعات لاحقًا.
- **فين؟** محليًا عبر Docker Compose؛ في الإنتاج عبر Railway/Render/Supabase.
- **مثال تشغيل محلي:** `docker compose up -d`

### 3.2 ORM — Prisma

- **إيه هو؟** طبقة وسيطة تكتب الجداول بالكود TypeScript بدل SQL يدوي في كل مكان.
- **ليش؟** أقل أخطاء، أنواع واضحة، وmigrations منظّمة.
- **فين؟**
  - السكيمة: `packages/prisma/prisma/schema.prisma`
  - الكلاينت المولَّد: `packages/prisma/src/generated/client`
  - المايجريشنز: `packages/prisma/prisma/migrations/`
  - الـ seed: `packages/prisma/prisma/seed.ts`
- **مثال أوامر:**

```bash
pnpm db:generate          # توليد الكلاينت من السكيمة
pnpm db:migrate:deploy    # تطبيق المايجريشنز على قاعدة البيانات
pnpm --filter @restaurant-saas/prisma seed
```

### 3.3 الجداول / الكيانات (Entities) باختصار

كل جدول = دفتر. أهم الدفاتر:

| الجدول (Table) | المعنى البسيط |
|----------------|---------------|
| `users` | حسابات الدخول (أدمن / موظف / مالك) |
| `auth_sessions` | جلسات الـ refresh token (مش بنخزن التوكن نفسه، بنخزن الـ hash) |
| `restaurants` | بيانات المطعم (اسم، عملة، منطقة زمنية، شعار…) |
| `restaurant_members` | مين عضو في أنهي مطعم وبأي دور |
| `subscription_plans` / `subscriptions` | خطط الاشتراك وربط المطعم بخطة |
| `feature_definitions` / `plan_features` / `restaurant_feature_overrides` | الميزات (عروض، استيراد منيو…) |
| `categories` / `products` | أقسام المنيو والأصناف |
| `media_assets` | صور اللوجو/المنتجات/ملفات الاستيراد |
| `menu_imports` + جداول الـ draft/jobs | جلسات استيراد المنيو بالذكاء الاصطناعي |
| `dining_tables` / `qr_tokens` | الترابيزات ورموز QR الآمنة |
| `offers` / `offer_products` | العروض والكمبو |
| `orders` / `order_items` / `order_status_events` | الطلبات وتفاصيلها وتاريخ الحالات |
| `audit_logs` | سجل تدقيق (مين عمل إيه) |
| `idempotency_keys` | منع تكرار نفس طلب الشراء بالغلط |

### 3.4 Migrations

- **إيه هي؟** ملفات SQL مرتبة تقول: «عدّل قاعدة البيانات خطوة بخطوة».
- **ليش؟** عشان كل بيئة (محلي/ستيجينج/إنتاج) توصل لنفس الشكل.
- **فين؟** `packages/prisma/prisma/migrations/`
- **مثال:** مجلد `20261201104811_init` فيه الإنشاء الأول للجداول.

> في الإنتاج: طبّق migrations للأمام فقط. متتعملش down-migrate أوتوماتيك.

### 3.5 Seeding (تعبئة أولية)

- **إيه هو؟** سكربت يحط بيانات بدء تشغيل (مش مطاعم كاملة).
- **ليش؟** عشان تقدر تدخل النظام أول مرة.
- **فين؟** `packages/prisma/prisma/seed.ts`
- **بيعمل إيه؟**
  1. مستخدم `SUPER_ADMIN` (من env أو القيم الافتراضية)
  2. ميزات: `QR_ORDERING`, `OFFERS`, `MENU_IMPORT`, `REALTIME_ORDERS`
  3. خطط: `STARTER` / `GROWTH` / `ENTERPRISE`
- **مثال دخول محلي بعد الـ seed:**

| الدور | الإيميل | الباسورد |
|-------|---------|----------|
| Super admin | `admin@example.com` | `ChangeMeNow!123` |

> غيّر الباسورد فورًا بعد أي ديمو. متستخدمش الباسورد الافتراضي في الإنتاج.

---

## 4. التسجيل والصلاحيات (Auth & Roles)

### 4.1 الفكرة العامة

- **إيه هو Auth؟** إثبات إنك أنت (تسجيل دخول).
- **إيه هو Roles؟** صلاحياتك بعد ما تدخل (مالك؟ موظف؟ سوبر أدمن؟).
- **ليش؟** عشان موظف المطبخ ما يمسحش مطعم تاني، والعميل ما يقدرش يعدّل الأسعار.
- **فين؟** `backend/src/modules/auth/` + حراس (guards) في `backend/src/modules/auth/guards/` و `tenancy/` و `platform/`

### 4.2 الكوكيز (Cookies) — زي بطاقة الدخول

| الكوكي | معنى بسيط | httpOnly؟ |
|--------|-----------|-----------|
| `access_token` | بطاقة قصيرة العمر (JWT) | نعم |
| `refresh_token` | بطاقة أطول لتجديد الدخول | نعم |
| `csrf_token` | رمز حماية ضد هجمات النماذج المزيفة | لا (المتصفح يقرأه ويرسله في الهيدر) |
| `order_session` | جلسة العميل بعد مسح QR | نعم |

هيدر مهم للعمليات اللي بتغيّر بيانات: `X-CSRF-Token` لازم يطابق كوكي `csrf_token`.

بديل للـ access cookie: هيدر `Authorization: Bearer <jwt>`.

### 4.3 تدفق الدخول (ببساطة)

```text
GET  /api/v1/auth/csrf     → خد csrfToken
POST /api/v1/auth/login    → إيميل + باسورد → كوكيز access/refresh
GET  /api/v1/auth/me       → مين أنا؟
POST /api/v1/auth/refresh  → جدّد الجلسة
POST /api/v1/auth/logout   → اخرج وامسح الكوكيز
```

كلمات السر تتشفر بـ **Argon2id**.  
الـ refresh token نفسه ما بيتخزنش في الداتابيز — بيتخزن **hash** فقط في جدول `auth_sessions`.

### 4.4 أدوار المستخدم (UserRole)

| الدور | التشبيه | يقدر يعمل إيه تقريبًا |
|-------|---------|------------------------|
| `SUPER_ADMIN` | مالك السلسلة كلها | كل حاجة على المنصة + أي مطعم |
| `PLATFORM_SUPPORT` | دعم فني للمنصة | مطاعم وخطط وميزات؛ **مش** إدارة مستخدمي المنصة |
| `RESTAURANT_OWNER` | صاحب المطعم | إعدادات، أعضاء، منيو، طاولات، عروض، طلبات |
| `RESTAURANT_MANAGER` | مدير وردية | شبه المالك؛ **مش** يحذف أعضاء |
| `RESTAURANT_STAFF` | نادل/مطبخ | يشوف ويغيّر حالة الطلب؛ تعديلات الإدارة محدودة |

### 4.5 أدوار العضوية داخل المطعم (MemberRole)

| الدور | يقابل غالبًا |
|-------|--------------|
| `OWNER` | `RESTAURANT_OWNER` |
| `MANAGER` | `RESTAURANT_MANAGER` |
| `STAFF` | `RESTAURANT_STAFF` |

تحديد المطعم الحالي للأدمن: من الـ JWT أو هيدر `X-Restaurant-Id` أو باراميتر في الرابط.  
**ملاحظة:** حقل `restaurantId` جوه الـ body مش بيتوثق منه — ده عشان الأمان.

### 4.6 الحراس (Guards) بالترتيب

زي بوابات متعددة قبل ما تدخل المطبخ:

1. `ThrottlerGuard` — يمنع السبام
2. `JwtAuthGuard` — لازم تكون مسجّل (إلا لو المسار `@Public()`)
3. `RolesGuard` — دورك مسموح؟
4. `TenantGuard` — تابع للمطعم ده؟
5. `FeatureFlagGuard` — الخطة فيها الميزة دي؟
6. `CsrfGuard` — حماية CSRF للطلبات اللي بتغيّر بيانات

---

## 5. كل الـ API Endpoints

**قواعد عامة:**

- البادئة: `/api/v1`
- من الواجهة غالبًا توصل عبر `/backend/...` (الـ Next.js بيعيد التوجيه للـ API)
- أي طلب يغيّر بيانات (POST/PATCH/PUT/DELETE) يحتاج CSRF **إلا** استثناءات قليلة مذكورة تحت
- الأسعار تتحسب على السيرفر — العميل ما يفرضش السعر

**مفتاح «مين يقدر ينادي»:**

| الرمز | المعنى |
|-------|--------|
| Public | بدون تسجيل دخول |
| JWT | أي مستخدم مسجّل |
| Platform | `SUPER_ADMIN` أو `PLATFORM_SUPPORT` |
| Super only | `SUPER_ADMIN` فقط |
| View | عضو مطعم OWNER/MANAGER/STAFF |
| Manage | عضو OWNER/MANAGER |
| Owner | OWNER فقط |
| +OFFERS | لازم ميزة العروض مفعّلة في الخطة |

### 5.1 Health

#### `GET /api/v1/health`

- **يعمل إيه؟** فحص حياة السيرفر وقاعدة البيانات.
- **مين؟** Public
- **مثال رد:** `{ "status": "ok", "checks": { "database": "up" } }`

### 5.2 Auth

#### `GET /api/v1/auth/csrf`

- **يعمل إيه؟** يديك رمز CSRF ويحط الكوكي.
- **مين؟** Public
- **مثال رد:** `{ "csrfToken": "..." }`

#### `POST /api/v1/auth/login`

- **يعمل إيه؟** تسجيل دخول بالإيميل والباسورد.
- **مين؟** Public (+ CSRF)
- **مثال طلب:** `{ "email": "admin@example.com", "password": "ChangeMeNow!123" }`
- **مثال رد:** `{ "user": { "id", "email", "fullName", "role", "restaurantId" }, "csrfToken" }`

#### `POST /api/v1/auth/refresh`

- **يعمل إيه؟** يجدّد بطاقة الدخول من كوكي الـ refresh.
- **مين؟** Public (+ CSRF + كوكي refresh)
- **مثال رد:** نفس شكل جلسة اللوجين

#### `POST /api/v1/auth/logout`

- **يعمل إيه؟** يلغي الجلسة ويمسح الكوكيز.
- **مين؟** Public (+ CSRF)
- **مثال رد:** `204` فاضي

#### `GET /api/v1/auth/me`

- **يعمل إيه؟** يرجع بيانات المستخدم الحالي.
- **مين؟** JWT
- **مثال رد:** `{ "id", "email", "fullName", "role", "restaurantId" }`

#### `POST /api/v1/auth/switch-restaurant`

- **يعمل إيه؟** يبدّل المطعم النشط لو عندك عضوية في أكتر من مطعم.
- **مين؟** JWT (+ CSRF)
- **مثال طلب:** `{ "restaurantId": "<uuid>" }`

### 5.3 Platform — المطاعم

مسار الأساس: `/api/v1/platform/restaurants` — **Platform**

#### `POST /api/v1/platform/restaurants`

- إنشاء مطعم + مالك.
- **طلب:** `{ "slug": "demo-cafe", "nameI18n": { "ar": "مقهى تجريبي", "en": "Demo Cafe" }, "timezone": "Africa/Cairo", "currency": "AED", "owner": { "email": "...", "fullName": "...", "password": "..." } }`

#### `GET /api/v1/platform/restaurants`

- قائمة كل المطاعم.

#### `GET /api/v1/platform/restaurants/:restaurantId`

- مطعم واحد.

#### `PATCH /api/v1/platform/restaurants/:restaurantId`

- تعديل بيانات المطعم.

#### `DELETE /api/v1/platform/restaurants/:restaurantId`

- حذف ناعم (soft delete) → `204`

#### `GET /api/v1/platform/restaurants/:restaurantId/members`

- أعضاء المطعم.

#### `POST /api/v1/platform/restaurants/:restaurantId/members`

- إضافة عضو: `{ "email", "fullName", "password?", "memberRole?" }`

#### `PATCH /api/v1/platform/restaurants/:restaurantId/members/:memberId`

- تغيير دور العضو: `{ "memberRole": "MANAGER" }`

#### `DELETE /api/v1/platform/restaurants/:restaurantId/members/:memberId`

- إزالة عضو → `204`

#### `POST /api/v1/platform/restaurants/:restaurantId/activation`

- تفعيل/إيقاف المطعم: `{ "isActive": true }`

### 5.4 Platform — الخطط والميزات

#### `GET /api/v1/platform/plans` — قائمة الخطط  
#### `POST /api/v1/platform/plans` — إنشاء خطة  
#### `PATCH /api/v1/platform/plans/:planId` — تعديل خطة  
#### `GET /api/v1/platform/features` — قائمة تعريفات الميزات  
#### `GET /api/v1/platform/restaurants/:restaurantId/subscription` — اشتراك المطعم  
#### `POST /api/v1/platform/restaurants/:restaurantId/subscription` — تعيين خطة: `{ "planId", "status?", "startsAt?", "endsAt?" }`  
#### `POST /api/v1/platform/restaurants/:restaurantId/features` — تجاوزات ميزات: `{ "overrides": [{ "featureCode": "OFFERS", "enabled": true }] }`

كلها **Platform**.

### 5.5 Platform — مستخدمو المنصة

مسار: `/api/v1/platform/users` — **Super only**

#### `GET /api/v1/platform/users` — قائمة  
#### `POST /api/v1/platform/users` — إنشاء: `{ "email", "fullName", "password", "role": "PLATFORM_SUPPORT" }`  
#### `PATCH /api/v1/platform/users/:userId` — تعديل/تعطيل

### 5.6 Admin — المطعم الحالي

مسار الأساس: `/api/v1/admin/...`

#### `GET /api/v1/admin/dashboard/overview` — نظرة عامة للداشبورد (**View**)  
#### `GET /api/v1/admin/restaurant` — بيانات المطعم النشط (**View**)  
#### `PATCH /api/v1/admin/restaurant` — تعديل (**Manage**)  
#### `PATCH /api/v1/admin/restaurant/branding` — ألوان الهوية: `{ "primaryColor", "secondaryColor", "accentColor" }` (**Manage**)  
#### `PATCH /api/v1/admin/restaurant/locales` — اللغات: `{ "defaultLocale": "ar", "enabledLocales": ["ar","en"] }` (**Manage**)  
#### `POST /api/v1/admin/restaurant/logo` — ربط شعار: `{ "mediaAssetId" }` (**Manage**)  
#### `POST /api/v1/admin/restaurant/cover` — ربط غلاف (**Manage**)  
#### `GET /api/v1/admin/restaurant/members` — الأعضاء (**View**)  
#### `POST /api/v1/admin/restaurant/members` — إضافة عضو (**Manage**)  
#### `PATCH /api/v1/admin/restaurant/members/:memberId` — دور العضو (**Manage**)  
#### `DELETE /api/v1/admin/restaurant/members/:memberId` — حذف عضو (**Owner** فقط)

### 5.7 Admin — الوسائط (Media)

#### `POST /api/v1/admin/media/presign` (**Manage**)

- يطلب رابط رفع موقّع.
- **طلب:** `{ "purpose": "PRODUCT", "mimeType": "image/jpeg", "byteSize": 120000 }`
- **رد:** `{ "uploadUrl", "method", "objectKey", "publicUrl", ... }`

#### `POST /api/v1/admin/media/confirm` (**Manage**)

- يؤكد إن الملف اترفع ويتسجل في الداتابيز.
- **طلب:** `{ "objectKey", "purpose", "mimeType", "byteSize" }`

#### `PUT /api/v1/media/local-upload?token=...` (**Public** + بدون CSRF)

- رفع فعلي للبايتات في وضع التخزين المحلي (بديل R2 للتطوير).

#### `GET /api/v1/public/media/restaurants/:restaurantId/:purpose/:fileName` (**Public**)

- تحميل/عرض صورة مؤكدة من التخزين المحلي.

### 5.8 Admin — الأقسام (Categories)

#### `GET /api/v1/admin/categories` — قائمة (**View**)  
#### `POST /api/v1/admin/categories` — إنشاء: `{ "nameI18n": { "ar": "مشروبات", "en": "Drinks" } }` (**Manage**)  
#### `PUT /api/v1/admin/categories/reorder` — إعادة ترتيب: `{ "orderedIds": ["uuid1","uuid2"] }` (**Manage**)  
#### `PATCH /api/v1/admin/categories/:categoryId` — تعديل (**Manage**)  
#### `DELETE /api/v1/admin/categories/:categoryId` — حذف ناعم (**Manage**) → `204`

### 5.9 Admin — المنتجات (Products)

#### `GET /api/v1/admin/products` — قائمة (اختياري `?categoryId=`) (**View**)  
#### `GET /api/v1/admin/products/:productId` — منتج واحد (**View**)  
#### `POST /api/v1/admin/products` — إنشاء: `{ "categoryId", "nameI18n", "priceAed": 12.5 }` (**Manage**)  
#### `PATCH /api/v1/admin/products/:productId` — تعديل/توفر (**Manage**)  
#### `POST /api/v1/admin/products/:productId/image` — صورة: `{ "mediaAssetId" }` (**Manage**)  
#### `DELETE /api/v1/admin/products/:productId` — حذف ناعم (**Manage**)

> الأسعار داخليًا بالـ **minor units** (فلوس صغيرة): مثلًا 12.50 AED = `1250`.

### 5.10 Public — المنيو

#### `GET /api/v1/public/restaurants/:slug/menu` (**Public**)

- منيو العميل حسب `slug` المطعم.
- **مثال رد مختصر:** `{ "slug": "demo-cafe", "categories": [ { "products": [...] } ], "branding": {...} }`

### 5.11 Admin — استيراد المنيو (Menu Import)

مسار: `/api/v1/admin/menu-imports`

#### `POST /api/v1/admin/menu-imports` — إنشاء جلسة استيراد (**Manage**)  
#### `GET /api/v1/admin/menu-imports` — قائمة الجلسات (**View**)  
#### `GET /api/v1/admin/menu-imports/:importId` — تفاصيل + drafts (**View**)  
#### `POST .../:importId/files/presign` — رابط رفع PDF/صورة (**Manage**)  
#### `POST .../:importId/files/confirm` — تأكيد الملف وتشغيل المعالجة (**Manage**)  
#### `POST .../:importId/retry` — إعادة محاولة الفشل (**Manage**)  
#### `PATCH .../:importId/draft-products/:productId` — تعديل مسودة صنف (**Manage**)  
#### `PATCH .../:importId/draft-categories/:categoryId` — تعديل مسودة قسم (**Manage**)  
#### `POST .../:importId/publish` — نشر المسودات للمينيو الحي: `{ "approvedOnly": true, "publishAsUnavailable": true }` (**Manage**)

### 5.12 Admin — العروض (Offers) — تحتاج ميزة `OFFERS`

#### `GET /api/v1/admin/offers` (**View** +OFFERS)  
#### `GET /api/v1/admin/offers/:offerId` (**View** +OFFERS)  
#### `POST /api/v1/admin/offers` — إنشاء خصم/كمبو (**Manage** +OFFERS)  
#### `PATCH /api/v1/admin/offers/:offerId` (**Manage** +OFFERS)  
#### `POST /api/v1/admin/offers/:offerId/activate` (**Manage** +OFFERS)  
#### `POST /api/v1/admin/offers/:offerId/deactivate` (**Manage** +OFFERS)  
#### `DELETE /api/v1/admin/offers/:offerId` (**Manage** +OFFERS) → `204`

**مثال إنشاء خصم:**

```json
{
  "titleI18n": { "ar": "خصم العشاء", "en": "Dinner deal" },
  "discountType": "PERCENT",
  "discountValue": 10,
  "startsAt": "2026-12-01T00:00:00.000Z",
  "isActive": true
}
```

### 5.13 Admin — الطلبات

#### `GET /api/v1/admin/orders` — قائمة (اختياري `?status=PENDING`) (**View**)  
#### `GET /api/v1/admin/orders/:orderId` — طلب واحد (**View**)  
#### `PATCH /api/v1/admin/orders/:orderId/status` — تغيير الحالة (**View** يشمل STAFF)

**مثال:** `{ "status": "ACCEPTED", "note": "بدأنا التحضير" }`

حالات الطلب (`OrderStatus`):  
`PENDING` → `ACCEPTED` / `REJECTED` → `PREPARING` → `READY` → `COMPLETED`  
وكمان `CANCELLED`.

### 5.14 Public — طلبات العميل

#### `POST /api/v1/public/orders` (**Public** + CSRF + كوكي `order_session`)

- إنشاء طلب من السلة (التسعير على السيرفر).
- **طلب مثال:**

```json
{
  "restaurantSlug": "demo-cafe",
  "lines": [{ "productId": "<uuid>", "quantity": 2 }],
  "notes": "بدون بصل",
  "idempotencyKey": "<uuid-جديد-لكل-محاولة>"
}
```

> `idempotencyKey` في الـ **body** يمنع تكرار نفس الطلب لو الشبكة قطعت والعميل ضغط مرتين.

#### `GET /api/v1/public/orders/track/:trackingToken` (**Public**)

- متابعة الطلب برمز التتبع السري.

#### `POST /api/v1/public/orders/track/:trackingToken/cancel` (**Public** + CSRF)

- إلغاء طلب ما زال `PENDING`.

### 5.15 Admin — الطاولات و QR

#### `GET /api/v1/admin/tables` (**View**)  
#### `POST /api/v1/admin/tables` — إنشاء طاولة + إصدار QR مرة واحدة (**Manage**)  
  - طلب: `{ "code": "T-12", "seats": 4 }`  
  - الرد يشمل `rawToken` و `qrPngDataUrl` (السر يظهر مرة)  
#### `PATCH /api/v1/admin/tables/:tableId` (**Manage**)  
#### `DELETE /api/v1/admin/tables/:tableId` (**Manage**) → يلغي QR كمان  
#### `GET /api/v1/admin/tables/:tableId/qr` — ميتاداتا بدون أسرار (**View**)  
#### `POST /api/v1/admin/tables/:tableId/qr/regenerate` — تدوير QR (**Manage**)  
#### `POST /api/v1/admin/tables/:tableId/qr/revoke` — إلغاء QR (**Manage**)

### 5.16 Public — التحقق من QR

#### `POST /api/v1/public/qr/validate` (**Public** + بدون CSRF)

- بعد مسح الكود: يتحقق من التوكن ويفتح جلسة طلب.
- **طلب:** `{ "token": "<raw-qr-token>" }`
- **رد مثال:** `{ "restaurantSlug", "tableCode", "restaurantId", "tableId", "currency", ... }`  
  + يضبط كوكي `order_session`

### 5.17 ملخص العدد

حوالي **85** مسار HTTP موزعين على 19 controller تحت `backend/src/modules/**`.  
الكود المرجعي لكل مجموعة مذكور في أسماء الملفات زي `auth.controller.ts` و `admin-orders.controller.ts`.

---

## 6. Socket.IO — الطلبات اللحظية

### 6.1 إيه هو؟

قناة حية بين السيرفر ولوحة طلبات المطعم.  
**تشبيه:** بدل ما الموظف يفتح الثلاجة كل دقيقة يشوف فيه طلب جديد ولا لأ، الجرس يرن لوحده.

### 6.2 ليش بنستخدمه؟

عشان الطلبات تظهر فورًا بدون تحديث الصفحة، مع الحفاظ على الأمان (مش بنحط مفاتيح سرية في المتصفح).

### 6.3 فين في الكود؟

| الملف | الدور |
|-------|-------|
| `backend/src/modules/orders/orders.gateway.ts` | بوابة Socket.IO |
| `backend/src/modules/orders/orders.events.ts` | بث داخلي داخل العملية |
| `frontend/lib/orders-realtime.ts` | عميل الواجهة |
| `packages/shared/src/orders.ts` | شكل حدث `OrderRealtimeEvent` |

- Namespace: `/orders`
- Path: `/socket.io`
- الغرفة (room): `restaurant:{restaurantId}:orders`
- متغير التشغيل: `ORDERS_REALTIME_ENABLED` (لو `false` الاتصال بيتقطع فورًا)

### 6.4 الأحداث الموجودة

#### من العميل → السيرفر

| الحدث | الحمولة | ليه؟ |
|-------|---------|------|
| `orders.subscribe` | `{ "restaurantId": "<uuid>" }` | الاشتراك في غرفة طلبات مطعم معيّن بعد التحقق من العضوية |

**رد الـ ack:** `{ "ok": true, "channel": "restaurant:...:orders" }` أو خطأ `UNAUTHORIZED` / `FORBIDDEN`.

#### من السيرفر → العميل

| الحدث | الحمولة | ليه؟ |
|-------|---------|------|
| `order.event` | انظر المثال | إشعار بإنشاء/تحديث طلب |

**مثال حمولة:**

```json
{
  "eventType": "order.created",
  "orderId": "...",
  "restaurantId": "...",
  "status": "PENDING",
  "publicCode": "A12",
  "tableCode": "T-12",
  "totalMinor": 4500,
  "currency": "AED",
  "placedAt": "2026-12-11T00:00:00.000Z"
}
```

`eventType` يكون `order.created` أو `order.updated`.

### 6.5 مين يقدر يشترك؟

أعضاء المطعم (`OWNER` / `MANAGER` / `STAFF`) أو أدوار المنصة (`SUPER_ADMIN` / `PLATFORM_SUPPORT`).  
التوثيق من كوكي `access_token` أو `handshake.auth.token` أو Bearer.

---

## 7. التحقق من البيانات (Validation)

### 7.1 إيه هو؟

فحص إن البيانات الجاية من العميل شكلها صح قبل ما نلمس الداتابيز.  
**تشبيه:** البواب يتأكد إن الطلب مكتوب صح قبل ما يدخله المطبخ.

### 7.2 ليش Zod مش class-validator؟

المشروع اختار **Zod** عشان نفس القواعد تتشارك بين الـ Frontend والـ Backend من حزمة واحدة.

### 7.3 فين؟

| الطبقة | المكان |
|--------|--------|
| السكيمة المشتركة | `packages/shared/src/*.ts` (مثل `orders.ts`, `auth.ts`, `menu.ts`) |
| DTO في Nest | `backend/src/modules/*/dto/*.ts` عبر `createZodDto(...)` |
| الـ pipe العام | `ZodValidationPipe` في `backend/src/app.module.ts` |
| فحص env | `backend/src/config/env.ts` و `frontend/lib/env.ts` |

### 7.4 مثال صغير

لو حاولت تعمل لوجين من غير باسورد، الـ pipe هيرفض الطلب برسالة validation قبل ما نوصل لخدمة الـ Auth.

```ts
// فكرة مبسطة من packages/shared
z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
```

---

## 8. متغيرات البيئة (Environment Variables)

**تشبيه:** مفاتيح الأدراج السرية — كل بيئة (محلي/إنتاج) ليها مفاتيح مختلفة.

انسخ الأمثلة:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 8.1 قاعدة البيانات

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `DATABASE_URL` | رابط Postgres للتطبيق | Docker المحلي | رابط المزود (ممكن pooled) |
| `DIRECT_URL` | رابط مباشر للـ migrate | غالبًا نفس المحلي | رابط مباشر بدون pooler |

### 8.2 تشغيل الـ API

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `API_PORT` | منفذ السيرفر | `3001` | غالبًا من المنصة |
| `API_HOST` | عنوان الربط | `0.0.0.0` | `0.0.0.0` |
| `NODE_ENV` | وضع التشغيل | `development` | `production` |
| `CORS_ORIGINS` | المواقع المسموح تتكلم مع الـ API | `http://localhost:3000` | رابط Vercel بالظبط |
| `SWAGGER_ENABLED` | تفعيل `/api/docs` | `true` | غالبًا `false` |

### 8.3 الأمان والكوكيز

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `JWT_ACCESS_SECRET` | سر توقيع الـ JWT (≥32 حرف) | قيمة تطوير | عشوائي قوي وفريد |
| `JWT_ACCESS_TTL_SECONDS` | عمر access token | `900` | `900` أو أقل |
| `REFRESH_TOKEN_TTL_SECONDS` | عمر refresh | `604800` (7 أيام) | حسب السياسة |
| `COOKIE_SECURE` | الكوكي على HTTPS فقط؟ | `false` | `true` (يتفرض في production) |
| `COOKIE_SAME_SITE` | سياسة SameSite | `lax` | `lax` عادة |
| `AUTH_COOKIE_PATH_PREFIX` | بادئة مسار كوكي الـ refresh | `/backend` | `/backend` خلف الـ rewrite |
| `QR_PEPPER` | ملح سري لتشفير/تجزئة QR (≥32) | قيمة تطوير | عشوائي قوي |
| `ORDER_SESSION_TTL_SECONDS` | عمر جلسة العميل بعد QR | `14400` | حسب السياسة |

### 8.4 الروابط العامة والوسائط

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `PUBLIC_APP_URL` | رابط الواجهة لروابط QR | `http://localhost:3000` | رابط Vercel |
| `QR_DEFAULT_LOCALE` | لغة افتراضية للـ QR | `ar` | `ar` أو `en` |
| `QR_TOKEN_TTL_DAYS` | انتهاء اختياري لتوكن QR | غير محدد | اختياري |
| `MEDIA_STORAGE` | `local` أو `r2` | `local` | `r2` مفضّل |
| `MEDIA_LOCAL_DIR` | مجلد التخزين المحلي | `.data/media` | — |
| `MEDIA_PUBLIC_BASE_URL` | أساس روابط الصور العامة | `http://localhost:3000/backend` | `https://…vercel.app/backend` |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` / `R2_PUBLIC_BASE_URL` / `R2_ENDPOINT` | إعداد Cloudflare R2 | فاضي | املأه لو `MEDIA_STORAGE=r2` |

### 8.5 الطلبات الحية واستيراد المنيو

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `ORDERS_REALTIME_ENABLED` | تشغيل Socket.IO للطلبات | `true` | `true` إلا لو عايز توقفه |
| `MENU_IMPORT_ENABLED` | تفعيل مستورد المنيو | `true` | حسب الحاجة |
| `MENU_IMPORT_PROVIDER` | `stub` أو `openai` | `stub` | `openai` عند التشغيل الحقيقي |
| `OPENAI_API_KEY` | مفتاح OpenAI | فاضي | من مدير أسرار |
| `OPENAI_MENU_MODEL` | موديل الرؤية | `gpt-4o` | حسب الاختيار |
| `MENU_IMPORT_MAX_FILES_PER_IMPORT` | حد الملفات | `20` | اضبطه |
| `MENU_IMPORT_MAX_FILE_BYTES` | حجم الملف | `20971520` | اضبطه |
| `MENU_IMPORT_MAX_PAGES_PER_FILE` | صفحات/ملف | `30` | اضبطه |
| `MENU_IMPORT_MAX_PAGES_PER_DAY` | حصة يومية | `200` | اضبطه |
| `MENU_IMPORT_MAX_CONCURRENT_JOBS` | توازي العمال | `2` | اضبطه |
| `MENU_IMPORT_WORKER_POLL_MS` | فترة الاستطلاع | `2000` | اضبطه |
| `MENU_IMPORT_IMAGE_CONFIDENCE_MIN` | ثقة ربط الصورة | `0.72` | اضبطه |

### 8.6 الـ Seed

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `SEED_SUPERADMIN_EMAIL` | إيميل الأدمن الأولي | `admin@example.com` | متستخدمش الافتراضي |
| `SEED_SUPERADMIN_PASSWORD` | باسورد الأدمن الأولي | `ChangeMeNow!123` | متستخدمش الافتراضي أبدًا |

### 8.7 Frontend

| المتغير | إيه هو؟ | محلي | إنتاج |
|---------|---------|------|--------|
| `NEXT_PUBLIC_API_BASE_URL` | بادئة استدعاءات المتصفح | `/backend` | `/backend` |
| `NEXT_PUBLIC_APP_URL` | رابط الموقع العلني | `http://localhost:3000` | رابط Vercel |
| `NEXT_PUBLIC_WS_URL` | أصل Socket.IO اختياري | غالبًا فاضي (proxy) | فاضي أو أصل الـ API |
| `API_INTERNAL_URL` | هدف الـ rewrite من السيرفر | `http://127.0.0.1:3001` | `https://….up.railway.app` **بدون** `/api/v1` |
| `JWT_ACCESS_SECRET` | نفس سر الـ API لفحص الـ middleware | نفس الـ backend | **نفس** قيمة الـ API بالظبط |

> أي متغير يبدأ بـ `NEXT_PUBLIC_` يظهر للمتصفح — متتحطش فيه أسرار.

---

## 9. طريقة النشر (Deploy)

الريبو **واحد** (monorepo). متفصلش الفرونت عن الباك دلوقتي.

**الترتيب الصحيح (مهم):** Backend + Postgres أولًا → بعدين Vercel → بعدين تحديث CORS برابط الفرونت النهائي.

الملف `frontend/vercel.json` موجود ومطلوب للـ monorepo: يثبت من جذر الريبو ويبني `shared` ثم الفرونت.

### الخطوة 1 — ارفع الكود على GitHub

ادفع `main` إلى `Ahmedtaher820/restaurant-saas`.

### الخطوة 2 — Backend + Database على Railway (نقرة بنقرة)

1. افتح [railway.app](https://railway.app) وسجّل دخول.  
2. **New Project** → **Deploy from GitHub** → اختار `restaurant-saas`.  
3. تأكد إن البناء Docker عبر `backend/Dockerfile` (ملف `railway.toml` جاهز؛ سياق البناء = جذر الريبو).  
4. **Add Postgres** / Database plugin.  
5. في Variables للصق القيم دي بالظبط (بدّل الـ placeholders):

| Key | القيمة اللي تدخلها |
| --- | --- |
| `DATABASE_URL` | رابط Postgres من Railway |
| `DIRECT_URL` | غالبًا نفس `DATABASE_URL` |
| `JWT_ACCESS_SECRET` | نص عشوائي ≥ 32 حرف (احفظه — هتستخدمه في Vercel) |
| `QR_PEPPER` | نص عشوائي تاني ≥ 32 حرف |
| `CORS_ORIGINS` | `https://YOUR-FRONTEND.vercel.app` (حدّثه بعد ما Vercel يديك اللينك) |
| `PUBLIC_APP_URL` | نفس رابط Vercel |
| `AUTH_COOKIE_PATH_PREFIX` | `/backend` |
| `COOKIE_SECURE` | `true` |
| `NODE_ENV` | `production` |
| `MEDIA_PUBLIC_BASE_URL` | `https://YOUR-FRONTEND.vercel.app/backend` |
| `ORDERS_REALTIME_ENABLED` | `true` |

6. بعد أول Deploy، افتح **Shell** (أو one-off) وشغّل:

```bash
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
```

7. انسخ أصل الـ API العام زي `https://xxx.up.railway.app` (**من غير** `/api/v1`).  
8. اختبر: `GET https://xxx.up.railway.app/api/v1/health`

**بديل Render:** استخدم `render.yaml` (نفس الـ Dockerfile + Postgres) وحط نفس الأسرار في لوحة Render.

### الخطوة 3 — Frontend على Vercel (نقرة بنقرة)

1. افتح [vercel.com](https://vercel.com) → **Add New…** → **Project**.  
2. Import الريبو `Ahmedtaher820/restaurant-saas`.  
3. جنب **Root Directory** اضغط Edit → اكتب **`frontend`** → Continue.  
4. Framework Preset: **Next.js** (تلقائي).  
   `frontend/vercel.json` يضبط:
   - Install: `cd .. && pnpm install --frozen-lockfile`
   - Build: يبني `@restaurant-saas/shared` ثم `@restaurant-saas/frontend`
5. **Environment Variables** (Production و Preview):

| Name | Value بالظبط |
| --- | --- |
| `API_INTERNAL_URL` | `https://xxx.up.railway.app` (أصل Railway فقط — **متزودش** `/api/v1`) |
| `NEXT_PUBLIC_API_BASE_URL` | `/backend` |
| `NEXT_PUBLIC_APP_URL` | `https://YOUR-APP.vercel.app` (أو الدومين بتاعك) |
| `NEXT_PUBLIC_WS_URL` | سيبه **فاضي / مش مضبوط** (المتصفح يستخدم `/socket.io` عبر الـ rewrite) |
| `JWT_ACCESS_SECRET` | **نفس** قيمة Railway حرف بحرف |

6. Deploy → انسخ رابط Vercel.  
7. ارجع Railway وحدّث `CORS_ORIGINS` و `PUBLIC_APP_URL` و `MEDIA_PUBLIC_BASE_URL` بالرابط النهائي، وأعد نشر الـ API لو لزم.

### الخطوة 4 — دخنة سريعة (Smoke test)

1. افتح `https://YOUR-FRONTEND.vercel.app/ar/login`  
2. ادخل `admin@example.com` / `ChangeMeNow!123` ثم غيّر الباسورد فورًا  
3. أنشئ مطعم + مالك من Super Admin  
4. أنشئ طاولة ← نزّل QR ← اطلب من الموبايل  
5. راقب `/ar/admin/orders` (Socket.IO عبر `/socket.io`)

### Checklist مرتب ليك أنت (الحسابات مش هتتتعمل أوتوماتيك)

الـ agent مش بيقدر يعمل حسابات Vercel/Railway عنك. نفّذ بالترتيب:

1. تأكد إن الكود على GitHub (`main`).  
2. أنشئ مشروع Railway + Postgres → الصق جدول env بتاع الخطوة 2 → Deploy.  
3. من Shell: `pnpm db:migrate:deploy` ثم الـ seed.  
4. أنشئ مشروع Vercel → Root Directory = `frontend` → الصق جدول env بتاع الخطوة 3 → Deploy.  
5. حدّث CORS / PUBLIC_APP_URL / MEDIA على Railway برابط Vercel الحقيقي.  
6. Login بالـ Super Admin → غيّر الباسورد → أنشئ أول مطعم ومالك.  
7. (اختياري) Custom domain على Vercel ثم حدّث `NEXT_PUBLIC_APP_URL` و CORS تاني.

### ليه الـ API مش على Vercel؟

NestJS + Socket.IO + جلسات طويلة أنسب لسيرفر دائم (Railway/Render) مش serverless.

### ترتيب البروكسي

- `/` → Next.js  
- `/backend/*` → Nest `/api/v1/*`  
- `/socket.io` → Nest Socket.IO  

لو شغّلت أكثر من نسخة API: لازم sticky sessions أو Redis adapter لـ Socket.IO.

تفاصيل إضافية: [`docs/SHIP.md`](SHIP.md) و [`docs/DEPLOY.md`](DEPLOY.md) و الـ README.

---

## 10. حل المشاكل (Troubleshooting)

### السيرفر مش بيرد / Health فاشل

1. `docker compose up -d` شغال؟  
2. `DATABASE_URL` صح؟  
3. اتعمل `pnpm db:migrate:deploy`؟  
4. جرب: `curl http://localhost:3001/api/v1/health`

### لوجين بيرجع 403 CSRF

- نادِ أولًا `GET /api/v1/auth/csrf`  
- ابعت الهيدر `X-CSRF-Token` بنفس قيمة الكوكي `csrf_token`  
- من Postman المباشر: خلّي `AUTH_COOKIE_PATH_PREFIX=/api/v1`  
- من الواجهة: خليه `/backend`

### العميل مش قادر يطلب

- امسح QR من جديد (`/public/qr/validate`) عشان كوكي `order_session`  
- تأكد إن المطعم `isActive`  
- تأكد إن المنتجات `isAvailable`

### Socket.IO مش بيوصل

- `ORDERS_REALTIME_ENABLED=true`؟  
- الـ rewrite لـ `/socket.io` شغال على Vercel؟  
- المستخدم عضو في المطعم؟  
- في التطوير: ممكن تقيّم `NEXT_PUBLIC_WS_URL=http://127.0.0.1:3001`

### الصور مش بتظهر

- بعد `presign` لازم `confirm`  
- `MEDIA_PUBLIC_BASE_URL` يشير لمكان يقدر المتصفح يوصله  
- في الإنتاج فكّر في `MEDIA_STORAGE=r2`

### العروض مش ظاهرة في الأدمن

- الخطة/التجاوزات فيها ميزة `OFFERS`؟  
- الـ FeatureFlagGuard هيرفض لو الميزة مقفولة

### Migration فشلت في الإنتاج

- متتعملش rollback أوتوماتيك بـ Prisma  
- اصلح بـ migration جديدة للأمام  
- استعادة الداتابيز فقط عبر PITR لو حصل تلف بيانات

### أخطاء 429 (Too Many Requests)

- في حماية معدل طلبات (throttling)  
- استنى شوية أو ارفع الحدود في env للتطوير فقط

### لسه محتار؟

- شوف Swagger محليًا: `http://localhost:3001/api/docs`  
- شوف `X-Request-Id` في رد الخطأ وتتبّعه في اللوج  
- اقرأ كمان: [`SECURITY.md`](SECURITY.md)، [`ORDERING.md`](ORDERING.md)، [`PRODUCTION.md`](PRODUCTION.md)

---

## 11. قاموس المصطلحات (Glossary)

| المصطلح | معنى بسيط |
|---------|-----------|
| **Frontend** | الواجهة اللي المستخدم بيشوفها |
| **Backend / API** | المطبخ اللي ينفّذ القواعد ويرجع بيانات |
| **Endpoint** | عنوان معيّن + method (زي باب خدمة محدد) |
| **HTTP Method** | نوع العملية: GET قراءة، POST إنشاء، PATCH تعديل، DELETE حذف |
| **JSON** | شكل بيانات نصي منظم يتبادله الفرونت والباك |
| **PostgreSQL** | قاعدة البيانات |
| **ORM (Prisma)** | مترجم بين الكود والجداول |
| **Migration** | تحديث مرتب لبنية الجداول |
| **Seed** | بيانات أولية للتجربة |
| **JWT** | بطاقة هوية موقعة رقميًا قصيرة العمر |
| **Refresh token** | بطاقة أطول لتجديد الـ JWT |
| **Cookie** | معلومة صغيرة يخزنها المتصفح ويرسلها تلقائيًا |
| **CSRF** | نوع هجوم؛ بنمنعه بمطابقة كوكي + هيدر |
| **Role** | دور وصلاحية المستخدم |
| **Tenant** | المطعم كوحدة عزل بيانات |
| **Guard** | بوابة فحص قبل تنفيذ الـ endpoint |
| **Validation** | التأكد إن المدخلات شكلها صح |
| **Zod** | مكتبة قواعد التحقق المستخدمة هنا |
| **Socket.IO** | تقنية البث اللحظي |
| **Namespace / Room** | قنوات فرعية داخل Socket.IO |
| **Idempotency** | تكرار نفس الطلب مرتين يعطي نفس النتيجة بدون طلبين حقيقيين |
| **Soft delete** | تعليم السجل كمحذوف بدل مسحه نهائيًا |
| **Presign** | رابط رفع موقّت للملفات |
| **Minor units** | تخزين الفلوس كأعداد صحيحة (فلوس صغيرة) بدل كسور عائمة |
| **Feature flag** | مفتاح يشغّل/يطفي ميزة حسب الخطة |
| **Monorepo** | ريبو واحد فيه أكتر من تطبيق/حزمة |
| **Proxy / Rewrite** | إعادة توجيه مسار من الفرونت للباك |
| **CORS** | سياسة المتصفح لمين مسموح ينادي الـ API من نطاق تاني |
| **Environment variable** | إعداد خارج الكود (أسرار وروابط) |
| **Deploy** | رفع وتشغيل النسخة على الإنترنت |
| **Vercel** | استضافة شائعة لـ Next.js |
| **Railway / Render** | استضافة شائعة لسيرفر الـ API وقاعدة البيانات |

---

## خريطة سريعة للمجلدات

```text
frontend/                 → واجهة Next.js
backend/src/modules/      → وحدات NestJS (auth, orders, menu, ...)
packages/shared/          → Zod + أنواع مشتركة
packages/prisma/          → schema + migrations + seed
docs/BACKEND_GUIDE.md     → هذا الملف
docs/SHIP.md              → خطوات الرفع بالعربية الموجزة
docs/DEPLOY.md            → ملاحظات تشغيل ونشر
docs/SECURITY.md          → تفاصيل أمنية أعمق
docs/DATABASE.md          → نموذج البيانات
docs/ORDERING.md          → تدفق الطلبات
```

---

**آخر مراجعة للدليل:** مبنية على كود الريبو الحالي (Nest prefix `/api/v1`، Prisma schema، Socket.IO `/orders`، وملفات `.env.example`).
