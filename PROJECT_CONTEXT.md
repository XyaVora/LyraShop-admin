# LyraShop admin — project handoff

Updated: 2026-12-10. Working tree based on `53808cf`.

## Decisions and existing work

- User chose 7-day returns and authorized fixing the reviewed defects, followed
  by dependency-advisory remediation. clean-code-context was removed by the user.
- Keep the single-ADMIN internal-testing scope. Refund forms record an externally
  performed refund; they do not transfer money. Tracking remains manual.
- Order detail uses persisted shippingRecipientName, including missing-name labels
  for historical null snapshots. Coordinate with backend V54/API changes.
- Existing recipient regression in adminPages.test.jsx and order detail changes
  remain. Saved context is not approval for external deployment or real transfers.

## Dependency remediation

- Full npm audit: **10 entries -> 0 at every severity**, exit zero. Previous
  critical Vitest/Tinypool chain is gone. Audit report is in sibling backend
  target/security-upgrade/admin-audit.json (ignored).
- Exact versions: Vite **6.4.6**, React plugin **4.7.0**, Vitest **4.1.12**,
  React Router DOM **7.18.7**, Zod **4.6.7**, Hook Form resolvers **5.9.2**.
  Compatible transitive fixes used npm audit fix, without --force or overrides.
- Version selection was checked against peer/engine requirements and migration
  docs. Node **24.16.0** was used locally. Dockerfile's Node 20 build stage was
  not rebuilt in this batch; backend Java/base-image auditing remains separate.
- No production page changes were required for these upgrades. Added
  src/features/formValidation.test.jsx: invalid/corrected login preserves
  Vietnamese errors; product forms reject negative prices/missing categories,
  coerce numeric inputs, trim text and navigate after save through Router 7.

## Observed checks

- npm test: **60 passed** across **16 files** (previous 58 plus 2 form regressions).
- npm run build: passed. Mixed static/dynamic auth import warning remains; Zod
  PURE annotation comments are dropped by Rollup. Main JS is now about **561 kB**.
  Route splitting remains the performance follow-up; warnings were not hidden.
- Browser suite with the upgraded libraries: **10/10 passed**, no skips,
  covering admin login, QR confirmation, COD fulfillment/recipient snapshots,
  plus storefront desktop/mobile flows using real isolated MySQL/backend.

## Browser integration

- LYRA_API_PROXY_TARGET is an opt-in dev/preview override, default localhost:8080.
  Storefront Playwright sets /admin-api and port 15174; isolated backend uses
  18080/18081 and a disposable MySQL database. No .env/customer DB is used.
- Admin contexts verify recipient snapshots, manual confirmation of test QR
  orders and four COD status transitions through delivery. Shop views run at
  desktop/mobile sizes; this is not actual Safari/iOS coverage.
- Restart running dev servers after npm install/ci. See storefront README for
  the test command and cleanup details. Real bank, SMTP and carrier were not used.

## Next work

- Split admin routes to reduce the initial JS chunk; expand return/voucher/error
  browser coverage and real Safari testing as needed.
- Product/category forms still lack visible field-level feedback for some
  validation failures; the schema blocks invalid data. Address as a UI follow-up.
- Real shipping/refund transfers and production operations need separate setup
  and verification. No deployment, money transfer or customer data change occurred.

## Revenue export

- Admin dashboard supports Excel (.xlsx) and UTF-8 CSV exports using its loaded
  report and applied date range. Both cover each payment date, gross revenue,
  refunds, net revenue in VND, zero days and the authoritative period total.
  The filename uses the applied dates. The buttons wait for the selected report
  and the Excel control handles download failure and retry.
- Excel preserves numeric money cells and native dates, freezes the header and
  highlights the total row. `write-excel-file` 4.1.1 is loaded on demand, using
  the existing Content Security Policy. The dependency audit reports zero
  findings. No dashboard API changes were needed.
- Changed DashboardPage/dashboard test, the new Excel button and writer, the
  shared Blob downloader, CSV helper, npm manifests and README.
- Verification: 61 admin tests and production build passed. Edge downloaded both
  formats from the production build under the existing Content Security Policy
  with disposable MySQL. A separate reader verified all 366 dates, numeric
  amounts (including zeros), total and frozen header against the real API report.
