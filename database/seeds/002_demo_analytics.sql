-- AQARIVO DEMO DATA for owner analytics (AQR-63). Development only; never run on a real database.
--
-- Creates four approved listings titled "[Demo] ..." for ONE existing owner account, plus sample view
-- rows (guest views, spread over the last 90 days) so the Analytics charts have real rows to draw.
-- It adds no accounts, passwords or payments. Run it again any time: it skips what already exists.
--
-- Needs an owner account and at least one admin account (an approved listing records its reviewer).
--
-- Run (PowerShell, from the AQARIVO-Structure folder; use your owner's email):
--   Get-Content database\seeds\002_demo_analytics.sql | docker exec -i aqarivo-database-1 psql -v owner_email=owner@test.local -U aqarivo_user -d aqarivo
--
-- Remove everything it created:
--   DELETE FROM property_views WHERE property_id IN (SELECT id FROM properties WHERE title LIKE '[Demo]%');
--   DELETE FROM property_price_history WHERE property_id IN (SELECT id FROM properties WHERE title LIKE '[Demo]%');
--   DELETE FROM properties WHERE title LIKE '[Demo]%';
\set ON_ERROR_STOP on

SELECT EXISTS (SELECT 1 FROM users WHERE email = lower(:'owner_email') AND role = 'owner') AS owner_ok \gset
SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin') AS admin_ok \gset
\if :owner_ok
\else
    \echo 'No owner account with that email. Pass -v owner_email=<an existing owner email>.'
    \quit
\endif
\if :admin_ok
\else
    \echo 'No admin account exists yet. Create one first.'
    \quit
\endif

BEGIN;

WITH owner AS (SELECT id FROM users WHERE email = lower(:'owner_email') AND role = 'owner'),
     reviewer AS (SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1),
     demo (title, listing_type, rent_period, price, currency, area_sqm, bedrooms, bathrooms, address, city, type_slug) AS (VALUES
        ('[Demo] Sea-view apartment',   'sale', NULL::text,      285000::numeric, 'USD', 120::numeric, 3, 2, 'Demo address 1', 'Beirut',    'apartment'),
        ('[Demo] Family villa',         'sale', NULL::text,      640000::numeric, 'USD', 380::numeric, 5, 4, 'Demo address 2', 'Dubai',     'villa'),
        ('[Demo] City studio for rent', 'rent', 'monthly',          900::numeric, 'USD',  45::numeric, 1, 1, 'Demo address 3', 'Amman',     'apartment'),
        ('[Demo] Garden house',         'sale', NULL::text,      410000::numeric, 'USD', 210::numeric, 4, 3, 'Demo address 4', 'Istanbul',  'house'))
INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, rent_period, price, currency,
                        area_sqm, bedrooms, bathrooms, address, status, reviewed_by, reviewed_at)
SELECT owner.id,
       (SELECT id FROM cities WHERE name_en = demo.city),
       (SELECT id FROM property_types WHERE slug = demo.type_slug),
       demo.title, 'Demo listing used to show analytics charts. Not a real property.', demo.listing_type, demo.rent_period,
       demo.price, demo.currency, demo.area_sqm, demo.bedrooms, demo.bathrooms, demo.address, 'approved', reviewer.id, now()
  FROM owner CROSS JOIN reviewer CROSS JOIN demo
 WHERE NOT EXISTS (SELECT 1 FROM properties p WHERE p.owner_id = owner.id AND p.title = demo.title);

-- Between 60 and 199 guest views per listing, busier in recent weeks. Only listings that have no views yet.
INSERT INTO property_views (property_id, user_id, viewed_at)
SELECT p.id, NULL, now() - interval '90 days' * power(random(), 1.6)
  FROM properties p
 CROSS JOIN LATERAL generate_series(1, 60 + (p.id * 37) % 140) AS g
 WHERE p.owner_id = (SELECT id FROM users WHERE email = lower(:'owner_email'))
   AND p.title LIKE '[Demo]%'
   AND NOT EXISTS (SELECT 1 FROM property_views v WHERE v.property_id = p.id);

COMMIT;

SELECT p.title, count(v.id) AS demo_views
  FROM properties p LEFT JOIN property_views v ON v.property_id = p.id
 WHERE p.owner_id = (SELECT id FROM users WHERE email = lower(:'owner_email')) AND p.title LIKE '[Demo]%'
 GROUP BY p.id ORDER BY p.id;
