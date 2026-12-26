# AQARIVO database (ERD)

PostgreSQL 17, 20 tables. The source of truth is [`database/migrations/001_initial_schema.sql`](../database/migrations/001_initial_schema.sql); this page is drawn from it. GitHub shows the diagram.

## Which tables the application in `dev` uses
| Used by a feature | Tables |
|---|---|
| Accounts, sign-in, profile | `users` |
| Reference data | `countries`, `cities`, `property_types`, `amenities` |
| Moderation and reports | `properties`, `property_images`, `reports`, `notifications` |
| Plans and payments | `subscription_plans`, `subscriptions`, `payments` |
| Analytics | `property_views` |

`property_price_history` is filled by a database trigger. The other tables (`property_amenities`, `favorites`, `appointments`, `conversations`, `messages`, `saved_searches`) exist in the schema, but **no feature in `dev` uses them yet**. Creating listings, uploading photos and recording views are on the unmerged `hamza` branch.

## Rules the database enforces
- One active subscription per owner, and one successful payment per subscription.
- One open report per user and listing.
- A sale listing has no rent period; approved or rejected listings record a reviewer.
- Confirmed appointments for one property cannot overlap.
- Payments are Stripe test mode only, in USD.

## Diagram
```mermaid
erDiagram
    countries ||--o{ cities : "country_id"
    users ||--o{ properties : "owner_id"
    cities ||--o{ properties : "city_id"
    property_types ||--o{ properties : "property_type_id"
    users ||--o{ properties : "reviewed_by"
    users ||--o{ properties : "verified_by"
    properties ||--o{ property_images : "property_id"
    properties ||--o{ property_amenities : "property_id"
    amenities ||--o{ property_amenities : "amenity_id"
    users ||--o{ favorites : "user_id"
    properties ||--o{ favorites : "property_id"
    properties ||--o{ appointments : "property_id"
    users ||--o{ appointments : "customer_id"
    properties ||--o{ reports : "property_id"
    users ||--o{ reports : "reporter_id"
    users ||--o{ reports : "reviewed_by"
    properties ||--o{ conversations : "property_id"
    users ||--o{ conversations : "customer_id"
    users ||--o{ conversations : "owner_id"
    conversations ||--o{ messages : "conversation_id"
    users ||--o{ messages : "sender_id"
    users ||--o{ notifications : "user_id"
    users ||--o{ saved_searches : "user_id"
    users ||--o{ subscriptions : "owner_id"
    subscription_plans ||--o{ subscriptions : "plan_id"
    subscriptions ||--o{ payments : "subscription_id"
    properties ||--o{ property_views : "property_id"
    users ||--o{ property_views : "user_id"
    properties ||--o{ property_price_history : "property_id"

    users {
        integer id PK
        varchar full_name
        varchar email UK
        text password_hash
        varchar phone
        text avatar_url
        varchar business_name
        varchar role
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    countries {
        integer id PK
        char code UK
        varchar name_en
        varchar name_ar
        char currency
    }
    cities {
        integer id PK
        integer country_id FK
        varchar name_en
        varchar name_ar
    }
    property_types {
        integer id PK
        varchar slug UK
        varchar name_en
        varchar name_ar
    }
    properties {
        integer id PK
        integer owner_id FK
        integer city_id FK
        integer property_type_id FK
        varchar title
        text description
        varchar listing_type
        varchar rent_period
        numeric price
        char currency
        numeric area_sqm
        smallint bedrooms
        smallint bathrooms
        text address
        numeric latitude
        numeric longitude
        varchar status
        varchar availability
        integer reviewed_by FK
        timestamptz reviewed_at
        text review_note
        integer verified_by FK
        timestamptz verified_at
        timestamptz featured_until
        timestamptz created_at
        timestamptz updated_at
    }
    property_images {
        integer id PK
        integer property_id FK
        text image_url
        text public_id UK
        varchar image_type
        smallint sort_order
        boolean is_cover
        timestamptz created_at
    }
    amenities {
        integer id PK
        varchar slug UK
        varchar name_en
        varchar name_ar
    }
    property_amenities {
        integer property_id PK, FK
        integer amenity_id PK, FK
    }
    favorites {
        integer user_id PK, FK
        integer property_id PK, FK
        timestamptz created_at
    }
    appointments {
        integer id PK
        integer property_id FK
        integer customer_id FK
        timestamptz starts_at
        timestamptz ends_at
        varchar status
        text note
        timestamptz created_at
        timestamptz updated_at
    }
    reports {
        integer id PK
        integer property_id FK
        integer reporter_id FK
        varchar reason
        text details
        varchar status
        integer reviewed_by FK
        timestamptz reviewed_at
        text resolution_note
        timestamptz created_at
        timestamptz updated_at
    }
    conversations {
        integer id PK
        integer property_id FK
        integer customer_id FK
        integer owner_id FK
        timestamptz created_at
    }
    messages {
        integer id PK
        integer conversation_id FK
        integer sender_id FK
        text body
        timestamptz read_at
        timestamptz created_at
    }
    notifications {
        integer id PK
        integer user_id FK
        varchar type
        text title
        text body
        jsonb payload
        timestamptz read_at
        timestamptz created_at
    }
    saved_searches {
        integer id PK
        integer user_id FK
        varchar name
        jsonb filters
        boolean alerts_enabled
        timestamptz created_at
    }
    subscription_plans {
        integer id PK
        varchar code UK
        varchar name_en
        varchar name_ar
        numeric price
        char currency
        integer duration_days
        integer listing_limit
        integer featured_limit
        boolean is_active
    }
    subscriptions {
        integer id PK
        integer owner_id FK
        integer plan_id FK
        numeric price
        char currency
        integer duration_days
        integer listing_limit
        integer featured_limit
        varchar status
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
    }
    payments {
        integer id PK
        integer subscription_id FK
        varchar provider
        text checkout_session_id UK
        text payment_intent_id UK
        numeric amount
        char currency
        varchar status
        timestamptz paid_at
        timestamptz created_at
        timestamptz updated_at
    }
    property_views {
        bigint id PK
        integer property_id FK
        integer user_id FK
        timestamptz viewed_at
    }
    property_price_history {
        bigint id PK
        integer property_id FK
        numeric price
        char currency
        varchar listing_type
        varchar rent_period
        timestamptz changed_at
    }
```
