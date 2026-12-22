-- AQARIVO V1.0 | PostgreSQL initial migration
-- Run once on a new, empty database after planning approval.
-- No DROP statements. All schema changes are atomic.
-- The application must enforce authorization and business rules documented below.
BEGIN;

-- Needed for preventing overlapping confirmed property appointments.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 01. Users: customers, property owners/agencies, administrators.
CREATE TABLE users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL CHECK (length(btrim(full_name)) > 0),
    email VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND length(email) > 0),
    password_hash TEXT NOT NULL,
    phone VARCHAR(30),
    avatar_url TEXT,
    business_name VARCHAR(160),
    role VARCHAR(16) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','owner','admin')),
    status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 02. Countries and their default listing currency.
CREATE TABLE countries (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code CHAR(2) NOT NULL UNIQUE CHECK (code ~ '^[A-Z]{2}$'),
    name_en VARCHAR(100) NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$')
);

-- 03. Cities belong to one country.
CREATE TABLE cities (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    country_id INTEGER NOT NULL REFERENCES countries(id),
    name_en VARCHAR(100) NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    UNIQUE (country_id, name_en)
);

-- 04. Property type lookup.
CREATE TABLE property_types (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug VARCHAR(50) NOT NULL UNIQUE,
    name_en VARCHAR(80) NOT NULL,
    name_ar VARCHAR(80) NOT NULL
);

-- 05. Core property listing. Currency may differ from the country's default.
CREATE TABLE properties (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    city_id INTEGER NOT NULL REFERENCES cities(id),
    property_type_id INTEGER NOT NULL REFERENCES property_types(id),
    title VARCHAR(180) NOT NULL CHECK (length(btrim(title)) > 0),
    description TEXT NOT NULL CHECK (length(btrim(description)) > 0),
    listing_type VARCHAR(8) NOT NULL CHECK (listing_type IN ('sale','rent')),
    rent_period VARCHAR(10) CHECK (rent_period IN ('monthly','yearly')),
    price NUMERIC(16,3) NOT NULL CHECK (price > 0),
    currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    area_sqm NUMERIC(12,2) NOT NULL CHECK (area_sqm > 0),
    bedrooms SMALLINT CHECK (bedrooms >= 0),
    bathrooms SMALLINT CHECK (bathrooms >= 0),
    address TEXT NOT NULL CHECK (length(btrim(address)) > 0),
    latitude NUMERIC(9,6) CHECK (latitude BETWEEN -90 AND 90),
    longitude NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180),
    status VARCHAR(12) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','pending','approved','rejected','archived')),
    availability VARCHAR(12) NOT NULL DEFAULT 'available'
        CHECK (availability IN ('available','sold','rented')),
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    verified_by INTEGER REFERENCES users(id),
    verified_at TIMESTAMPTZ,
    featured_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((listing_type = 'sale' AND rent_period IS NULL AND availability <> 'rented') OR
           (listing_type = 'rent' AND rent_period IS NOT NULL AND availability <> 'sold')),
    CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
    CHECK (status NOT IN ('approved','rejected') OR reviewed_by IS NOT NULL),
    CHECK ((verified_by IS NULL) = (verified_at IS NULL)),
    CHECK (verified_at IS NULL OR status = 'approved')
);

-- 06. Standard photos and 360-degree panoramas, stored in Cloudinary.
CREATE TABLE property_images (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    public_id TEXT NOT NULL UNIQUE,
    image_type VARCHAR(10) NOT NULL DEFAULT 'standard' CHECK (image_type IN ('standard','panorama')),
    sort_order SMALLINT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    is_cover BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (NOT is_cover OR image_type = 'standard')
);
CREATE UNIQUE INDEX one_cover_per_property ON property_images(property_id) WHERE is_cover;

-- 07. Amenities lookup.
CREATE TABLE amenities (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug VARCHAR(50) NOT NULL UNIQUE,
    name_en VARCHAR(80) NOT NULL,
    name_ar VARCHAR(80) NOT NULL
);

-- 08. Many-to-many relationship between properties and amenities.
CREATE TABLE property_amenities (
    property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    amenity_id INTEGER NOT NULL REFERENCES amenities(id),
    PRIMARY KEY (property_id, amenity_id)
);

-- 09. Favorites. The composite primary key prevents duplicates.
CREATE TABLE favorites (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, property_id)
);

-- 10. Viewing appointments. Use UTC-aware timestamps.
CREATE TABLE appointments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    customer_id INTEGER NOT NULL REFERENCES users(id),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','confirmed','rejected','cancelled','completed')),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at),
    -- [) allows an appointment to begin when the previous one ends.
    EXCLUDE USING gist (property_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
        WHERE (status = 'confirmed')
);

