# Tohobil — product and engineering spec

You are a senior mobile engineer and product designer. Build an advanced, production-quality personal finance app, ready to publish on Google Play now and the App Store later, for users worldwide with special care for Bangladesh. It must feel like a real native app — Material 3 / Kotlin-style on Android, SwiftUI-style on iOS — never like a website in a wrapper. Work milestone by milestone (section 18). Keep the project building at every step. Don't stop at scaffolding — every milestone must be fully working. Record every judgment call in docs/DECISIONS.md.

## 1. Product
- Name: Tohobil (তহবিল — "fund"). Name, package id, colors, API URL, and feature flags live in one config file.
- Tagline: EN "Every taka, in its place." · BN "প্রতিটি টাকার হিসাব, হাতের মুঠোয়"
- Scope: one place for a person's whole financial life — cash in hand, mobile wallets (bKash, Nagad, Rocket, Upay), bank accounts, credit cards; income and expenses; money lent (পাওনা / receivable) and borrowed (দেনা / payable) with installments; bills and recurring payments; budgets; savings goals; savings and investments (FDR, DPS, Sanchayapatra, gold, land, shares); proof documents attached to records; reports, statements, and insights.
- Core promises: add an expense in under 5 seconds; works fully offline; never shows a loading spinner for the user's own data; everything is backed up to the server silently.
- Defaults from device locale: Bangladesh → BDT ৳, +880, lakh/crore grouping. Other countries → their currency, phone code, and international grouping.

## 2. Tech stack
- Ionic Framework 8+ with React + TypeScript (strict) + Vite, Capacitor latest stable. Android platform now; everything iOS-ready so adding iOS later needs no refactor.
- Ionic modes: `md` on Android, `ios` on iOS (automatic).
- Local database: SQLite via `@capacitor-community/sqlite` with SQLCipher encryption (key in secure storage); `jeep-sqlite` for browser dev. All access through repositories. Versioned migrations.
- State: Zustand with selectors. i18n: i18next + react-i18next. Phone numbers: libphonenumber-js. Lists: react-virtuoso or @tanstack/react-virtual. Charts: lightweight, theme-aware (tree-shaken Chart.js or custom SVG). Excel export: SheetJS or exceljs.
- Capacitor plugins (use a maintained equivalent if any is outdated): app, network, haptics, status-bar, splash-screen, keyboard, preferences, local-notifications, share, filesystem, camera; file picker (@capawesome/capacitor-file-picker); file opener/viewer; secure storage (@aparajita/capacitor-secure-storage); biometrics (@aparajita/capacitor-biometric-auth); privacy screen (@capacitor-community/privacy-screen); app update (@capawesome/capacitor-app-update); in-app review; app shortcuts (@capawesome/capacitor-app-shortcuts). Push notifications (@capacitor/push-notifications + FCM) only behind a feature flag.
- Backend: plain PHP 8.2+ (no framework, PDO) + MySQL 8 / MariaDB in `/api` inside this same repo, deployable to normal cPanel shared hosting.

## 3. Repository layout
```
/                 Ionic React + Capacitor app (src/, android/, later ios/)
/src
  app/            routing, tabs, providers, theme tokens, feature flags
  features/       onboarding, auth, profile, dashboard, transactions, accounts, debts, people,
                  bills, budgets, goals, assets, documents, reports, insights, tools, books, settings
  components/     AmountKeypad, MoneyText, CategoryIcon, BottomSheet, EmptyState, AttachmentPicker,
                  AttachmentStrip, ImageViewer, ...
  db/             connection, migrations, repositories, seed data
  sync/           data outbox + sync engine, file upload queue, API client
  i18n/           en.json, bn.json
  lib/            money.ts, currency.ts, dates.ts, phone.ts, digits.ts, recurrence.ts, smsParser.ts, pdf.ts
/resources        logo.svg + icon and splash sources for @capacitor/assets
/api
  public/index.php     front controller + router (document root)
  src/                 Controllers, Auth, Sync, Files, Db, Validation, Sms, Rates
  admin/               admin panel (server-rendered PHP)
  cron/                daily.php
  storage/             uploaded files (outside public, gitignored, deny-all .htaccess)
  config/config.example.php
  database/schema.sql, migrations/
/docs             SPEC.md, README.md, API.md, DECISIONS.md, STORE_LISTING.md, privacy-policy.html, terms.html
```

## 4. Data model — money as integers
- Store every amount as INTEGER minor units (poisha/cents) in SQLite and BIGINT in MySQL. Never floats. Each amount carries its account's currency code.
- Every syncable table has: `id` (client UUID v7), `user_id`, `book_id`, `created_at`, `updated_at` (UTC ms), `deleted_at` (soft delete), local `sync_state` (pending | synced), server `server_rev`.

Tables:
- books: name, icon, color, currency (base), is_default. A user can have several (Personal by default, plus Business, Family, ...).
- book_members (server): book_id, user_id, role (owner | editor | viewer). Only owners for now; designed for shared books later.
- accounts: name, type (cash | mobile_wallet | bank | card | other), provider, currency, opening_balance, color, icon, include_in_total, is_archived, sort_order; card fields: credit_limit, statement_day, due_day. Auto-create "Cash in hand / হাতে নগদ". Never use real bKash/Nagad/bank logos — colored icon + name.
- categories: name or i18n_key, kind (income | expense), parent_id (subcategories), icon, color, sort_order, is_default. Seed: Expense — Food and bazar, Transport (rickshaw/CNG/bus), Mobile and internet, Rent, Electricity, Gas, Water, Education, Medical, Shopping, Family, Gifts, Charity/Zakat, Entertainment, Personal care, Repairs, Fees and charges, Other. Income — Salary, Business, Freelancing, Remittance, Rent received, Profit/interest, Bonus, Gift, Other.
- tags + transaction_tags.
- people: name, phone, photo (attachment), note.
- debts: person_id, direction (receivable = পাওনা | payable = দেনা), amount, date, due_date, interest_rate (optional, simple), note, settled_at, write_off_amount.
- debt_installments: debt_id, due_date, amount, paid_transaction_id.
- transactions: type (income | expense | transfer | lend | borrow | collect | repay | adjustment | goal_contribution | asset_buy | asset_sell), amount, account_id, to_account_id, fee, exchange_rate (cross-currency transfer), category_id, person_id, debt_id, goal_id, asset_id, recurring_rule_id, occurred_at, note, parent_id (for split transactions).
  - lend: money out of my account, creates a receivable. borrow: money into my account, creates a payable.
  - collect / repay: partial payments allowed, each with date, amount, and method (account).
  - Debts can be "record only" (no account movement) for old debts that existed before the app.
