-- Invented data for demonstrations. Do not run this file by hand:
-- backend/scripts/setupDemo.ts runs it on the "aqarivo_demo" database only.
BEGIN;

-- Second safety check. An error here cancels the whole file.
DO $$
BEGIN
    IF current_database() <> 'aqarivo_demo' THEN
        RAISE EXCEPTION 'Demo data belongs only in the aqarivo_demo database';
    END IF;
END;
$$;

-- example.test addresses can never belong to a real person.
-- "no-login" is not a valid password hash, so nobody can sign in with it.
-- setupDemo.ts gives the accounts a demo password.
INSERT INTO users (full_name, email, password_hash, role, business_name) VALUES
('Demo Agency', 'agency@example.test', 'no-login', 'owner', 'Cedar Demo Homes'),
('Demo Owner', 'owner@example.test', 'no-login', 'owner', NULL),
('Demo Customer', 'customer@example.test', 'no-login', 'customer', NULL),
('Demo Reviewer', 'reviewer@example.test', 'no-login', 'admin', NULL);

-- The agency has a paid plan, so it can have featured listings
INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days,
    listing_limit, featured_limit, status, starts_at, ends_at)
SELECT u.id, plan.id, plan.price, plan.currency, 365,
    plan.listing_limit, plan.featured_limit, 'active', now(), now() + interval '365 days'
FROM users u, subscription_plans plan
WHERE u.email = 'agency@example.test' AND plan.code = 'agency';

-- One row for each listing. days_old spreads the publication dates.
CREATE TEMP TABLE demo_listing (
    owner TEXT, city TEXT, type TEXT, title TEXT, description TEXT,
    listing_type TEXT, rent_period TEXT, price NUMERIC, currency TEXT,
    area_sqm NUMERIC, bedrooms INT, bathrooms INT,
    latitude NUMERIC, longitude NUMERIC, status TEXT, days_old INT
) ON COMMIT DROP;

INSERT INTO demo_listing VALUES
('agency', 'Beirut', 'apartment', 'Bright apartment near the sea', 'A demo apartment with a wide balcony and a sunny living room.', 'sale', NULL, 285000, 'USD', 145, 3, 2, 33.896000, 35.482000, 'approved', 190),
('agency', 'Beirut', 'office', 'مكتب حديث في وسط بيروت', 'مكتب تجريبي بمساحة مفتوحة وغرفة اجتماعات.', 'rent', 'monthly', 1400, 'USD', 110, NULL, 1, 33.893800, 35.501800, 'approved', 12),
('agency', 'Sidon', 'house', 'Stone house with a garden', 'A demo family house with a small garden and two parking places.', 'sale', NULL, 240000, 'USD', 230, 4, 3, 33.560600, 35.375800, 'approved', 20),
('agency', 'Tripoli', 'shop', 'Corner shop on a busy street', 'A demo shop with a large window and storage space.', 'rent', 'yearly', 9000, 'USD', 60, NULL, 1, 34.436700, 35.849700, 'approved', 25),
('agency', 'Dubai', 'villa', 'Family villa with a pool', 'A demo villa with a private pool, a garden and covered parking.', 'sale', NULL, 4200000, 'AED', 420, 5, 5, 25.080500, 55.140300, 'approved', 2),
('agency', 'Dubai', 'apartment', 'شقة مفروشة بإطلالة على المدينة', 'شقة تجريبية مفروشة بالكامل وقريبة من الخدمات.', 'rent', 'yearly', 95000, 'AED', 88, 1, 2, 25.197200, 55.274400, 'approved', 6),
('agency', 'Abu Dhabi', 'apartment', 'Quiet two-bedroom apartment', 'A demo apartment close to shops, schools and a park.', 'rent', 'yearly', 82000, 'AED', 105, 2, 2, 24.466700, 54.366700, 'approved', 30),
('agency', 'Riyadh', 'villa', 'فيلا واسعة بحديقة خاصة', 'فيلا تجريبية مناسبة للعائلات مع حديقة ومواقف سيارات.', 'sale', NULL, 2900000, 'SAR', 380, 5, 4, 24.713600, 46.675300, 'approved', 9),
('agency', 'Jeddah', 'land', 'Building land near the main road', 'A demo plot of land with easy access to the main road.', 'sale', NULL, 1100000, 'SAR', 600, NULL, NULL, 21.543300, 39.172800, 'approved', 40),
('agency', 'Doha', 'apartment', 'Modern apartment with a gym', 'A demo apartment in a building with security and a gym.', 'rent', 'monthly', 7500, 'QAR', 98, 2, 2, 25.285400, 51.531000, 'approved', 14),
('agency', 'Amman', 'house', 'Hillside house with a view', 'A demo house with a terrace that looks over the city.', 'sale', NULL, 185000, 'JOD', 260, 4, 3, 31.953900, 35.910600, 'approved', 18),
('agency', 'Cairo', 'apartment', 'شقة عائلية قريبة من المترو', 'شقة تجريبية بثلاث غرف نوم في شارع هادئ.', 'sale', NULL, 3500000, 'EGP', 150, 3, 2, 30.044400, 31.235700, 'approved', 22),
('agency', 'Istanbul', 'apartment', 'City apartment with a balcony', 'A demo apartment near public transport and cafes.', 'sale', NULL, 6800000, 'TRY', 92, 2, 1, 41.008200, 28.978400, 'approved', 28),
('agency', 'Kuwait City', 'building', 'Small residential building', 'A demo building with eight apartments and an elevator.', 'sale', NULL, 950000, 'KWD', 1400, NULL, NULL, 29.375900, 47.977400, 'approved', 45),
('agency', 'Muscat', 'villa', 'Coastal villa with solar power', 'A demo villa with solar panels and a shaded garden.', 'rent', 'monthly', 900, 'OMR', 310, 4, 4, 23.588000, 58.382900, 'approved', 33),
('agency', 'Baghdad', 'warehouse', 'Warehouse with a loading area', 'A demo warehouse with high ceilings and wide doors.', 'rent', 'yearly', 30000000, 'IQD', 800, NULL, 1, 33.315200, 44.366100, 'approved', 50),

