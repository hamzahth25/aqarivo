# AQARIVO

*Beyond Real Estate.* A real estate platform for the Middle East, built with PostgreSQL, Express, React, Node.js and TypeScript.

## What works today

| Area | Features |
|---|---|
| Marketplace | Homepage, search with filters and sorting, map, smart search, photos, 360 degree tours, price history, comparison of up to three properties |
| Customers | Saved properties, saved searches with alerts, viewing requests, messages with the owner, notifications |
| Accounts | Register as customer or property owner, sign in and out, profile, password change, avatar upload |
| Security | HttpOnly cookie sessions, CSRF tokens, role and ownership checks, login rate limit |
| Administration | Dashboard and statistics, user suspension, listing moderation and verification, reports, countries, cities, property types and amenities, plans, payments |
| Owners | Listing management with photos and review, viewing requests, messages, subscription plans with listing limits, Stripe **test-mode** checkout, featured listings, view analytics |
| Tools | Mortgage and investment calculators |
| App | English and Arabic (right to left), installable (PWA) with offline page, light and dark theme, phone to desktop layouts |

### Not built
- Password reset and email.
- AI assistant, AI recommendations and AI-written descriptions. Smart search uses Gemini when a key is set, and keywords otherwise.

## Set up on your computer

You need Node.js 24, Docker Desktop and Git. Run the commands from the project root.

```bash
# 1. Settings: copy the example, then fill in the password and the two secrets
cp backend/.env.example backend/.env          # PowerShell: Copy-Item backend\.env.example backend\.env

# 2. Database
docker compose --env-file backend/.env up -d

# 3. Backend
cd backend
npm install
npm run db:setup        # creates the tables and reference data; safe to run again
npm run dev             # http://localhost:5000/api/v1/health

# 4. Frontend, in a second terminal
cd frontend
npm install
npm run dev             # http://localhost:5173
```

## Demo

The quickest way to see everything: [docs/DEMO.md](docs/DEMO.md) creates a separate demo database with 19 invented
listings and an account for each role. To use your own database instead, create your own accounts:

1. Register two accounts at `http://localhost:5173/register`: one **Property owner** and one **Customer**. Use a password of at least 10 characters that you use nowhere else.
2. Make a third account an admin. Register it, then in `backend/` run (PowerShell):
   ```powershell
   $env:ADMIN_EMAIL="the-email-you-registered"; npm run db:setup; Remove-Item Env:ADMIN_EMAIL
   ```
3. Sign out and in again.

Optional sample data for the analytics charts (development only): see `database/seeds/002_demo_analytics.sql`.

For demos of Stripe, use test card `4242 4242 4242 4242`, any future date and any CVC. Setup is in [docs/API.md](docs/API.md).

## Tests

The tests in `backend/tests/*.test.cjs` start their own temporary database in Docker. The `*.test.ts` tests use a separate database, `aqarivo_test`, and are **skipped if it does not exist**. Create it once (PowerShell, from the project root):

```powershell
docker exec aqarivo-database-1 psql -U aqarivo_user -d aqarivo -c "CREATE DATABASE aqarivo_test"
cd backend; $env:POSTGRES_DB="aqarivo_test"; npm run db:setup; Remove-Item Env:POSTGRES_DB
```

```bash
npm test          # in backend/ (needs Docker running) and in frontend/
npm run build     # in backend/ and in frontend/
```

## Demo limitations
| Item | Effect |
|---|---|
| Not deployed yet | The demo runs locally; `render.yaml` and the steps are ready |
| Smart search | Keywords only, until a Gemini key is set |
| Payments | Stripe test mode only, and only after test keys are set; no real money |
| Subscriptions | One payment per period; no automatic renewal or refunds |
| Analytics | Counts page views, not unique visitors |
| Uploaded files | Stored on the server's disk; a free host erases them on restart |
| Language | Titles and descriptions stay in the language the owner wrote |
| Email | None: no verification or password reset; notifications appear only on the website |
| Offline | Shows an offline page; data needs a connection |

## Demo checklist
**Before**
- [ ] Demo database ready ([docs/DEMO.md](docs/DEMO.md)); backend and frontend running
- [ ] Stripe keys set and `stripe listen --forward-to localhost:5000/api/v1/payments/webhook` running (or say payments are not configured)
- [ ] Sign in to each account once beforehand (5 wrong passwords lock sign-in for 15 minutes; restarting the backend clears it)

**Show, in this order**
- [ ] Guest: homepage, search, map, property details with the 360 degree tour, comparison
- [ ] Customer: save a property, message the owner, book a viewing
- [ ] Owner: answer in a second browser window (it updates live), confirm the viewing, submit a listing
- [ ] Register and sign in; edit the profile
- [ ] Owner: plans, test payment, featured listings, analytics
- [ ] Calculators
- [ ] Admin: approve the submitted listing, then dashboard, statistics, users, reports, plans and payments
- [ ] Arabic, dark theme, phone width, install the app, offline page

**After**
- [ ] Remove demo data if the database is shared

## Project structure
| Folder | Contents |
|---|---|
| `backend/` | REST API: routes, controllers, services, validators, tests |
| `frontend/` | React app |
| `database/` | Schema and seed data |
| `docs/` | [API notes](docs/API.md), [marketplace API](docs/API-PROPERTIES.md), [how the modules work together](docs/INTEGRATION.md), [demo](docs/DEMO.md), [OpenAPI](docs/openapi.yaml), [database diagram](docs/ERD.md), presentation |

## Team
| Member | Role | Work |
|---|---|---|
| Hamza | Developer 1: Real estate and discovery | Project setup, Docker, database schema and reference data, properties, photos, maps, search, smart search, tours, price history, homepage |
| Mohammad Alhanafi | Developer 2: Users and communication | Authentication, roles, CSRF, login limit, ownership checks, profile and avatar |
| Tarek Al Abed | Developer 3: Business and administration | Admin, reports, reference data, plans, Stripe, featured listings, analytics, calculators, PWA and themes, security tests, deployment setup, documentation |

**Final integration (December 2026).** These parts were not built in the members' own branches. They were added while
the three modules were joined on `integration/final-delivery`. Hamza directed this work and it was carried out with an
AI assistant (Claude Code); the commits are under Hamza's name. It covers joining the modules, and: favorites, saved searches and
alerts, comparison, viewings, messages, notifications and live updates; Arabic on the team pages; the demo database;
and the fixes listed in that branch's history.

Work is tracked in Jira (project AQR) with one branch and pull request per task into `dev`.
