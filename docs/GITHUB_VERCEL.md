# رفع Frontend و Backend على GitHub + Vercel

المشروع محليًا شكله كده:

```text
A:\Projects\restaurant-saas\
  frontend\     Next.js ( foreman UI + BFF )
  backend\      NestJS API
  packages\     shared + prisma (مشاريع مساعدة للـ monorepo)
  docker-compose.yml
```

## مهم قبل Vercel

- **Frontend على Vercel** = مناسب جدًا (Next.js).
- **Backend Nest + Socket.IO + Postgres على Vercel** = مش مثالي (serverless قصير العمر، WebSocket ضعيف).
  - الأنسب للـ API: **Railway** أو **Render** أو **Fly.io**.
  - لو مصر على Vercel للـ API: شغّال للـ HTTP بس، الـ realtime للأوردرات ممكن يتكسر.

## 1) حدّث الكود عندك

```powershell
cd A:\Projects\restaurant-saas
git fetch origin
git checkout cursor/restaurant-saas-clean-split-45ac
git pull origin cursor/restaurant-saas-clean-split-45ac
```

لو المجلد لسه بالشكل القديم `apps\web` / `apps\api`، الـ pull هيجيب `frontend\` و `backend\`.

## 2) أنشئ ريبوين على GitHub

من GitHub → New repository:

1. `restaurant-saas-frontend` (فارغ، من غير README)
2. `restaurant-saas-backend` (فارغ، من غير README)

## 3) ادفع كل مشروع لوحده (من نفس الفولدر)

PowerShell من جذر `restaurant-saas`:

```powershell
# Frontend only
git subtree split --prefix=frontend -b split-frontend
git push https://github.com/<USER>/restaurant-saas-frontend.git split-frontend:main

# Backend only (يحتاج prisma + shared كمان)
# ابسط طريقة عملية: ادفع monorepo كله كـ backend monorepo فرعي أو استخدم السكربت تحت
```

### طريقة أوضح بدون subtree عك

انسخ جاهز للرفع:

```powershell
cd A:\Projects

# Frontend standalone copy
robocopy restaurant-saas\frontend restaurant-saas-frontend /E /XD node_modules .next
robocopy restaurant-saas\packages\shared restaurant-saas-frontend\vendor\shared /E /XD node_modules dist
cd restaurant-saas-frontend
git init
git add .
git commit -m "chore: initial frontend"
git branch -M main
git remote add origin https://github.com/<USER>/restaurant-saas-frontend.git
git push -u origin main

# Backend standalone copy
cd A:\Projects
robocopy restaurant-saas\backend restaurant-saas-backend /E /XD node_modules dist
robocopy restaurant-saas\packages\shared restaurant-saas-backend\vendor\shared /E /XD node_modules dist
robocopy restaurant-saas\packages\prisma restaurant-saas-backend\vendor\prisma /E /XD node_modules
cd restaurant-saas-backend
git init
git add .
git commit -m "chore: initial backend"
git branch -M main
git remote add origin https://github.com/<USER>/restaurant-saas-backend.git
git push -u origin main
```

> بعد النسخ المستقل لازم تعدّل `package.json` في كل ريبو عشان يشيل `workspace:*` ويحوّل `@restaurant-saas/shared` و`prisma` لمسارات `vendor/` أو تنشرهم كباكدجز. أسهل مسار الآن: **ارفع الـ monorepo كامل** على GitHub مرة واحدة، وعلى Vercel اختار Root Directory = `frontend` أو `backend`.

## 4) الأفضل حاليًا (أقل عك)

### ريبو واحد على GitHub

```powershell
cd A:\Projects\restaurant-saas
gh repo create restaurant-saas --private --source=. --remote=github --push
```

### Vercel — Frontend

1. Import `restaurant-saas`
2. **Root Directory** = `frontend`
3. Framework = Next.js
4. Env:
   - `NEXT_PUBLIC_API_BASE_URL=/backend` أو URL الـ API العام
   - `API_INTERNAL_URL=https://<your-api-host>/api/v1`
   - `JWT_ACCESS_SECRET=...` (نفس الـ backend)

### Backend API

1. Railway/Render: Root = `backend` (أو أمر `pnpm --filter @restaurant-saas/backend start:prod` من الجذر بعد `pnpm install` + `pnpm db:generate`)
2. Env من `backend/.env.example`
3. Postgres addon + migrate: `pnpm db:migrate:deploy`

### ربطهم

- `CORS_ORIGINS=https://your-frontend.vercel.app`
- `PUBLIC_APP_URL=https://your-frontend.vercel.app`
- `AUTH_COOKIE_PATH_PREFIX=/backend` لو لسه بتستخدم Next rewrite، أو `/api/v1` لو الفرونت بيتكلم الـ API مباشرة بالدومين

## 5) تشغيل محلي بعد التقسيمة

```powershell
cd A:\Projects\restaurant-saas
pnpm install
docker compose up -d
pnpm db:generate
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
pnpm dev
```

- Frontend: http://localhost:3000  
- Backend: http://localhost:3001/api/v1/health  
