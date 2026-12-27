# Marketplace API

Properties, search, map, photos and price history.

Base URL: `http://localhost:5000/api/v1`

You can try every request with the
[Postman collection](postman/AQARIVO-Marketplace.postman_collection.json).

## How replies look

Success:

```json
{ "success": true, "data": {} }
```

A list with pages also has:

```json
"meta": { "page": 1, "limit": 20, "total": 45, "total_pages": 3 }
```

Error:

```json
{ "success": false, "message": "Property not found", "code": "NOT_FOUND" }
```

Validation errors also have an `errors` list with details.
Some errors have a `code`:

| Code | Meaning |
|---|---|
| `NOT_FOUND` | The listing or photo does not exist, or is hidden |
| `LISTING_LIMIT` | The plan has no free listing |
| `IMAGE_LIMIT` | The listing already has 20 images |
| `ARCHIVED` | Archived listings cannot change |
| `NOT_APPROVED` | Only approved listings can be sold or rented |
| `INVALID_TRANSITION` | Only a draft or rejected listing can be submitted |
| `NOT_AVAILABLE` | A sold or rented listing cannot be submitted |
| `COVER_REQUIRED`, `LOCATION_REQUIRED` | Add this before submitting |
| `RATE_LIMITED` | Too many requests |

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Login required |
| 403 | Wrong role, or missing CSRF token |
| 404 | Not found, or not visible to you |
| 409 | Not allowed in the current state |
| 413 | Request or photo is too large |
| 415 | The upload is not form data |
| 429 | Too many requests. Try again later. |

Prices and areas are **text**, such as `"285000.000"`, so large numbers stay exact.

## Signing in

The Users module owns these endpoints. Owner requests need two things:

1. The session cookie from `POST /auth/login`.
2. The header `X-CSRF-Token` on every POST, PUT, PATCH and DELETE.
   Get the value from `GET /auth/csrf`. Login returns a new one.

## Who can see a listing

The public sees a listing only when it is `approved` and `available`,
and its owner is active. Everything else gives 404.

```text
draft -> pending -> approved or rejected -> archived
```

- A new listing is a `draft`. The owner submits it for review.
- Editing a listing or its photos returns it to `draft`.
- `archived` is final.

## Reference data

| Method | Path | Returns |
|---|---|---|
| GET | `/locations/countries` | All countries with their currency |
| GET | `/locations/cities?country_id=1` | Cities. `country_id` is optional. |
| GET | `/property-types` | Property types |
| GET | `/amenities` | Amenities |

## Public listings

| Method | Path | Returns |
|---|---|---|
| GET | `/properties` | Search results with pages |
| GET | `/properties/map` | The same, only listings with coordinates |
| GET | `/properties/map/markers` | Short data for all map markers, up to 1,000 |
| GET | `/properties/featured` | Up to 3 promoted listings |
| GET | `/properties/smart-search?q=...` | Search in normal language |
| GET | `/properties/:id` | One listing |
| GET | `/properties/:id/price-history` | Prices, oldest first |
| POST | `/properties/:id/views` | Count one view |
| GET | `/media/:key` | A photo. Add `?size=small` for a light copy. |

### Search filters

All filters are optional and work together. An unknown filter gives 400.

| Filter | Value |
|---|---|
| `q` | Words to find in the title, description, address, location and type |
| `country_id`, `city_id`, `property_type_id` | An ID from the reference data |
| `listing_type` | `sale` or `rent` |
| `rent_period` | `monthly` or `yearly`. Needs `listing_type=rent`. |
| `currency` | Three letters, such as `USD` |
| `min_price`, `max_price` | A number |
| `min_area`, `max_area` | Square meters |
| `min_bedrooms`, `max_bedrooms` | A whole number |
| `min_bathrooms`, `max_bathrooms` | A whole number |
| `amenity_ids` | IDs with commas, such as `1,3`. The listing must have all of them. |
| `verified` | `true` or `false` |
| `sort` | `newest` (default), `oldest`, `price_asc`, `price_desc`, `area_asc`, `area_desc`. Today `newest` and `oldest` use the creation date. After migration 005 they use the first publication date. |
| `page` | Starts at 1 |
| `limit` | 1 to 100. The default is 20. |

**Prices:** a price filter or price sort needs `currency` and `listing_type`.
For rent it also needs `rent_period`. This stops us comparing dollars with
pounds, or monthly rent with yearly rent.

```text
GET /properties?listing_type=sale&currency=USD&max_price=300000&sort=price_asc
```

