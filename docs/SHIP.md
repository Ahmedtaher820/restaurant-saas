# رفع الشغل (المسار المعتمد)

ريبو واحد → Frontend على **Vercel** → Backend على **Railway** (أو Render).

لا تفصل الريبو لفرونت/باك منفصلين دلوقتي — هيعقّد الـ `shared` و Prisma.

## 1) حدّث فولدرك

```powershell
cd A:\Projects\restaurant-saas
git fetch origin
git checkout cursor/restaurant-saas-clean-split-45ac
git pull origin cursor/restaurant-saas-clean-split-45ac
```

## 2) ارفع على GitHub (ريبو جديد باسم واضح)

```powershell
cd A:\Projects\restaurant-saas
gh auth login
gh repo create restaurant-saas --private --source=. --remote=github --push
```

أو من GitHub UI: New repo `restaurant-saas` → بعدين:

```powershell
git remote add github https://github.com/Ahmedtaher820/restaurant-saas.git
git push -u github cursor/restaurant-saas-clean-split-45ac:main
```

## 3) Backend على Railway

1. [railway.app](https://railway.app) → New Project → Deploy from GitHub → اختار `restaurant-saas`
2. Root / Dockerfile: يستخدم `backend/Dockerfile` (ملف `railway.toml` جاهز)
3. أضف Postgres plugin
4. Environment variables (مهم):

| Key | Value |
| --- | --- |
| `DATABASE_URL` | من Postgres plugin |
| `DIRECT_URL` | نفس الـ DATABASE_URL غالبًا |
| `JWT_ACCESS_SECRET` | عشوائي ≥ 32 حرف |
| `QR_PEPPER` | عشوائي ≥ 32 حرف |
| `CORS_ORIGINS` | `https://YOUR-FRONTEND.vercel.app` |
| `PUBLIC_APP_URL` | `https://YOUR-FRONTEND.vercel.app` |
| `AUTH_COOKIE_PATH_PREFIX` | `/backend` |
| `COOKIE_SECURE` | `true` |
| `NODE_ENV` | `production` |
| `MEDIA_PUBLIC_BASE_URL` | `https://YOUR-FRONTEND.vercel.app/backend` |

5. بعد أول deploy شغّل migrate مرة (Railway shell أو one-off):

```bash
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
```

انسخ الـ public API URL (مثل `https://xxx.up.railway.app`).

## 4) Frontend على Vercel

1. [vercel.com](https://vercel.com) → Add New Project → Import `restaurant-saas`
2. **Root Directory** = `frontend`
3. Framework = Next.js (يقرأ `frontend/vercel.json`)
4. Environment:

| Key | Value |
| --- | --- |
| `API_INTERNAL_URL` | `https://xxx.up.railway.app` (من غير `/api/v1` لو الـ rewrite بيضيفه — عندنا الوجهة `${API_INTERNAL_URL}/api/v1/...` فحط أصل الـ API فقط زي `https://xxx.up.railway.app`) |
| `NEXT_PUBLIC_API_BASE_URL` | `/backend` |
| `NEXT_PUBLIC_APP_URL` | `https://YOUR-FRONTEND.vercel.app` |
| `JWT_ACCESS_SECRET` | **نفس** قيمة الـ backend |

5. Deploy → خُد لينك Vercel → رجّع حدّث `CORS_ORIGINS` و `PUBLIC_APP_URL` على Railway لو لسه placeholders.

## 5) تيست سريع

- `https://YOUR-FRONTEND.vercel.app/ar/login`
- `admin@example.com` / `ChangeMeNow!123` (غيّر الباسورد فورًا بعد الديمو)
- أنشئ ترابيزة → Download QR → سكان → طلب

## ليه مش Vercel للـ Backend؟

Nest + Socket.IO + جلسات طويلة ما تناسبش serverless. Railway/Render أدق وأقل صداع.