- recurring_rules: template (type, amount, account, category, person, note), frequency (daily | weekly | monthly | yearly), interval, by_day, start_date, end_date or count, mode (auto_create | remind), next_run_at, is_subscription.
- budgets: category_id or null (overall), amount, period month or repeating, rollover.
- goals: name, icon, color, target_amount, target_date, linked_account_id, achieved_at.
- assets: type (fdr | dps | sanchayapatra | gold | land | shares | crypto | other), name, institution, principal, current_value, profit_rate, start_date, maturity_date, unit (e.g. gold grams/bhori), note.
- asset_valuations: asset_id, date, value.
- attachments: entity_type (transaction | debt | person | account | asset | goal | bill | document | profile), entity_id, kind (image | pdf | file), mime, size, original_name, sha256, width, height, local_path, thumb_local_path, remote_id, upload_state (local | uploading | uploaded | failed).
- documents (vault): title, folder (receipts | invoices | loan_agreements | warranty | bank_statements | ids_certificates | property | other), date, expiry_date, tags, note, linked entity (optional).
- exchange_rates: base, quote, rate, date, source (server | manual).
- user_settings: synced preferences JSON.

Derived values (indexed SQL, never stored as truth): account balance; Cash in hand; Total balance (in base currency); Receivable; Payable; Investments value; Total assets = balances + receivables + investments; Net worth = Total assets − payables (including card balances owed). Keep a daily net-worth snapshot locally for the net-worth chart.

## 5. Offline-first data sync — invisible to the user
- Local-first always: every write goes to SQLite first and the UI updates instantly. If online, the change is pushed immediately in the background (debounce ~300 ms). If offline, it waits in the outbox and is pushed automatically when internet returns. The app behaves exactly the same online and offline.
- Outbox records each change. Pushes are batched and idempotent (upsert by UUID), safe to retry.
- Triggers: app start, resume, network reconnect, after each write, every ~5 min in foreground, pull-to-refresh. Exponential backoff.
- Pull: `GET /v1/sync/pull?since=<server_rev>&limit=500` returns rows changed after that revision (including soft deletes). Cursor stored locally.
- Conflicts: last-write-wins per row by updated_at; server assigns monotonically increasing server_rev.
- No sync spinners, toasts, or banners in normal use. Only Settings → "Backup and sync" shows last sync time, pending changes, pending uploads, and "Sync now".
- First login on a new device: a one-time friendly "Restoring your data…" screen for data (not files), so the user never sees a wrong zero balance.
- Logout: push pending first; if offline with unsynced data, warn. Option to wipe local data on logout.

## 6. Attachments and Document Vault
- Add from: camera, gallery (Android system photo picker — no broad media permission), file picker (PDF, JPG, PNG, WebP; HEIC converted to JPEG). Multiple per record.
- Attach to: transactions, debts and their payments, people, accounts, assets, goals, bills, plus standalone documents. A camera/paperclip button sits inside Quick Add so proof can be added in the same flow.
- On device: compress images (max 2000 px long edge, JPEG ~0.8), strip EXIF location, create a ~300 px thumbnail, compute SHA-256 (dedupe). Store in the app's private data folder, never the public gallery.
- Viewer: full-screen, pinch-zoom, swipe between attachments, PDF viewing, share, save a copy, delete with undo.
- Upload queue (separate from the data outbox, because files are large): starts immediately when online, background, retries with backoff, survives app restart, never blocks UI. Setting: "Upload attachments on Wi-Fi only". Records work instantly using the local file.
- New device: attachment metadata syncs; thumbnails download lazily; full file downloads on open and is cached (LRU, size limit in Settings). Authenticated downloads are saved to the filesystem and shown via `Capacitor.convertFileSrc`.
- Document Vault screen: folders, title, date, tags, notes, optional expiry date with reminder (warranty, licences, ID renewal), search, link to records.
- Settings → Storage: space used locally and on server, clear cache.
- Server: see section 13 (files are private; never public URLs).

## 7. Auth, profile, security
- Login: country picker (default from locale, +880 for Bangladesh), phone, password, "Forgot password?", and a clear "Create account" link. Register: full name, phone, password + confirm, accept terms. Store phones in E.164. Accept Bengali digits (০-৯) in every numeric input and convert to ASCII.
- OTP for verification, forgot password, and phone change via an SMS provider interface. Ship a `log` driver for development (fixed 123456 in dev). Real gateways plug in later.
- Opaque random token (only SHA-256 hash stored server-side), kept in secure storage. Once logged in, the app works fully offline. Login/registration need internet — friendly message when offline.
- Profile screen: photo (camera or gallery, square crop, 512 px, synced to server), full name, email (optional, verified, used for recovery and statements), occupation, date of birth, city and country (all optional), default currency and language. Edits save offline and sync. Change phone number with OTP on the new number (online only).
- Security: devices/sessions list with "Log out this device" / "Log out all others"; change password; app lock with PIN and/or fingerprint/Face ID and auto-lock timer; hide balances toggle; block screenshots and hide content in the recent-apps screen (setting); encrypted local database.
- Delete account in-app and via a web page (required by Google Play and App Store) — deletes all server data and files after password/OTP confirmation.
- "Download my data": export all records and attachments as a zip.