**Map area:** `/properties/map` and `/properties/map/markers` also accept
`south`, `north`, `west` and `east`. Send all four together.

### Smart Search

Accepts the same filters. `q` is required. The reply has `meta.search`:

| Field | Meaning |
|---|---|
| `mode` | `ai` or `keyword` |
| `ai_used` | `true` or `false` |
| `filters` | With AI: the filters that AI found |
| `fallback_reason` | Without AI: why keywords were used |

The reasons are `provider_not_configured`, `rate_limited`, `timeout`,
`provider_error` and `invalid_response`. Results always come from our database.

### Listing details

`GET /properties/:id` returns the listing with `amenities`, `images` and
`owner`. The owner part has only `business_name`, `member_since` and
`published_listings`. It never has a personal name, email or phone.

### Views

`POST /properties/:id/views` needs no body and no account. Signed-in visitors also send the CSRF token.
The reply is `{ "recorded": true }`. It is `false` when the listing is hidden or
belongs to the visitor.

## Owner listings

These need a signed-in **owner**. An owner can use only their own listings.
Another owner's listing gives 404.

| Method | Path | What it does |
|---|---|---|
| GET | `/properties/mine?page=1&limit=20` | My listings |
| GET | `/properties/mine/summary` | Totals and plan usage |
| GET | `/properties/mine/:id` | One of my listings, with the review note |
| GET | `/properties/mine/:id/price-history` | Its prices |
| POST | `/properties` | Create a draft |
| PUT | `/properties/:id` | Change a listing. Send all fields. |
| PATCH | `/properties/:id/availability` | Body: `{ "availability": "sold" }` |
| POST | `/properties/:id/submit` | Send for review |
| DELETE | `/properties/:id` | Archive. The data is kept. |

Example body for POST and PUT:

```json
{
  "city_id": 1,
  "property_type_id": 1,
  "title": "Bright apartment",
  "description": "Three rooms close to the sea.",
  "listing_type": "sale",
  "rent_period": null,
  "price": "285000",
  "currency": "USD",
  "area_sqm": "145",
  "bedrooms": 3,
  "bathrooms": 2,
  "address": "Sea Road 10",
  "latitude": 33.896,
  "longitude": 35.482,
  "amenity_ids": [1, 3]
}
```

### Dashboard numbers

`GET /properties/mine/summary` returns:

| Field | Meaning |
|---|---|
| `total` | All my listings, also drafts and archived ones |
| `published` | Approved and available |
| `pending` | Waiting for review |
| `used_listings` | Listings that count toward the plan |
| `listing_limit`, `plan_name_en`, `plan_name_ar` | My current plan |
| `total_views` | Views of all my listings, ever |
| `recent_views` | Views of all my listings in the last 30 days |

Each row of `GET /properties/mine` also has `recent_views` (last 30 days).
Views of archived listings stay in `total_views`.

- `rent_period` is required for rent and must be `null` for sale.
- `bedrooms`, `bathrooms`, coordinates and `amenity_ids` are optional.
  Send both coordinates or neither.
- `availability` is `available`, `sold` (sale only) or `rented` (rent only).
  Only an approved listing can become sold or rented.
- Submitting needs a cover photo, coordinates and an available listing.
- Creating gives 409 when the owner's plan limit is reached.

## Photos

These need the listing's owner. A listing can have 20 images.

| Method | Path | What it does |
|---|---|---|
| POST | `/properties/:id/images` | Upload one image |
| PATCH | `/properties/:id/images/order` | Body: `{ "image_ids": [5, 3, 4] }`, with every image |
| PATCH | `/properties/:id/images/:imageId/cover` | Make it the cover |
| DELETE | `/properties/:id/images/:imageId` | Remove it |

Upload as form data:

| Field | Value |
|---|---|
| `image` | JPEG, PNG or WebP, up to 10 MB |
| `image_type` | `standard` (default) or `panorama` |

A panorama must be exactly twice as wide as high, at least 1024 pixels wide,
and cannot be the cover. The first standard photo becomes the cover.

Photos of a hidden listing open only for its owner and administrators.

## Request limits

Per minute, except views.

| Requests | Limit |
|---|---|
| Public listings and reference data | 300 for each IP address |
| Photos | 1,000 for each IP address |
| Views | 10 for each listing and IP address in one hour |
| Owner changes | 60 for each account |
| Image uploads | 12 for each account |
| Smart Search with AI | 10 for each IP address, then keywords |
