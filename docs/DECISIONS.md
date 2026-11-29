# Decisions

Judgment calls made while building Tohobil, and why. Newest at the top of each section.

## Server and sync

- **PUT, PATCH and DELETE travel as POST.** The production host (LiteSpeed with a web application firewall) answers those methods with 403 before PHP runs. The app and the admin site send them as `POST` with `X-HTTP-Method-Override`, and `api/public/index.php` restores the real method before routing. Only `PUT`, `PATCH` and `DELETE` can be restored, and only from `POST`.
- **One global sync revision counter.** Revisions used to be counted per user, so rows in a shared book could not be ordered against the reader's own rows. `sync_revision_counter` now issues every revision. It started at the highest existing per-user value, so existing client cursors stayed valid. Pull returns rows the user owns plus rows in books they are a member of. Accepting an invitation resets the app's pull cursor to 0 once so the book's history arrives.
- **A viewer's write is rejected with `ROLE_VIEWER_CANNOT_EDIT`**, not the generic `OWNERSHIP_MISMATCH`, so the app can tell the person why.
- **Retention uses `user_activity_days`.** `last_seen_at` alone cannot produce weekly cohorts. Every authenticated request records one row per user per day (`INSERT IGNORE`). The table was seeded from each user's sign-up day and last-seen day.
- **Admin CSV exports need `export.data`** and prefix cells that start with `= + - @` so spreadsheets do not run them as formulas. The devices list no longer returns push tokens; it returns `has_push` instead.

## Text-message codes

- **Off by default, switched from Admin → SMS.** There is no gateway yet. The `log` driver writes the message to the log and always issues `123456`. It refuses to run in production, because a fixed code there would let anyone reset any password. A real gateway implements `App\Services\Sms\SmsGateway`.
- **Reset answers the same for unknown phones**, so the endpoint cannot be used to find accounts. Codes expire after 10 minutes and lock after 5 wrong guesses. Requests are rate-limited per phone and per IP.
- **While SMS is off** the app hides "Forgot password?" and phone change, and account deletion (in the app and on the web page) uses the password.

## Money and records

- **Reconcile writes an income or expense in a system "Balance adjustment" category**, not a new transaction type. The local SQLite `transactions` table only allows `income`, `expense` and `transfer` (a CHECK constraint), and rebuilding that table on people's encrypted databases is a larger risk than the benefit. Reports, budgets and monthly totals leave this category out, and category pickers hide it.
- **Month start day applies everywhere a month is counted**: Home's this-month figures, budgets, reports and the Transactions "this month" filter.
- **Number display settings** (Bengali digits, lakh/thousand grouping) live in `localStorage` because the money formatter must read them synchronously. Digits default to the language: Bengali digits in Bangla, ASCII in English. An i18n post-processor applies the same digits to numbers inside translated sentences.
- **Quick Add picks the transaction id before saving** so attachments can link to it while the form is open. The repository therefore treats an id as an edit only when that record exists.
- **Attachment de-duplication is per record.** Adding the same file (same SHA-256) twice to one record is refused. Sharing one stored copy across records was not done: deleting one record would remove the other record's file.
- **Downloaded attachments are an LRU cache** with a size limit chosen in Settings → Storage (100 MB to 1 GB, default 250 MB). Originals stay on the server.

## App behaviour

- **Exports use the share sheet on phones.** Android's WebView ignores `<a download>`, so CSV, Excel, data export and "save a copy" write to the app cache and open the share sheet, where Files and Drive are choices.
- **Push permission is asked once after sign-in and quick setup**, through an explanation sheet. The system dialog appears only after the person taps "Turn on notifications".
- **Quick setup shows only for an empty book** (one cash account at zero, no records). Restored accounts skip it.
- **Plugins.** In-app update, in-app review and app shortcuts are built in the app (`InAppUpdateBanner`, `InAppReviewModal`, `res/xml/shortcuts.xml`) instead of the suggested Capawesome plugins. Push uses `@capacitor-firebase/messaging`. Excel export writes SpreadsheetML (`.xls` XML) instead of bundling SheetJS, which keeps the app smaller.
- **System bars plugin is named `TohobilSystemBars`.** Capacitor 8 ships a plugin called `SystemBars`; the old name collided with it.
- **Tablet layout** puts Dena-Paona's people list and person detail side by side at 900 px and wider. Other screens widen to 1200 px.

## App size

The release APK went from 64 MB to under 9 MB:

- **Receipt OCR uses Google Play services ML Kit** (`play-services-mlkit-text-recognition*`) instead of the bundled `com.google.mlkit:text-recognition*` libraries the Capacitor plugin pulls in. The classes are the same; Play services downloads the model on the phone (requested at install through the `com.google.mlkit.vision.DEPENDENCIES` manifest entry). This removed about 45 MB of native code per CPU type. Phones without Play services cannot use receipt scanning, which is behind a feature flag anyway.
- **Release builds ship ARM only** (`arm64-v8a`, `armeabi-v7a`). x86 is only for emulators, which use debug builds.
- **R8 shrinking and resource shrinking are on.** Keep rules for our own classes and plugin packages are in `android/app/proguard-rules.pro`; Capacitor's own rules come with the library. After changing plugins, test push, export/share, the database and OCR on a release build.
- An Android App Bundle (`./gradlew bundleRelease`) lets Google Play send each phone only its own CPU type and screen density, so the download is smaller still.

## Design

- **One bright element per screen.** The balance card carries the brand gradient; the rest of the chrome stays neutral. Weights are 400 to 600, without negative letter spacing on small text.
- **The centre tab is a 52 px "+" circle without a label.** Bengali labels at large system font sizes pushed the old raised button out of the tab bar. The floating "Add" button was removed because it covered content and duplicated the tab.
- **Sign in, create account and reset share one screen**: brand gradient header and a sheet with Sign in / Create account tabs. The header shrinks on the longer forms.
- **The developer credit** ("Developed by Moshiur Rahman" / "তৈরি করেছেন মশিউর রহমান") appears on the sign-in screen, at the foot of More and Settings, and in About.