-- The private owner uses the free plan. These rows show the other statuses.
('owner', 'Manama', 'apartment', 'Apartment close to the park', 'A demo apartment that waits for review.', 'rent', 'monthly', 450, 'BHD', 85, 2, 1, 26.223500, 50.587600, 'pending', 1),
('owner', 'Ramallah', 'house', 'House with a wide terrace', 'A demo house that is still a draft.', 'sale', NULL, 320000, 'USD', 210, 3, 2, 31.903800, 35.203400, 'draft', 1),
('owner', 'Tyre', 'apartment', 'Apartment near the old harbour', 'A demo apartment that the reviewer sent back.', 'sale', NULL, 130000, 'USD', 100, 2, 1, 33.270400, 35.203800, 'rejected', 5);

INSERT INTO properties (owner_id, city_id, property_type_id, title, description,
    listing_type, rent_period, price, currency, area_sqm, bedrooms, bathrooms,
    address, latitude, longitude, status, reviewed_by, reviewed_at, review_note, created_at)
SELECT o.id, c.id, t.id, d.title, d.description,
    d.listing_type, d.rent_period, d.price, d.currency, d.area_sqm, d.bedrooms, d.bathrooms,
    'Demo Street, ' || d.city, d.latitude, d.longitude, d.status,
    CASE WHEN d.status IN ('approved', 'rejected') THEN reviewer.id END,
    CASE WHEN d.status IN ('approved', 'rejected') THEN now() - d.days_old * interval '1 day' END,
    CASE WHEN d.status = 'rejected' THEN 'Please add clearer photos.' END,
    now() - d.days_old * interval '1 day'
FROM demo_listing d
JOIN users o ON o.email = d.owner || '@example.test'
JOIN users reviewer ON reviewer.email = 'reviewer@example.test'
JOIN cities c ON c.name_en = d.city
JOIN property_types t ON t.slug = d.type
ORDER BY d.owner, d.days_old, d.title;

-- Every listing gets parking and security. Homes also get more amenities.
INSERT INTO property_amenities (property_id, amenity_id)
SELECT p.id, a.id
FROM properties p
JOIN property_types t ON t.id = p.property_type_id
JOIN amenities a ON a.slug IN ('parking', 'security')
    OR (t.slug IN ('apartment', 'house', 'villa') AND a.slug IN ('balcony', 'air-conditioning'))
    OR (t.slug = 'villa' AND a.slug IN ('garden', 'pool'))
WHERE t.slug <> 'land';

UPDATE properties SET verified_by = reviewed_by, verified_at = reviewed_at
WHERE title IN ('Bright apartment near the sea', 'Family villa with a pool');

UPDATE properties SET featured_until = now() + interval '90 days'
WHERE title IN ('Bright apartment near the sea', 'Family villa with a pool', 'فيلا واسعة بحديقة خاصة');

-- The database saves each price change by itself
UPDATE properties SET price = 275000 WHERE title = 'Bright apartment near the sea';
UPDATE properties SET price = 265000 WHERE title = 'Bright apartment near the sea';

-- Use the listing date for the first price, and 60 days between changes
UPDATE property_price_history h
SET changed_at = p.created_at + (records.position - 1) * interval '60 days'
FROM properties p,
    (SELECT id, row_number() OVER (PARTITION BY property_id ORDER BY id) AS position
     FROM property_price_history) records
WHERE p.id = h.property_id AND records.id = h.id;

-- The customer saved two homes and a search, asked a question and requested a viewing
INSERT INTO favorites (user_id, property_id)
SELECT u.id, p.id FROM users u, properties p
WHERE u.email = 'customer@example.test'
  AND p.title IN ('Bright apartment near the sea', 'Family villa with a pool');

INSERT INTO saved_searches (user_id, name, filters)
SELECT id, 'Homes for rent', '{"listing_type": "rent", "min_bedrooms": "2"}'
FROM users WHERE email = 'customer@example.test';

INSERT INTO appointments (property_id, customer_id, starts_at, ends_at, note)
SELECT p.id, u.id, day.start, day.start + interval '30 minutes', 'Is parking available for visitors?'
FROM users u, properties p, (SELECT date_trunc('day', now()) + interval '3 days 10 hours' AS start) day
WHERE u.email = 'customer@example.test' AND p.title = 'Bright apartment near the sea';

INSERT INTO conversations (property_id, customer_id, owner_id)
SELECT p.id, u.id, p.owner_id FROM users u, properties p
WHERE u.email = 'customer@example.test' AND p.title = 'Bright apartment near the sea';

INSERT INTO messages (conversation_id, sender_id, body)
SELECT id, customer_id, 'Hello, is the apartment still available?' FROM conversations;

COMMIT;
