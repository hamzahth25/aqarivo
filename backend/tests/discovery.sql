INSERT INTO users (full_name, email, password_hash, role, status) VALUES
('Owner', 'owner@example.test', 'unused', 'owner', 'active'),
('Suspended', 'other@example.test', 'unused', 'owner', 'suspended'),
('Reviewer', 'admin@example.test', 'unused', 'admin', 'active');

INSERT INTO properties (owner_id, city_id, property_type_id, title, description, address,
    listing_type, rent_period, price, currency, area_sqm, bedrooms, bathrooms, created_at)
VALUES
(1, 1, 1, 'Harbour 100%', 'Private terrace', 'Cedar Street', 'sale', NULL, 150000.125, 'USD', 120, 2, 1, '2026-01-01'),
(1, 5, 2, 'Villa', 'Quiet', 'Hill', 'sale', NULL, 130000, 'USD', 200, 3, 2, '2026-01-02'),
(1, 2, 1, 'Monthly', 'Quiet', 'Hill', 'rent', 'monthly', 800, 'USD', 90, 1, 1, '2026-01-03'),
(1, 2, 1, 'Yearly', 'Quiet', 'Hill', 'rent', 'yearly', 800, 'USD', 90, 1, 1, '2026-01-04'),
(1, 2, 1, 'Studio', 'Quiet', 'Hill', 'sale', NULL, 1000000, 'LBP', 40, 0, 1, '2026-01-04');

UPDATE properties p SET city_id = c.id
FROM cities c
WHERE c.name_en = CASE p.id WHEN 1 THEN 'Beirut' WHEN 2 THEN 'Dubai' ELSE 'Sidon' END;
UPDATE properties SET status = 'approved', reviewed_by = 3, reviewed_at = now();
UPDATE properties SET verified_by = 3, verified_at = now() WHERE id = 1;
INSERT INTO property_amenities VALUES (1,1), (1,2), (2,1);
INSERT INTO property_images (property_id, image_url, public_id, is_cover) VALUES
(1, '/api/v1/media/other.webp', 'other.webp', false),
(1, '/api/v1/media/cover.webp', 'cover.webp', true);

INSERT INTO properties (owner_id, city_id, property_type_id, title, description, address,
    listing_type, rent_period, price, currency, area_sqm, status, availability, reviewed_by, reviewed_at)
SELECT owner_id, 1, 1, 'Hidden', 'Private', 'Street', kind, period, 100, 'USD', 100,
    state, availability, 3, now()
FROM (VALUES
    (1, 'draft', 'available', 'sale', NULL),
    (1, 'pending', 'available', 'sale', NULL),
    (1, 'rejected', 'available', 'sale', NULL),
    (1, 'archived', 'available', 'sale', NULL),
    (1, 'approved', 'sold', 'sale', NULL),
    (1, 'approved', 'rented', 'rent', 'monthly'),
    (2, 'approved', 'available', 'sale', NULL),
    (3, 'approved', 'available', 'sale', NULL)
) AS hidden(owner_id, state, availability, kind, period);

UPDATE properties SET latitude = 33.9, longitude = 35.5 WHERE id <> 5;
UPDATE properties SET latitude = 25.2, longitude = 55.3 WHERE id = 2;
UPDATE properties SET latitude = 33.56, longitude = 35.37 WHERE id IN (3, 4);

-- Exercise the real trigger, including changes sharing one transaction timestamp.
UPDATE properties SET price = 145000.010 WHERE id = 1;
UPDATE properties SET price = 150000.125 WHERE id = 1;
INSERT INTO users (full_name, email, password_hash, role) VALUES
('Another owner', 'another@example.test', 'unused', 'owner'),
('Customer', 'customer@example.test', 'unused', 'customer');