## 8. Screens and features
Tabs: Home · Transactions · [+] · Dena-Paona · More.
Android: Material 3 bottom navigation + extended FAB "Add" that shrinks on scroll. iOS: tab bar with a prominent center "+". Each tab keeps its own stack.
More hub (colorful tile grid): Reports, Accounts, Budgets, Goals, Bills and recurring, Assets and investments, Documents, People, Tools, Categories and tags, Books, Settings.

- Onboarding (first launch): 3 short colorful slides → language (English / বাংলা) → Login/Register → quick setup: cash in hand, add bKash/Nagad/bank accounts with balances via quick chips, optional existing dena/paona.
- Home: book switcher in header + avatar; gradient hero card with Total balance and eye toggle; tiles for Cash in hand, Paona, Dena, Net worth; account cards carousel; this month income vs expense; insight card; upcoming (bills, dues, installments, maturities) for 7 days; budgets at risk; goals progress; recent transactions. User can reorder or hide home cards.
- Quick Add (most important screen): full-height bottom sheet. Segmented: Expense | Income | Transfer | Loan. Big amount with a custom calculator keypad (0–9, ., +, −, ×, ÷, backspace, =) so the system keyboard never opens for amounts. Favorites/templates row (e.g. "Rickshaw ৳50"); category grid with recent first; account chip; date chip (Today, Yesterday, pick); note with suggestions; tags; attach proof (camera/file); "Repeat" toggle that creates a recurring rule; split into several categories. Paste a bKash/Nagad/bank SMS to auto-fill amount, type, fee, TrxID. Buttons: Save, Save and add another. Haptic on save.
- Transactions: list grouped by day (sticky headers, daily totals) and calendar view (daily totals, tap a day); search; filter chips (type, account, category, tag, person, has attachment, date range); swipe to edit/delete; Undo snackbar instead of confirm dialogs; multi-select for bulk delete/recategorize/export; paperclip icon on records with proof.
- Dena-Paona: summary cards (Total পাওনা, Total দেনা, Overdue), list of people with outstanding balances and due/overdue badges. Person detail: big status line ("Rahim owes you ৳5,000"), full timeline (gave, took, received, paid, with date, method, and proof), installment schedule (amount × count, due dates, mark paid), optional simple interest, actions: Received / Gave more (or Paid / Took more), Remind (share a polite pre-written message in the user's language via WhatsApp/SMS), Call, Settle (with optional write-off of the rest), Share statement as PDF.
- Accounts: balances grouped by type and currency; add/edit/archive; statement with running balance; transfer with fee and exchange rate; reconcile ("Actual balance is X" → adjustment); credit cards with limit, used, available, statement and due dates.
- Bills and recurring: rules with frequency, interval, end; auto-create or remind-then-confirm; upcoming list and calendar; subscriptions view with monthly total; overdue alerts.
- Budgets: per category and overall monthly; optional rollover; progress colors (green → amber → red); alerts at 80% and 100%.
- Goals: target, deadline, contributions, required monthly saving, linked account; short celebration animation when reached.
- Assets and investments: types listed in section 4; principal, current value, profit, maturity reminders, value history chart; included in Total assets and Net worth.
- Reports: month/period switcher (swipe), income vs expense, cash flow, savings rate, donut by category (tap slice → filtered list), category trends, compare periods, per tag, per account, per book, top expenses, daily average, forecast to month end, net worth over time, dena-paona summary. Export branded PDF statement (EN/BN), CSV, Excel. Import CSV with column mapping and duplicate detection.
- Insights (rule-based, on device): spending up/down vs last month per category, unusual large expense, budget at risk, bills due, overdue receivables, savings rate change. Shown on Home and in a feed.
- Tools: Zakat calculator (uses cash, bank, receivables, gold assets minus payables; nisab by gold 87.48 g or silver 612.36 g with user-entered price; clearly labeled as an estimate), loan/EMI calculator, FDR/DPS maturity calculator, currency converter.
- Global search: transactions, notes, amounts ("500"), people, documents, accounts.
- Books: create, rename, color, switch; each book has its own accounts, categories, and reports.
- Settings: profile, language, theme (System/Light/Dark) + accent presets, Bengali digits, number grouping, default currency and exchange rates (auto from server + manual override), month start day, default account, books, home card layout, notifications (granular per type), security, storage and attachments, backup and sync, local encrypted backup file export/restore, import/export, download my data, help/FAQ, send feedback (optional screenshot), rate app, privacy policy, terms, about/version.
- Notifications (local, Android channels, each toggleable): due dates, installments, bills, budgets, goals, maturities, document expiry, daily reminder ("Did you record today's spending?").
- Android extras: app shortcuts (long-press icon → Add expense, Add income, Add proof); in-app update prompt; in-app review prompt after positive moments (never in the first week).
- Feature flags (from `/v1/app/config`, cached offline) for: receipt OCR, home-screen widget, shared books, push notifications, and a future Pro plan. Don't implement billing now.

## 9. Native look and feel — non-negotiable
- Ionic components and native page transitions; iOS swipe-back; Android hardware back: close sheet/modal → go back → double-press to exit on Home.
- Edge-to-edge with correct safe areas (Android 15+ and iPhone notch); status bar and Android navigation bar colors match the screen and theme.
- Remove every web tell: no text selection on UI chrome (`user-select: none` except inputs), no tap highlight, no long-press callouts, no visible scrollbars, no hover styles, no browser focus outlines, no pinch-zoom (except the image viewer), no page-level rubber-band. Inputs ≥16 px. Correct `inputmode` on every field.
- Android ripples; iOS-style press states. Haptics on save, delete, toggles, errors, goal reached.
- Bottom sheets with breakpoints; native-feeling pickers; large collapsing titles on iOS.
- Keyboard: focused input scrolls into view without layout jumps; hide the iOS accessory bar.
- Animate only transform/opacity, 150–300 ms, spring/ease-out. Short count-up on the hero balance. List items animate in once. No backdrop-filter blur or heavy shadows on Android.

## 10. Speed — no loading screens
- Local data renders on the first frame; no spinners or skeletons for local reads.
- Cold start to interactive under 1.5 s on a mid-range Android (4 GB RAM). Hide the splash as soon as the first screen paints.
- Indexed SQLite; paginate and virtualize lists; memoize derived stats; lazy-load heavy screens (reports, export, tools, viewer).
- Lists show thumbnails only (lazy, fade-in); never decode full-size images in lists.
- Everything (fonts, icons, images) bundled locally — no CDN; works offline from the first open.

## 11. Visual design — colorful, not plain white or black
- Brand gradient: teal #14B8A6 → indigo #6366F1 (hero card, onboarding, primary buttons, logo).
- Semantic colors used consistently: Income #22C55E · Expense #F43F5E · Transfer #8B5CF6 · Paona #0EA5E9 · Dena #F59E0B · Cash #14B8A6 · Bills #F97316 · Goals #EC4899 · Assets #6366F1 · Documents #64748B.
- Light theme: background #F3F6FB, cards #FFFFFF, text #0F172A, muted #64748B. Dark theme: background #0B1120, cards #131C2E, elevated #1A2540, text #E2E8F0.
- Icons sit in rounded tiles tinted with 15% of their own color; every category has its own color.
- Accent presets: Teal-Indigo (default), Ocean #0EA5E9→#6366F1, Violet #8B5CF6→#EC4899, Sunset #F97316→#F43F5E, Forest #22C55E→#0D9488.
- Corners 16–24 px, generous spacing, tabular numerals; income "+" green, expense "−" rose.
- Friendly empty state on every list (icon, one helpful line, action button).
- All colors, radii, spacing as design tokens mapped to Ionic theme variables. No ad-hoc colors.
- Tablet: two-pane layouts (list + detail) on wide screens.

## 12. Typography, icons, language
- Latin: system font stack (Roboto / SF Pro). Bengali: bundled "Hind Siliguri" via @fontsource (fallback Noto Sans Bengali), slightly taller line-height for Bengali.
- Icons: font icons — Material Symbols Rounded, self-hosted (npm `material-symbols`), FILL axis for active states, `font-display: block` so icon names never flash as text.
- Full English + Bengali, instant switch without restart. i18n structure ready for more languages later. Dates via Intl. Bengali digit toggle. Currency formatting per currency; "৳1,25,000.50" with lakh/crore grouping for BDT.
- PDFs must render Bengali conjuncts correctly (jsPDF/pdfmake don't shape Bengali). Build statements as HTML and convert with the WebView's native print-to-PDF via a maintained plugin, or rasterize as fallback. Verify words like ক্ষমা, স্বাস্থ্য, মন্ত্রী render correctly.
- Natural everyday Bangladeshi Bengali, not machine translation. Glossary: Income আয় · Expense খরচ · Transfer ট্রান্সফার · Balance ব্যালেন্স · Cash in hand হাতে নগদ · Receivable পাওনা · Payable দেনা · Total assets মোট সম্পদ · Net worth নিট সম্পদ · Account অ্যাকাউন্ট · Category খাত · Budget বাজেট · Bill বিল · Recurring নিয়মিত · Installment কিস্তি · Goal লক্ষ্য · Savings সঞ্চয় · Investment বিনিয়োগ · Profit/interest rate মুনাফা/সুদের হার · Document নথি · Receipt রসিদ · Attachment সংযুক্তি · Book খাতা · Due date পরিশোধের তারিখ · Settled পরিশোধিত.
- A test fails if any key in en.json is missing from bn.json.

## 13. PHP API (/api), versioned under /v1
- Front controller + small router, JSON in/out, error format `{ "error": { "code": "...", "message": "..." } }`, proper status codes.
- Endpoints:
  - Health: GET /v1/health
  - Auth: POST /auth/register, /auth/login, /auth/logout, /auth/otp/send, /auth/otp/verify, /auth/password/reset, /auth/password/change
  - Profile: GET /me, PUT /me, POST /me/avatar, POST /me/phone/change, GET /me/sessions, DELETE /me/sessions/{id}, GET /me/export, DELETE /me
  - Sync: POST /sync/push, GET /sync/pull
  - Files: POST /files (multipart), GET /files/{id}, GET /files/{id}/thumb, DELETE /files/{id}
  - Rates: GET /rates?base= (server caches daily from a provider set in config)
  - App: GET /app/config (min supported version, feature flags, announcements), POST /feedback
  - Later (flagged): book invites and members
- Security: password_hash/verify; PDO prepared statements only; every query scoped to the authenticated user and their books (never trust user_id from the client); rate-limit login and OTP per phone + IP; validate all input; audit log for security events; hide errors in production; HTTPS required in production.
- Files: validate type by content (finfo) and extension allowlist, max size (default 15 MB) and per-user quota (default 1 GB) in config; random file names under `api/storage/users/{user_id}/`; served only to the owner through authenticated endpoints; deleted with the record/account.
- CORS: Capacitor origins (`capacitor://localhost`, `http://localhost`, `https://localhost`) and the dev URL.
- `api/database/schema.sql`: utf8mb4, BIGINT money, CHAR(36) UUIDs, indexes on (user_id, server_rev) and (book_id, server_rev), foreign keys.
- Config: `api/config/config.php` from config.example.php, gitignored (DB, environment, SMS driver, token lifetime, file limits, rates provider, admin settings).
- Admin panel (`/api/admin`): separate admin login with strong password + optional TOTP, CSRF protection. Dashboard (total/active users, storage used, sign-ups chart), user list with search, disable/enable user, feedback inbox, edit app config, feature flags, and announcements. Admins must NOT be able to view users' financial records or files.
- Cron (`api/cron/daily.php`): purge expired OTPs, orphan files, accounts past the deletion grace period; refresh exchange rates. Document the cPanel cron setup.
- Local testing: `php -S 0.0.0.0:8000 -t api/public` with local MySQL (XAMPP fine). App API URL from env file — emulator http://10.0.2.2:8000, real phone the PC's LAN IP. Cleartext HTTP only in debug builds; release builds require HTTPS.
- docs/API.md with request/response examples, and a cPanel deployment guide (upload, point (sub)domain to api/public, import schema, set config, set cron).

## 14. Logo, icons, splash
- `resources/logo.svg`: rounded-square icon with teal→indigo diagonal gradient and a clean white minimalist wallet with the Taka sign "৳" on it, drawn as vector paths (not a font glyph). Flat, no text, readable at 48 px.
- Also: Android adaptive icon (white glyph inside the safe zone on the gradient background), monochrome icon for Android 13+ themed icons, 512×512 store icon, 1024×500 feature graphic.
- Splash: Android 12+ SplashScreen API — icon centered on #F3F6FB (light) / #0B1120 (dark), wordmark "Tohobil · তহবিল" as the bottom branding image; matching iOS launch screen. After hiding, 250 ms fade/scale into Home.
- Generate all sizes with `@capacitor/assets`.

## 15. Privacy, permissions, store policy
- Ask for permissions only when needed, with a short explanation first: camera (when adding proof or a photo), notifications (Android 13+, when the user enables a reminder). Use the Android system photo picker — no broad media permissions. Never request READ_SMS (Google Play restricts it) — SMS auto-fill works only by paste. No location.
- docs/privacy-policy.html and docs/terms.html (EN + BN), account-deletion web page, Data Safety answers in docs/STORE_LISTING.md (phone number, name, email, photos, financial records, files; encrypted in transit; user can delete).
- Optional crash reporting only with user consent, behind a feature flag.

## 16. Quality
- TypeScript strict, ESLint + Prettier.
- Vitest unit tests: money math, currency conversion, balances, net worth, debt settlement and installments, recurrence generation, budget rollover, zakat and EMI calculators, digit/phone normalization, SMS parser (with sample bKash/Nagad messages), sync merge, upload queue retry logic.
- PHP smoke-test script that calls every endpoint, including file upload limits and ownership checks (user A can't read user B's data or files).
- Android: applicationId placeholder `com.tohobil.app` (document that it must be changed to the owner's own id before the first upload, since it can never change after), latest target SDK required by Google Play, release keystore never committed, AAB build steps in README.

## 17. Accessibility
Touch targets ≥44 px, good contrast in all themes and accents, screen-reader labels on every icon button, supports system font scaling without breaking layouts.

## 18. Milestones — finish, verify, and commit each before the next
1. Shell: Ionic React + Capacitor + Android; theme tokens and accent presets; fonts; icon font; i18n (EN/BN); tabs and More hub with native behaviors (back button, safe areas, status/nav bar colors).
2. Core money: encrypted SQLite, migrations, repositories, seed data; books; accounts; categories, subcategories, tags; Quick Add with calculator keypad, favorites, split; transactions list; Home dashboard with live balances.
3. Dena-Paona: people, debts, partial payments, installments, interest, write-off, person timeline, reminders, due notifications, person statement PDF.
4. Backend and identity: PHP API + MySQL schema + auth (register, login, OTP dev driver, password reset); onboarding, login, register; profile with photo and details; sessions list; secure token storage.
5. Data sync: outbox, push/pull, triggers, backoff, first-device restore, Backup and sync screen. Test offline → online on an emulator or phone.
6. Attachments and Document Vault: camera, photo picker, file picker, compression, thumbnails, private storage, upload queue (Wi-Fi-only option), viewer, server file storage with quotas, lazy download on new devices.
7. Planning: bills and recurring rules, subscriptions, budgets with rollover, goals.
8. Wealth: assets and investments, valuations, multi-currency accounts and exchange rates, net worth history.
9. Reports and smart features: reports, insights, global search, calendar view, PDF/CSV/Excel export, CSV import, SMS paste parser, Tools (Zakat, EMI, FDR/DPS, converter).
10. Security and notifications: app lock, biometrics, screenshot blocking, hide balances, delete account, download my data, local backup file, notification settings and channels.
11. Branding and polish: logo, adaptive/monochrome icons, splash, app shortcuts, in-app update and review, animation/haptics/empty-state pass, performance check on a mid-range device, tablet layouts, store listing and policy docs.
12. Server operations: admin panel, cron jobs, app config and feature flags, announcements, feedback, deployment guide.
13. Advanced extras behind feature flags: on-device receipt OCR (ML Kit text recognition) to pre-fill amount/date/merchant; Android home-screen widget (native Kotlin) with balance and quick-add; shared books with roles (server-enforced); push notifications (FCM) for security alerts and shared-book activity.

After each milestone run `npm run build`, lint, tests, `npx cap sync android`, and `php -l` on all API files, fix every error, then reply with a short summary and exact steps to test it.

## 19. Update 1 — CodeIgniter 4 backend, Firebase push, admin panel
This section overrides earlier sections wherever they conflict.

### 19.1 Backend moves to CodeIgniter 4
- The whole backend (mobile app API + admin API) is one CodeIgniter 4 project (latest stable 4.x, PHP 8.2+, Composer) in `/api`. This replaces the plain-PHP design in section 13. All endpoints, rules, and security requirements from section 13 still apply.
- The admin panel UI is a separate React app in `/admin`: React + TypeScript + Vite + Mantine, TanStack Query, TanStack Table, React Router, Recharts. `npm run build` outputs into `api/public/admin/`, so the admin panel is served from the same domain at `/admin` (no CORS; cookie auth works).
- Layout:
```
/api                          CodeIgniter 4 project
  app/Controllers/Api/V1/     mobile app API (token auth)
  app/Controllers/Admin/      admin JSON API (session cookie + CSRF)
  app/Filters/                ApiAuth, AdminAuth, Permission, AccessGuard, RateLimit, Cors, Maintenance
  app/Services/               SyncService, FileService, PushService, FcmClient, StatsService, AuditService
  app/Commands/               spark commands (see 19.8)
  app/Database/Migrations/, Seeds/
  public/                     document root: index.php, admin/ (built React), uploads/push/ (public push images)
  writable/uploads/users/     private user files (never public)
  writable/firebase/          service-account.json (gitignored, never public)
/admin                        React admin source
```
- Routes: `/api/v1/*` for the mobile app, `/admin-api/v1/*` for the admin panel, `/admin/*` serves the React app with history fallback.
- Use CI4 migrations and seeds (also export a reference `database/schema.sql`), CI4 validation, models/query builder with bound parameters, the CSRF filter on admin routes, and the Throttler for rate limits.
- Local dev: `php spark serve --host 0.0.0.0 --port 8000` + local MySQL. Admin dev: `npm run dev` in /admin with a Vite proxy to port 8000.
- cPanel deploy: point the domain's document root to `api/public`, run `php spark migrate`, set the cron jobs from 19.8. Document everything in docs/DEPLOY.md.

### 19.2 Account and device access control
- users gain: status (active | disabled | blocked), status_reason, status_until, last_seen_at, last_ip, platform, app_version, language, country, marketing_push_opt_in.
  - Disable = reversible suspension, optionally until a date (auto re-enables).
  - Block = permanent ban; also adds the phone number to the blocklist so it can't register again.
- MAC addresses can't be read on Android 10+ or iOS. Use a device ID instead:
  - devices table: user_id, device_uid (from @capacitor/device getId), installation_id (app-generated UUID kept in secure storage), platform, manufacturer, model, os_version, app_version, language, push_token, first_seen_at, last_seen_at, last_ip, status (active | blocked), status_reason.
  - The app registers or updates its device on login, on app start, and on push-token refresh.
- blocklist table: type (phone | device | ip | cidr), value, reason, expires_at, created_by.
- AccessGuard filter on every mobile API request, including login and register. It rejects disabled or blocked users, blocked devices, blocked phones, and blocked IPs/CIDR ranges with codes ACCOUNT_DISABLED, ACCOUNT_BLOCKED, DEVICE_BLOCKED, ACCESS_BLOCKED, plus MAINTENANCE and UPDATE_REQUIRED from app config.
- When an admin blocks or disables someone, revoke their tokens immediately and send a silent data push to their devices so the app re-checks its status within seconds.
- App behavior: on these codes, show a native full-screen state with an icon, the reason, and a "Contact support" button (UPDATE_REQUIRED shows an "Update" button to the Play Store). Blocked or disabled → sign out, but keep the encrypted local data on the device so it comes back if access is restored. The app calls `GET /api/v1/app/status` on start and resume when online.
- Document these limits: a user who stays offline can keep using local data until the app next connects; a factory reset produces a new device ID (phone and IP blocks cover that case).

### 19.3 Firebase setup — do it for me (I'm new to Firebase)
You have the Firebase CLI connected through MCP. Do as much as possible yourself:
1. Before anything else, ask me to confirm the final Android applicationId. Firebase registers the app with it, and it can't change after the Play Store upload.
2. Check the Firebase login. Create a project with display name "Tohobil" and project ID `tohobil`. Project IDs are global, so if it's taken use `tohobil-app` or the closest available ID and tell me. If I already have a project named Tohobil, use that.
3. Register the Android app with the applicationId and download `google-services.json` into `android/app/`. Add the Google Services Gradle plugin as Capacitor's push docs describe. Add the debug keystore SHA-1/SHA-256 now and document how to add the release ones later.
4. Make sure the Firebase Cloud Messaging API (HTTP v1) is enabled. The legacy FCM API is shut down — never use it or "server keys".
5. Server credentials: create a service-account private key with gcloud if it's available. Otherwise, write click-by-click instructions in docs/FIREBASE_SETUP.md and pause so I can download it. Store it at `api/writable/firebase/service-account.json` (gitignored), or let a super admin upload it in admin Settings. Never put it in the app, the React admin bundle, git, or any public folder.
6. Write docs/FIREBASE_SETUP.md for a beginner: what each piece is, where it lives, how to rotate the key, and how to add iOS later (APNs key upload, GoogleService-Info.plist, Notification Service Extension for images).

### 19.4 Push notifications — app side
- Use `@capacitor-firebase/messaging` (tokens and topics on Android and iOS) or a maintained equivalent.
- Ask for notification permission (Android 13+) with a friendly explanation screen first, at a sensible moment (after onboarding, never on first launch).
- Register the token with the server (`POST /api/v1/devices/register`, `PUT /api/v1/devices/push-token`) and handle token refresh. On logout, delete the token server-side and unsubscribe from topics.
- Subscribe to topics `all`, `lang_en` or `lang_bn` (switch when the language changes), and `android`.
- Native rendering on Android: a Kotlin messaging service that extends the plugin's service (so plugin events still fire) and builds notifications from data messages with NotificationCompat:
  - Small icon: monochrome `ic_stat_tohobil` generated from the logo. Accent color: brand teal #14B8A6.
  - Title and body: the server already picks the user's language.
  - Image: optional big picture, downloaded from the payload URL with a timeout. If the download fails, show text only.
  - Logo (large icon): none, the bundled app logo, or a custom logo URL (downloaded and rounded).
  - Channels: "Account and security" (high), "Announcements and offers", and "Reminders" (local). Each can be toggled in app settings and system settings.
  - Tap action: open the app, open a specific screen (deep link like `tohobil://reports`), or open a URL. Action buttons are optional.
- Foreground: show an in-app native-style banner instead of a system notification.
- Track opens with `POST /api/v1/push/opened` (queued offline if needed).
- In-app notification inbox: bell icon on Home with an unread badge. It lists every campaign and support reply, even when system notifications are off. Supports mark read, mark all read, and swipe to delete.
- Settings → Notifications: "Announcements and offers" toggle (marketing opt-in, synced to the server), "Account and security" (always on, info only), plus the local reminder toggles from section 8.
- Add a help article explaining how to allow Tohobil's notifications on phones that delay them for battery saving (Xiaomi, Oppo, Vivo, Realme, Tecno).

### 19.5 Push notifications — server side
- Use `kreait/firebase-php` (FCM HTTP v1) inside `FcmClient`.
- Send data messages with: campaign_id, title, body, image_url, logo_mode (none | app | custom), logo_url, action_type, action_value, channel. Keep the payload under 4 KB.
- Push images: the admin uploads an image → resized to 1024×512 JPEG under 300 KB → stored in `public/uploads/push/` (public on purpose; these are marketing images only) → the absolute HTTPS URL goes in the payload (LAN URL in dev).
- Targeting:
  - All users → topic sends (`lang_en` with English text, `lang_bn` with Bengali text). Store the broadcast once, not one row per user.
  - Single user, selected users, or a segment → per-device token sends in batches (up to 500 per call, run by the queue), with per-delivery status. Delete tokens that FCM reports as unregistered or invalid.
  - Respect marketing opt-out for announcements and offers. Security and account messages always go.
- Segments: platform, app version, language, country, sign-up date range, active within N days, inactive for N days, has push token, or a specific list (paste phone numbers or upload CSV).
- Queue: a jobs table (or codeigniter4/queue with its database handler) processed by cron every minute, with retries and backoff. Failed jobs appear in admin with a retry button.
- Scheduling: send now or at a chosen date/time (default timezone Asia/Dhaka, shown clearly).
- System pushes: new-device login alert, support reply, silent status check after block/disable, and the automations in 19.6.
- `php spark push:test --user=<id>` sends a test push.

### 19.6 Admin panel features
Design: modern and colorful, matching the app brand (teal→indigo accents, the same semantic colors), light and dark mode, collapsible sidebar, works on a phone too, English UI with i18n ready for Bengali, and a command palette (Ctrl/Cmd+K) to search users, devices, and pages. Every table has server-side pagination, sort, filters, a column chooser, and CSV export (if permitted). Every destructive action asks for confirmation. Dangerous ones (delete user, send to all users, create admin, change roles) also require re-entering the password.

Privacy rule (unchanged): admins never see users' financial records, amounts, notes, or uploaded files. They see profile info, devices, counts, and sizes only.

1. Dashboard
   - KPI cards:
     - users: total; new today, 7 days, 30 days; active (DAU, WAU, MAU from last_seen); disabled and blocked
     - devices: total and push-enabled
     - files: total files, total storage used, uploads today
     - messaging: push sent today and this month, open rate, OTP/SMS sent today
   - Charts: sign-ups per day, active users per day, uploads and storage growth, push sent vs opened, breakdowns by platform, app version, language, and country, and a weekly retention cohort table.
   - Lists: recent sign-ups, top users by storage (size only), recent admin activity, system alerts (failed jobs, cron not running, invalid Firebase credentials, low disk space).
   - Heavy stats are precomputed nightly into a daily_stats table so the dashboard loads instantly.
2. Users
   - List with search (name, phone, ID) and filters (status, platform, app version, language, country, sign-up range, last active, has push token).
   - User detail:
     - profile and photo, phone (verified or not), status history
     - devices, sessions, login history
     - storage used, file count, record counts (number of transactions and debts — never amounts), last sync
     - push history, support tickets, internal admin notes
   - Actions: disable (reason, optional until-date), enable, block (reason; also blocklists the phone), unblock, log out all sessions, verify phone manually, edit basic info, set a personal storage quota, send a push to this user, delete account (Super Admin permission, with grace period).
3. Devices and blocklists
   - Device list (model, OS, app version, user, last seen, IP) with block/unblock and a reason.
   - Blocklists for phones, devices, IPs, and IP ranges (CIDR), with optional expiry.
   - Suspicious activity: many accounts on one device, many failed logins or OTPs from one IP, bursts of sign-ups.
4. Push notifications
   - Composer:
     - Category: announcement | offer | update | security.
     - Text: title and body in English and Bengali (one or both).
     - Media: optional image upload; logo option (none | app logo | custom logo upload).
     - Tap action: open app | pick a screen | URL.
     - Target: single user | selected users | segment | all users.
     - Timing: send now or schedule.
   - Live preview: an Android phone mockup showing exactly how it will look with or without image and logo, in EN and BN, plus the estimated audience size.
   - "Send test to my device" before the real send (each admin links their own test device by phone number).
   - History: status (draft, scheduled, sending, sent, cancelled, failed), targeted, sent, failed, opened, open rate. Actions: view details, duplicate, cancel scheduled, save as template.
   - Templates library.
   - Automations (on/off rules using templates): inactive for N days; signed up but no records after 24 h; app version older than X ("Update available"); no sync for N days. Frequency caps so nobody gets more than N promotional pushes per week.
5. In-app announcements: a card on the app's Home screen (title, body, image, button) with target segment, start/end dates, and dismiss.
6. App config and remote control: minimum supported version (force update), latest version (soft update prompt), maintenance mode with message (test accounts exempt), feature flags (on/off, percentage rollout, or specific users), default storage quota, file size limits, rate limits, support phone/email/WhatsApp.
7. Support: in-app feedback becomes tickets (new/open/waiting/resolved, assignee, priority, internal notes). Replies send a push and appear in the user's in-app inbox. Canned replies.
8. Content: FAQ/help articles (EN/BN, categories, ordering), privacy policy and terms editor (published as web pages), account-deletion info page.
9. Files and storage: total files, total size, by type, uploads per day, storage per user (sizes only), quota overrides, orphan-file cleanup, disk usage.
10. SMS/OTP: gateway settings, send test SMS, SMS log (codes masked), daily counts, and estimated cost.
11. Security center: failed admin and user logins, rate-limit hits, blocked requests by reason, active admin sessions (revoke), optional admin IP allowlist.
12. System health: PHP, CodeIgniter, and MySQL versions; DB size; disk space; last run of each cron command; queue length and failed jobs (retry); recent error log lines (sanitized); Firebase credential check.
13. Audit log: every admin action (admin, action, target, before/after values, IP, time). Read-only, searchable, exportable, kept at least 1 year.
14. Admins, roles, permissions
   - Admins: create, edit, disable, delete, reset password, force 2FA, view sessions and login history.
   - Roles with a permission-matrix UI. Permissions include: dashboard.view, users.view, users.edit, users.disable, users.block, users.delete, devices.view, devices.block, blocklist.manage, push.view, push.send, push.send_all, push.automations, announcements.manage, app_config.manage, support.view, support.reply, content.manage, files.view, sms.view, sms.manage, security.view, system.view, audit.view, admins.manage, roles.manage, settings.manage, export.data.
   - Default roles: Super Admin (all permissions; can't be deleted or edited; at least one must always exist), Admin, Support, Marketing (push and announcements only), Viewer (read-only).
   - Every admin endpoint is protected by a server-side permission filter. The React UI also hides what an admin can't use, but hiding is not the security.
   - The first Super Admin is created with `php spark admin:create`. No default passwords anywhere.
15. Admin account security: email + password login, TOTP 2FA (required for Super Admin, can be enforced for everyone), lockout after repeated failures, password policy, session timeout, HttpOnly + Secure + SameSite=Strict session cookie, CSRF on every write, forgot password by email (SMTP settings), "log out other sessions".
16. Settings: app name, support contacts, SMTP, SMS gateway, Firebase credentials (upload and verify), timezone, file limits, quotas, data retention.

### 19.7 New mobile API endpoints
- Devices: `POST /api/v1/devices/register` · `PUT /api/v1/devices/push-token` · `DELETE /api/v1/devices/push-token`
- App status: `GET /api/v1/app/status` (user status, device status, maintenance, min/latest version, feature flags, active announcements)
- Notifications: `GET /api/v1/notifications` · `POST /api/v1/notifications/read` · `POST /api/v1/push/opened`
- Content and support: `GET /api/v1/content/faq` · `GET /api/v1/support/tickets` · `POST /api/v1/support/tickets/{id}/reply`

Feedback from section 13 now creates a support ticket.

### 19.8 Cron jobs (cPanel)
Custom spark commands (document their final names in docs/DEPLOY.md):
- Every minute: process the job queue (push batches and other jobs); dispatch scheduled pushes.
- Every 15 minutes: run automations.
- Daily: compute daily_stats; cleanup (expired OTPs, orphan files, deleted accounts past the grace period, expired blocklist entries); refresh exchange rates.

Each command records its last run time for System health and refuses to run from the web.

### 19.9 Tests for this update
- PHPUnit with CI4 testing tools:
  - AccessGuard for each block type
  - permission filter on every admin route (403 without permission)
  - admin 2FA and lockout, CSRF
  - push targeting and segment queries, scheduling, frequency caps
  - token cleanup on invalid FCM responses (mock FcmClient)
  - admin endpoints never return financial data
- App unit tests: status-code handling and notification payload parsing.

### 19.10 Milestones (replaces section 18)
1. Shell — done.
2. Core money — finish what's left.
3. Dena-Paona.
4. CodeIgniter 4 backend foundation:
   - project setup, migrations, auth (register, login, OTP dev driver, password reset)
   - profile with photo, devices, AccessGuard + blocklists, app status endpoint
   - app screens: onboarding, login, register, profile, and the blocked / disabled / maintenance / update-required states
5. Data sync.
6. Attachments and Document Vault.
7. Firebase and push: app side, server sender, queue, in-app inbox — tested end-to-end on a real phone.
8. Admin panel part 1: React shell and design, admin auth + 2FA, admins/roles/permissions, dashboard, users, devices and blocklists, audit log.
9. Admin panel part 2: push composer with live preview, history, templates, automations, announcements, app config, support tickets, content, files and storage, SMS, security center, system health, settings.
10. Planning: bills and recurring, budgets, goals.
11. Wealth: assets, multi-currency, net worth history.
12. Reports and smart features (old milestone 9).
13. Security and local notification settings (old milestone 10).
14. Branding, polish, and store docs (old milestone 11).
15. Advanced extras behind feature flags: receipt OCR, home-screen widget, shared books.

For backend milestones, also run `vendor/bin/phpunit` and `php spark migrate` on a fresh database.