-- 11. User reports. Keep moderation history.
CREATE TABLE reports (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    reporter_id INTEGER NOT NULL REFERENCES users(id),
    reason VARCHAR(100) NOT NULL CHECK (length(btrim(reason)) > 0),
    details TEXT,
    status VARCHAR(12) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','reviewing','resolved','dismissed')),
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    resolution_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
    CHECK (status NOT IN ('resolved','dismissed') OR reviewed_by IS NOT NULL)
);
CREATE UNIQUE INDEX one_open_report ON reports(reporter_id, property_id)
    WHERE status IN ('pending','reviewing');

-- 12. A conversation connects one customer and one property owner.
CREATE TABLE conversations (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    customer_id INTEGER NOT NULL REFERENCES users(id),
    owner_id INTEGER NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (customer_id <> owner_id),
    UNIQUE (property_id, customer_id, owner_id)
);

-- 13. Persistent messages. Socket.IO delivers updates, PostgreSQL stores them.
CREATE TABLE messages (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id),
    sender_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. In-app notifications. Payload contains IDs and other small safe metadata.
CREATE TABLE notifications (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(24) NOT NULL CHECK (type IN ('appointment','message','property_review','subscription','price_change','saved_search')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. Saved searches. Validate the supported filter keys with Zod in the API.
CREATE TABLE saved_searches (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (length(btrim(name)) > 0),
    filters JSONB NOT NULL CHECK (jsonb_typeof(filters) = 'object'),
    alerts_enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. Subscription plans. The free tier is implicit for users without a paid plan.
CREATE TABLE subscription_plans (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    name_en VARCHAR(80) NOT NULL,
    name_ar VARCHAR(80) NOT NULL,
    price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
    duration_days INTEGER NOT NULL CHECK (duration_days > 0),
    listing_limit INTEGER NOT NULL CHECK (listing_limit > 0),
    featured_limit INTEGER NOT NULL DEFAULT 0 CHECK (featured_limit >= 0 AND featured_limit <= listing_limit),
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- 17. Purchased subscription periods; snapshot price and limits at checkout.
CREATE TABLE subscriptions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    plan_id INTEGER NOT NULL REFERENCES subscription_plans(id),
    price NUMERIC(12,2) NOT NULL CHECK (price > 0),
    currency CHAR(3) NOT NULL CHECK (currency = 'USD'),
    duration_days INTEGER NOT NULL CHECK (duration_days > 0),
    listing_limit INTEGER NOT NULL CHECK (listing_limit > 0),
    featured_limit INTEGER NOT NULL CHECK (featured_limit >= 0 AND featured_limit <= listing_limit),
    status VARCHAR(12) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','active','expired','cancelled')),
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((starts_at IS NULL) = (ends_at IS NULL)),
    CHECK (ends_at IS NULL OR ends_at > starts_at),
    CHECK (status NOT IN ('active','expired') OR starts_at IS NOT NULL)
);
CREATE UNIQUE INDEX one_active_subscription ON subscriptions(owner_id) WHERE status = 'active';

-- 18. Test-mode payments only. Use a unique provider reference and verify webhooks.
CREATE TABLE payments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subscription_id INTEGER NOT NULL REFERENCES subscriptions(id),
    provider VARCHAR(20) NOT NULL DEFAULT 'stripe_test' CHECK (provider = 'stripe_test'),
    checkout_session_id TEXT NOT NULL UNIQUE,
    payment_intent_id TEXT UNIQUE,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL CHECK (currency = 'USD'),
    status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (status NOT IN ('paid','refunded') OR paid_at IS NOT NULL)
);
CREATE UNIQUE INDEX one_successful_payment_per_subscription ON payments(subscription_id)
    WHERE status IN ('paid','refunded');

-- 19. Property views are events, not unique people. Guests can have a NULL user_id.
CREATE TABLE property_views (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 20. Initial price and subsequent changes (including rental period/currency).
CREATE TABLE property_price_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    price NUMERIC(16,3) NOT NULL CHECK (price > 0),
    currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    listing_type VARCHAR(8) NOT NULL CHECK (listing_type IN ('sale','rent')),
    rent_period VARCHAR(10) CHECK (rent_period IN ('monthly','yearly')),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((listing_type = 'sale' AND rent_period IS NULL) OR
           (listing_type = 'rent' AND rent_period IS NOT NULL))
);

-- Automatically log the original price and any pricing change in the same transaction.
CREATE FUNCTION record_property_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO property_price_history(property_id, price, currency, listing_type, rent_period)
        VALUES (NEW.id, NEW.price, NEW.currency, NEW.listing_type, NEW.rent_period);
    ELSIF (NEW.price, NEW.currency, NEW.listing_type, NEW.rent_period)
        IS DISTINCT FROM (OLD.price, OLD.currency, OLD.listing_type, OLD.rent_period) THEN
        INSERT INTO property_price_history(property_id, price, currency, listing_type, rent_period)
        VALUES (NEW.id, NEW.price, NEW.currency, NEW.listing_type, NEW.rent_period);
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER property_price_history_trigger
    AFTER INSERT OR UPDATE OF price, currency, listing_type, rent_period ON properties
    FOR EACH ROW EXECUTE FUNCTION record_property_price();

-- Shared timestamp trigger: no need to remember to update timestamps in every query.
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER properties_updated_at BEFORE UPDATE ON properties FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER appointments_updated_at BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER reports_updated_at BEFORE UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Indexes for common marketplace queries and dashboards. UNIQUE and PK create their own indexes.
CREATE INDEX properties_owner_idx ON properties(owner_id);
CREATE INDEX properties_city_type_idx ON properties(city_id, property_type_id);
CREATE INDEX properties_type_idx ON properties(property_type_id);
CREATE INDEX properties_public_latest_idx ON properties(created_at DESC, id DESC)
    WHERE status = 'approved' AND availability = 'available';
CREATE INDEX properties_public_price_idx ON properties(currency, listing_type, price, id)
    WHERE status = 'approved' AND availability = 'available';
CREATE INDEX properties_pending_idx ON properties(created_at) WHERE status = 'pending';
CREATE INDEX property_images_property_idx ON property_images(property_id, sort_order);
CREATE INDEX property_amenities_amenity_idx ON property_amenities(amenity_id);
CREATE INDEX favorites_property_idx ON favorites(property_id);
CREATE INDEX appointments_customer_idx ON appointments(customer_id, starts_at DESC);
CREATE INDEX appointments_property_idx ON appointments(property_id, starts_at);
CREATE INDEX reports_status_idx ON reports(status, created_at);
CREATE INDEX reports_property_idx ON reports(property_id);
CREATE INDEX conversations_owner_idx ON conversations(owner_id);
CREATE INDEX conversations_customer_idx ON conversations(customer_id);
CREATE INDEX messages_conversation_idx ON messages(conversation_id, created_at DESC, id DESC);
CREATE INDEX notifications_user_idx ON notifications(user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications(user_id) WHERE read_at IS NULL;
CREATE INDEX saved_searches_user_idx ON saved_searches(user_id);
CREATE INDEX subscriptions_owner_idx ON subscriptions(owner_id, created_at DESC);
CREATE INDEX payments_subscription_idx ON payments(subscription_id);
CREATE INDEX property_views_property_idx ON property_views(property_id, viewed_at DESC);
CREATE INDEX property_price_history_property_idx ON property_price_history(property_id, changed_at DESC, id DESC);

COMMIT;

-- REQUIRED APPLICATION-LEVEL RULES (implement in services / middleware):
-- 1. Public registration never accepts admin; hash passwords, normalize and validate email.
-- 2. Check role, active account and ownership on every protected HTTP/socket request.
-- 3. Only approved and available listings are public; validate state transitions.
-- 4. Submit requires >=1 standard photo, a cover, and valid map coordinates.
--    Removing last standard photo/cover from a submitted or approved listing must be blocked
--    or move it to draft; essential edits reset review and verification, then require approval.
-- 5. Never hard-delete listings or user accounts in the normal API. Archive/suspend instead.
-- 6. Owner cannot book or message themself; appointments must be future and valid for listing.
--    Only owner confirms/rejects; use transaction and handle exclusion_violation (SQLSTATE 23P01).
-- 7. Conversation owner must match property owner; sender and reader must be participants.
-- 8. Stripe test keys only, signature-verified webhooks, compare amount/currency to snapshot.
--    Lock owner/subscription rows; expire old plans before activating new ones; handle replay.
--    Never trust the frontend to mark payment paid or grant premium. No card details stored.
-- 9. Enforce listing/featured limits in a transaction; featured_until cannot exceed subscription end.
--    Public featured query checks active subscription, dates, listing status, and feature expiry.
-- 10. Validate JSONB search filters, currency codes, price/rent period and filter combinations.
--     Use the same currency and period for price comparisons; no implicit FX conversions.
-- 11. Insert appropriate notifications in the same transaction as business events where feasible;
--     publish Socket.IO updates only after commit. Price changes notify relevant users when eligible.
-- 12. Rate-limit view events; use COUNT for event analytics, not unique visitors.
-- 13. AI maps text to validated filters and queries real listings. AI and calculators need no tables.
-- 14. Upload/delete Cloudinary assets via server; handle external failures with cleanup/retry.
