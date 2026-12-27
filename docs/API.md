# AQARIVO API

Behaviour notes by feature. The machine-readable reference for every endpoint is [openapi.yaml](openapi.yaml); setup is in the [README](../README.md).

Base URL: `/api/v1`. JSON only. Success: `{ "success": true, "data": ..., "meta"?: ... }`.
Error: `{ "success": false, "message": "...", "code"?: "...", "errors"?: [{ "field", "message" }] }`.

The marketplace (properties, photos, search) has its own page: [API-PROPERTIES.md](API-PROPERTIES.md).

## Authentication

`POST /auth/login` sets two cookies: `accessToken` (HttpOnly) and `csrfToken`. Browsers send the second one back in the header
`X-CSRF-Token` with every POST, PUT, PATCH and DELETE. Other clients can send `Authorization: Bearer <JWT>` without a CSRF token.
The user is re-read from the database on every request, so a suspension takes effect immediately.

Postman stores the cookies but does not copy `csrfToken` into the header; do that yourself, and use the same host name
(for example `localhost`) for every request. In development, a `CSRF_TOKEN_MISSING` answer has a `diagnostics` field that
says which cookie or header was absent. It never contains token values and is left out in production.

| Status | Code | Meaning |
|---|---|---|
| 401 | `UNAUTHENTICATED` / `INVALID_TOKEN` | No token, or token invalid/expired |
| 403 | `ACCOUNT_SUSPENDED` | The account is suspended |
| 403 | `FORBIDDEN` | Signed in but not an admin |

## Admin: users and listing moderation (AQR-54)

All routes below require an **admin**.

### `GET /admin/users`
Query: `page` (1+), `limit` (1-100, default 20), `role` (`customer|owner|admin`), `status` (`active|suspended`), `q` (name or email).
Returns `data` (users, never the password hash) and `meta: { page, limit, total }`.

### `PATCH /admin/users/:id/status`
Body: `{ "status": "active" | "suspended" }`.
- 400 `SELF_ACTION`: you cannot change your own status.
- 403 `ADMIN_PROTECTED`: admin accounts cannot be suspended here.
- 404 `NOT_FOUND`, 409 `NO_CHANGE` (already in that status).

### `GET /admin/properties`
Query: `status` (`draft|pending|approved|rejected|archived`, default `pending`, oldest first), `verified` (`true|false`), `q` (title), `page`, `limit`.

### `GET /admin/properties/:id`
One listing with owner, city/country, images and amenities. 404 `NOT_FOUND`.

### `PATCH /admin/properties/:id/moderation`
Body: `{ "action": "approve" | "reject" | "verify" | "unverify" | "archive", "note"?: string (max 1000) }`.

| Action | Allowed when | Effect |
|---|---|---|
| `approve` | `pending` | status `approved`; saves reviewer, time, note |
| `reject` | `pending` | status `rejected`; **note required**; clears badge and promotion |
| `archive` | any except `archived` | status `archived`; **note required**; clears badge and promotion |
| `verify` | `approved`, not yet verified | sets `verified_by` / `verified_at` |
| `unverify` | verified | clears the badge |

Errors: 400 `NOTE_REQUIRED`, 409 `INVALID_TRANSITION` / `ALREADY_VERIFIED` / `NOT_VERIFIED`, 404 `NOT_FOUND`.
The owner receives a `property_review` notification (approve, reject, archive, verify) in the same transaction.
The row is locked while it changes, so two admins acting at once cannot both succeed.

## Property reports (AQR-55)

