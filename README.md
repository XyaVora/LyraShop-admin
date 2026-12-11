# LyraShop Admin

React admin dashboard for LyraShop. It talks to the existing Spring Boot API in `LyraShop-backend`. Business rules, authentication, and authorization stay on the Java backend. This repository is only the admin UI.

## Dashboard reports

The dashboard requests one backend report for its metrics, daily chart, net
best sellers, and order pipeline. The default range covers the latest 30
calendar days in Asia/Ho_Chi_Minh, including today. Use 7/30/90-day shortcuts
or an inclusive custom range of 1–366 days. Comparisons use the equally long
preceding period. The latest three orders remain an explicitly labelled
all-time list and use the paginated orders endpoint.

In **Tổng quan**, apply a date range and choose **Xuất Excel (.xlsx)** or
**Xuất báo cáo doanh thu (CSV)**. Both formats include each payment date, gross
revenue, recorded refunds, net revenue in VND, and a period total. Excel stores
dates and amounts as typed cells and freezes the heading row. The filename
contains the applied dates.

Money and best sellers follow the payment date; order counts and delivery
completion follow the placement date. Later refunds update the original payment
period. Net revenue includes shipping and gift fees and subtracts recorded
refunds; cancelled and warehouse-returned shipments are excluded. Best sellers
exclude those fees and account for voucher/coin discounts and refunds, while net
units decrease only after warehouse receipt of a customer return.

## Stack

React 18, Vite, Bootstrap 5, Zustand, TanStack Query, Axios, React Router, React Hook Form, Zod.

## Run

```powershell
Copy-Item .env.example .env
npm install
npm test
npm run dev
```

The UI listens on `http://localhost:5174`. Start the backend on `http://localhost:8080` and leave `VITE_API_URL` empty. Vite dev and preview proxy `/admin-api` to backend `/api`. Authentication cookies are rewritten to `/admin-api/v1/auth`, keeping the admin session separate from the storefront session on `/api/v1/auth`. Restart Vite after changing environment variables.

For production, use a separate admin hostname or configure the gateway to proxy `/admin-api` to backend `/api` and rewrite cookie path `/api/v1/auth` to `/admin-api/v1/auth`. Setting an absolute `VITE_API_URL` requires backend CORS and does not isolate cookies when the storefront and admin share the same hostname.

Login requires an `ADMIN` user; registration always creates `CUSTOMER`. Promote an account in MySQL:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com';
```

## Auth

Access tokens stay in memory. Refresh and CSRF cookies are HttpOnly. After a full reload the app calls `GET /api/v1/auth/csrf` then `POST /api/v1/auth/refresh`.


## Dependency security baseline (2026-12-10)

Verified on Node.js 24.16.0: Vite 6.4.6, React plugin 4.7.0, Vitest 4.1.12,
React Router DOM 7.18.7, Zod 4.6.7 and Hook Form resolvers 5.9.2. Use `npm ci`
to reproduce package-lock.json and `npm audit` to recheck the registry.
The upgrade includes login/form regressions for rejected invalid input,
Vietnamese errors, numeric coercion and successful navigation after saving.
Restart development servers after installing the updated dependencies.
