# How the modules work together

For the team: which part is shared, where it lives, and which rule it follows.

## Who owns what

This shows who is responsible for each area, not who wrote every part. Favorites, saved searches, comparison, viewings,
messages and notifications belong to Hanfi's module but were built during the AI-assisted final integration; see the
[README](../README.md#team).

| Area | Owner |
|---|---|
| Properties, photos, search, map, smart search, tours, price history, views, owner listings, homepage | Hamza |
| Accounts, roles, CSRF, profile, favorites, saved searches, comparison, viewings, messages, notifications | Hanfi |
| Admin, moderation, reports, reference data, plans, payments, featured listings, analytics, calculators | Tarek |

## Shared parts of the API

| Need | Use | File in `backend/src` |
|---|---|---|
| Who is signed in | `authenticate`, then `req.user` | `middlewares/auth.ts` |
| Role check | `requireRole("owner")` | `middlewares/authorize.ts` |
| Protect a change | `csrfProtection`. `csrfForSignedIn` where guests are allowed too. | `middlewares/csrf-protection.ts` |
| An error reply | `throw new AppError(status, message, code)` | `utils/apiResponse.ts` |
| Several changes that belong together | `inTransaction` | `utils/transaction.ts` |
| Contact or book a listing | `getContactableProperty(id, userId)` | `services/properties.service.ts` |
| Listing limit | `assertListingQuota(client, ownerId)` | `services/subscriptions-service.ts` |
| Tell a user something | `notify`, inside the transaction of the change | `services/notifications-service.ts` |
| Refresh open pages | `sendToUser`, after the transaction | `realtime/socket.ts` |

## Rules

**Public listings.** A listing is public when it is `approved` and `available` and its owner is active.
The rule is in `repositories/propertyVisibility.ts` only. Suspending an owner hides their listings;
activating them shows the listings again.

**Listing limit.** `pending` and `approved` listings count. Drafts are free. The limit is checked when the
owner submits a listing.

**Locks.** Lock the owner row first and the property row second. Lock users with `FOR NO KEY UPDATE`, never
`FOR UPDATE`: inserting a notification needs a shared lock on the same row, and the two would wait for each other.

**Photos.** Property photos are in `backend/storage/properties` and are sent only by `GET /media`, which checks
who may see them. Only avatars are in the public folder `backend/uploads/avatars`.

**Live updates.** Socket.IO only says that something changed. The page then loads the data through the API,
so the API's access checks always apply. Only the website in `FRONTEND_ORIGIN` can connect.

**Alerts.** They are sent when an admin approves a listing, because an edited listing is public again only then:
customers who saved it hear about a new price, and matching saved searches get one alert per listing.

## Website

| Part | File in `frontend/src` |
|---|---|
| All routes | `routes/AppRoutes.tsx` |
| API client | `services/api.ts` |
| Signed-in user | `context/AuthContext.tsx` |
| Unread counters, favorites, live updates | `context/MemberProvider.tsx` |
| Dashboard frame and menu | `components/layout/DashboardLayout.tsx` |
| Arabic | `t('English', 'العربية')` from `useLocale`, or a line in `utils/arabic.ts` for the dashboard pages |

The website and the API share one address, so sign-in cookies work without extra settings. In development
the Vite proxy does this. In production the API serves the built website.

Tailwind classes work in `pages`, `components`, `routes` and `context`. The marketplace has its own CSS, which
applies only inside `.market`.

## Ideas that need a team decision

Nothing below is built. Each needs a new migration; `001` never changes.

- `areas` table for districts inside a city.
- `tour_url`, a link to an external virtual tour.
- `first_published_at`, to sort by publication date. "Newest" uses the creation date today.