### `POST /reports` (any signed-in user)
Body: `{ "propertyId": 1, "reason": "...", "details"?: "max 1000" }`.
`reason` is one of: `Misleading information`, `Fake or duplicate listing`, `Wrong price`, `Property not available`, `Inappropriate content`.
Returns 201 with the report (no owner or other users' data).
- 400 `OWN_LISTING`; 404 `NOT_FOUND` (missing, not approved, or owner suspended)
- 409 `ALREADY_REPORTED`: one open report per user and listing
- 429 `RATE_LIMITED`: 10 per 15 minutes per account

### `GET /admin/reports` (admin)
Query: `status` (`pending|reviewing|resolved|dismissed`), `page`, `limit`. Open reports first, oldest first.

### `PATCH /admin/reports/:id` (admin)
Body: `{ "status": "reviewing" | "resolved" | "dismissed", "note"?: "max 1000" }`.
A note is required to resolve or dismiss (400 `NOTE_REQUIRED`). Closed reports cannot change (409 `INVALID_TRANSITION`).
Resolving a report does not change the listing; use the moderation endpoint to archive it.

## Reference data (AQR-56)

Countries, cities, property types and amenities. Everything is bilingual (`nameEn`, `nameAr`; the Arabic name must contain Arabic letters).

### Public reads (no sign-in)
`GET /countries`, `GET /cities?countryId=`, `GET /property-types`, `GET /amenities`. Sorted by English name.

### Admin management
Each of `countries`, `cities`, `property-types`, `amenities` has, under `/admin/<name>`:
`GET` (adds `usage_count`), `POST`, `PATCH /:id`, `DELETE /:id` (204). All require the admin role.

| Resource | Create / update body |
|---|---|
| countries | `code` (2 letters), `nameEn`, `nameAr`, `currency` (3 letters). Codes are upper-cased. |
| cities | create: `countryId`, `nameEn`, `nameAr`. Update: names only; a city cannot change country. |
| property-types, amenities | `nameEn`, `nameAr`, `slug` (optional; built from the English name; lowercase, digits, single dashes) |

Errors: 400 validation, 400 `UNKNOWN_COUNTRY`, 404 `NOT_FOUND`,
409 `DUPLICATE` (same code/slug, or the same English name ignoring case, in the same country for cities),
409 `IN_USE` (deleting a country that has cities, or a city, property type or amenity that properties use).
`usage_count` is the number of dependent rows (cities for a country, properties otherwise); the screen disables Delete when it is above 0.

## Subscription plans and limits (AQR-57)

### `GET /subscription-plans` (public)
Active plans, cheapest first: `id, code, name_en, name_ar, price (number), currency, duration_days, listing_limit, featured_limit, is_active`.

### Admin: `/admin/subscription-plans`
- `GET`: every plan, with `subscriber_count` (owners with an active, unexpired subscription).
- `POST`: `{ code, nameEn, nameAr, price, durationDays, listingLimit, featuredLimit, isActive? }`.
- `PATCH /:id`: any of `nameEn, nameAr, price, durationDays, listingLimit, featuredLimit, isActive`. The code never changes.
- No DELETE: switch a plan off with `isActive: false`, because subscriptions refer to it.

Rules: `featuredLimit <= listingLimit` (400 `INVALID_LIMITS`); price has at most 2 decimals; names are bilingual; duplicate code or name ignoring case is 409 `DUPLICATE`.
The `free` plan cannot be switched off or given a price (400 `FREE_PLAN_LOCKED`).
Changes affect new purchases only: a subscription keeps the price and limits it was bought with.
Lowering a limit never removes existing listings; it only blocks new ones.

### `GET /subscriptions/me` (owner)
`{ plan: {code, name}, subscription_id, ends_at, limits: {listings, featured}, usage: {listings, featured}, remaining: {...} }`.
An owner with no active subscription gets the `free` plan (`subscription_id` and `ends_at` are null).
Expired subscriptions are marked `expired` the next time limits are read, so no scheduled job is needed.

### Enforcing limits (for the listings and featured code)
`backend/src/services/subscriptions-service.ts` exports two checks. Call them **inside your own transaction**, with the same client, just before the change:
- `assertListingQuota(client, ownerId)`: before a listing becomes `pending` (or is created as pending). Throws 403 `LISTING_LIMIT_REACHED`.
- `assertFeaturedQuota(client, ownerId, until)`: before setting `featured_until`. Throws 403 `FEATURED_NOT_INCLUDED` / `FEATURED_LIMIT_REACHED`, or 400 `PROMOTION_EXCEEDS_SUBSCRIPTION` when `until` is after the subscription ends.

Both lock the owner's row (`FOR NO KEY UPDATE`, so a notification insert for the same owner is not blocked), so two requests sent at the same moment take turns. **Lock order: owner row first, then the property row.** Moderation locks the property row and then inserts a notification, which only needs a key-share lock on the owner, so no deadlock is possible.
Listings in status `pending` or `approved` use up the listing limit; drafts, rejected and archived do not.
A listing uses a featured slot while it is `approved` and `featured_until` is in the future.

## Stripe test-mode payments (AQR-61)

### Setup (test mode only)
1. Create a free Stripe account and stay in **Test mode**. In Developers, API keys, copy the secret key (`sk_test_...`).
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `stripe login`.
3. Forward Stripe's events to your API: `stripe listen --forward-to localhost:5000/api/v1/payments/webhook`. It prints a signing secret (`whsec_...`).
4. Add both to `backend/.env` (never commit them), then restart the backend:
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```
A live key (`sk_live_...`) is refused at startup. Without the two values the API still runs; checkout and the webhook answer 503 `PAYMENTS_NOT_CONFIGURED`.
Test card: `4242 4242 4242 4242`, any future date, any CVC. To see a failure use `4000 0000 0000 0002` (declined).

### `POST /subscriptions/checkout` (owner, CSRF token)
Body: `{ "planId": 2 }`. Nothing else is accepted: an `amount` or `price` is a 400.
The server reads the plan (active, price above $0.50), saves a `pending` subscription with the plan's price and limits, creates a Stripe Checkout session for that amount and returns `{ url }`. The browser goes to `url`.
Errors: 404 `NOT_FOUND` (unknown or inactive plan), 400 `FREE_PLAN`, 400 `PRICE_TOO_LOW`, 502 `PAYMENT_PROVIDER_ERROR` (Stripe failed; the pending subscription is cancelled), 503 `PAYMENTS_NOT_CONFIGURED`, 429 `RATE_LIMITED` (10 per 15 minutes per account).
Stripe sends the browser back to `/owner/subscription?checkout=success` or `?checkout=cancelled`. The return page is not proof of payment: only the webhook activates a plan.

### `POST /payments/webhook` (Stripe only)
No sign-in and no CSRF token; the `Stripe-Signature` header is checked against the raw body with `STRIPE_WEBHOOK_SECRET` (400 `INVALID_SIGNATURE` otherwise, including old timestamps). Handled events:
- `checkout.session.completed` and `checkout.session.async_payment_succeeded` with `payment_status = paid`: the amount and currency Stripe reports must equal what was saved (otherwise the payment is marked `failed`, nothing is activated, and the mismatch is logged). Then, in one transaction with the owner row locked: the owner's current active plan ends, the pending one becomes `active` for `duration_days`, the payment becomes `paid`, and the owner gets a `subscription` notification.
- `checkout.session.expired` and `checkout.session.async_payment_failed`: a pending payment becomes `failed` and its subscription `cancelled`. A payment that is already paid is never undone.
- Anything else is acknowledged and ignored.
Repeated or simultaneous deliveries of the same event are safe: a settled payment is left as it is.
A new plan starts when it is paid and replaces the current one straight away; unused days of the old plan are not carried over.

### `GET /payments` (owner)
The signed-in owner's own payments, newest first. Query: `page`, `limit` (max 100). Each row: `id, amount, currency, status (pending|paid|failed|refunded), paid_at, created_at, reference, plan_code, plan_name`. `reference` is Stripe's payment id (or the checkout session id while pending). No card data is ever stored or returned. `meta` has `page, limit, total, total_pages`.

## Featured listings (AQR-62)

Promotion lives in `properties.featured_until`: a listing is featured while that date is in the future. Nothing needs to run to expire it. Every query compares with `now()`, so an ended promotion stops showing and stops using quota by itself.

### `GET /featured-properties` (public, no sign-in)
What the marketplace shows as promoted right now. Query: `limit` (1-50, default 12). Newest promotions first. `Cache-Control: public, max-age=60`.
A listing appears only while ALL of these hold: promotion not ended, listing `approved` and `available`, owner `active`, and the owner has an active, unexpired paid subscription with featured placements.
Each card: `id, title, price, currency, listing_type, rent_period, area_sqm, bedrooms, bathrooms, city_en, city_ar, country_en, country_ar, property_type, property_type_en, property_type_ar, verified, featured_until, cover_url`. No owner details.

### Owner controls (owner role)
- `GET /featured-properties/mine`: `{ quota: { plan, limit, used, remaining, ends_at, max_days }, listings: [...] }`. Listings are the owner's approved ones with `is_featured` and `featured_until`. `max_days` is the longest promotion allowed now (at most 30, and never past the subscription end; 0 on the free plan).
- `POST /featured-properties` (CSRF token): `{ "propertyId": 1, "days": 7 }`, `days` 1-30. The end date is set by the server; any other field is a 400. Returns 201 with `{ id, featured_until }`.
  - 404 `NOT_FOUND`: not your listing, or it does not exist.
  - 400 `NOT_ELIGIBLE`: not `approved`, or sold/rented.
  - 409 `ALREADY_FEATURED`.
  - 403 `FEATURED_NOT_INCLUDED` (plan has none, e.g. free), 403 `FEATURED_LIMIT_REACHED`.
  - 400 `PROMOTION_EXCEEDS_SUBSCRIPTION`: the end date would pass the subscription's end.
- `DELETE /featured-properties/:propertyId` (CSRF token): ends the promotion and frees the slot. 204; repeating it is safe; 404 for someone else's listing.

A promotion also ends when moderation rejects or archives the listing. Hamza's code clears `featured_until` when the owner edits, submits or archives a listing.

## Owner analytics (AQR-63)

**What is counted:** rows in `property_views`, one row per page view. A person who opens a listing five times is five views. The numbers are **never unique visitors**, and the API says so in `metric`. The screens say it too.
**Who writes the rows:** the property pages (Hamza): one row when a public listing is opened, not for the owner's own visits, with rate limiting on that side. This module only reads them, so the charts stay empty until that recording is merged, or until you load the demo data below.

### `GET /owner/analytics` (owner only)
Query: `days` = `7`, `30` (default) or `90`; `property_id` (optional) to narrow everything to one listing. Anything else is a 400.
Always sent with `Cache-Control: private, no-store`.
```
{ period:  { days, from, to },                       // UTC days, YYYY-MM-DD
  metric:  { name: "views", counts: "view events", unique_visitors: false },
  property:{ id, title } | null,                     // set when property_id was sent
  totals:  { views_period, views_all_time, listings },
  daily:   [ { date, views } ],                      // one row per day, oldest first, empty days are 0
  listings:[ { id, title, status, availability, views_period, views_total, last_viewed_at } ] }
```
`listings` is the owner's non-draft listings, most viewed in the period first (at most 100).
**Privacy:** every query is limited to the signed-in owner's own listings. Another owner's `property_id` (or a missing one) is `404 NOT_FOUND`, so its existence is not revealed. Nothing says who viewed: no user ids, names or emails. Admins and customers get 403 (the platform-wide numbers are a separate admin feature).

### Demo data for the charts
`database/seeds/002_demo_analytics.sql` creates four approved `[Demo] ...` listings for one existing owner, with 60-200 guest views each spread over 90 days. It adds no accounts and can be run again safely. The Analytics screen tells the owner when demo listings are present.
```
Get-Content database\seeds\002_demo_analytics.sql | docker exec -i aqarivo-database-1 psql -v owner_email=owner@test.local -U aqarivo_user -d aqarivo
```
The removal commands are at the top of the file.

## Admin dashboard (AQR-64)

All of these are admin-only (`401` signed out, `403` for owners and customers) and sent with `Cache-Control: private, no-store`.

### `GET /admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD`
Platform statistics. Dates are UTC days and both are optional (default: the last 30 days, ending today). `400` for a bad date, `from` after `to`, or a range over 366 days.
All figures come from one consistent database snapshot, so the totals always add up to their parts.
- "Now" figures ignore the range: `users` (total, customers, owners, admins, suspended), `listings` (total, verified, featured_now, `by_status`), `reports` (total, open, `by_status`), `subscriptions` (active, `by_plan`), `payments.pending/refunded`.
- Range figures: `users.new_in_period`, `listings.new_in_period`, `reports.new_in_period`, `subscriptions.started_in_period`, `payments.paid_in_period`, `revenue_in_period`, `failed_in_period`, `views.in_period`.
- `daily`: one row per day in the range, zero-filled: `date`, `new_users`, `new_listings`, `views`, `revenue`. The daily values add up to the matching `*_in_period` totals.
- Views are view events, not unique visitors (`metric.unique_visitors` is `false`). Revenue is USD from paid payments.

### `GET /admin/payments?page=&limit=&status=`
Every payment, newest first: `id, amount, currency, status, paid_at, created_at, reference, plan_code, plan_name, owner_id, owner_name, owner_email`. `status` is one of `pending, paid, failed, refunded`; `limit` is 1 to 100. No card data is stored or returned.

### Pagination
`meta` of `GET /admin/users`, `/admin/properties`, `/admin/reports` and `/admin/payments` now also has `total_pages` (at least 1).

## Favorites, saved searches, viewings, messages and notifications

Everyone sees only their own data. Another user's item answers 404.

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/favorites`, `/favorites/ids` | customer | Saved properties that are public now; only their IDs |
| PUT, DELETE | `/favorites/:id` | customer | Save or remove a property. Repeating it changes nothing. |
| GET, POST | `/saved-searches` | customer | List; save `{ "name", "filters" }`, up to 30 |
| PATCH, DELETE | `/saved-searches/:id` | customer | `{ "alerts_enabled": false }`; delete |
| GET | `/appointments` | customer, owner | My requests, or requests for my properties |
| POST | `/appointments` | customer | `{ "property_id", "starts_at", "note"? }` for a 30-minute viewing |
| PATCH | `/appointments/:id` | customer, owner | `{ "status" }`, see below |
| GET | `/conversations` | customer, owner | My conversations with the last message and the unread count |
| POST | `/conversations` | customer | `{ "property_id" }`. Returns the existing conversation if there is one. |
| GET, POST | `/conversations/:id/messages` | both members | `?limit=50&before=<message id>`; send `{ "body" }` |
| PATCH | `/conversations/:id/read` | both members | Mark the other person's messages as read |
| GET | `/notifications`, `/notifications/unread` | signed in | My notifications, newest first; unread counters |
| PATCH | `/notifications/:id`, `/notifications` | signed in | Mark one or all as read |

- `filters` are the search parameters of `GET /properties` as text, for example `{ "listing_type": "rent" }`.
- Viewing: `pending` → `confirmed` or `rejected` (owner) → `completed` (owner, after it ended). Both sides can cancel a confirmed viewing.
- 409 codes: `ALREADY_REQUESTED`, `TIME_TAKEN` (another viewing is confirmed then), `INVALID_TRANSITION`, `RECIPIENT_UNAVAILABLE`, `SEARCH_LIMIT`, `OWN_PROPERTY`.
- Limit: 60 changes per account in one minute.

**Live updates.** The website opens a Socket.IO connection (WebSocket only) with the session cookie. Events: `message`
(`{ "conversationId" }`), `appointment` and `notification`. They carry no content; load it through the API.

## Security, deployment and final QA (AQR-66)

### What the automated tests check
- `backend/tests/security.test.ts`: every business and admin route refuses signed-out, forged, wrong-role and suspended requests; cookie writes need a valid CSRF token; security headers, CORS and error responses; live Stripe keys refused; no `.env` or key in tracked files.
- `payments.test.ts`: webhook signature (missing, wrong, altered, replayed) and idempotency. `subscriptions.test.ts`, `featuredProperties.test.ts`: plan limits under concurrency.
- Frontend: calculators, admin screens, access redirects, theme, manifest and service worker caching.
- A new protected route must be added to the lists in `security.test.ts`.

### Deployment checklist
- `NODE_ENV=production` and HTTPS. Cookies are only marked `Secure` in production.
- Serve the frontend and the API under **one site** (for example a reverse proxy that serves `/api` from the same host). The frontend reads the `csrfToken` cookie, which it cannot do if the API is on an unrelated domain.
- In production Express trusts one proxy hop, so rate limits see the visitor's address. The proxy must also pass WebSocket connections on `/socket.io`.
- New long random `JWT_SECRET`, `CSRF_SECRET` and database password, set in the host's secret settings, never committed.
- `FRONTEND_ORIGIN` = the public frontend URL; build the frontend with `VITE_API_URL=<public API URL>/api/v1`.
- Stripe stays in test mode. Register `<API URL>/api/v1/payments/webhook` in Stripe and copy its `whsec_` secret.
- The web server must answer unknown paths with `index.html`, and must not cache `service-worker.js`.
- Run `npm audit --omit=dev` in both folders.

### Manual checks before a release
- [ ] Register, sign in, sign out; a suspended account cannot sign in.
- [ ] Admin: approve and reject a listing, resolve a report, edit a plan, filter payments.
- [ ] Owner: buy a plan with test card `4242 4242 4242 4242` with `stripe listen` running; the plan changes once.
- [ ] Owner: feature a listing and remove it; open Analytics.
- [ ] Phone width: no page scrolls sideways; menu opens; tables scroll inside their box.
- [ ] Both themes readable; install the app; offline shows the offline page.

## Running the tests

`npm test` in `backend/`. The database tests use the `aqarivo_test` database (never the dev one) and are skipped if it does not exist:
see the README for how to create it.

## Deploying the demo (AQR-67)

One Render web service serves both the website and the API from one address, so the sign-in cookies work without cross-site settings. `render.yaml` describes it; `backend/src/scripts/setup-database.ts` creates the schema and reference data on the first start.

1. Merge the work to deploy into `dev`.
2. In the Render dashboard: **New > Blueprint**, pick this repository and the `dev` branch. Render needs access to the repository; its owner may have to grant it.
3. Leave the Stripe and `ADMIN_EMAIL` fields empty for the first deploy, then **Apply**.
4. Smoke test: `node backend/scripts/smoke-test.mjs https://<your-service>.onrender.com`
5. Admin: register on the site first, then set `ADMIN_EMAIL` to that address and redeploy. Remove the variable afterwards.
6. Stripe (optional, **test mode only**): add a webhook for `https://<your-service>.onrender.com/api/v1/payments/webhook` with the events `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`, then set `STRIPE_SECRET_KEY` (`sk_test_...`) and `STRIPE_WEBHOOK_SECRET` (`whsec_...`). Live keys are refused, so no real money can be charged.

Deploys are manual (**Manual Deploy > Deploy latest commit**). Later schema changes need a new migration and a line in the setup script: it only creates the schema in an empty database.

### Limits of the free demo
| Item | Effect |
|---|---|
| Stripe not configured | Checkout answers "not configured"; everything else works |
| Free web service | Sleeps when idle; the first visit can take about a minute |
| Uploaded files | Stored on the server's disk and erased on restart or redeploy |
| Free database | Expires after a limited period; see Render's current terms |
