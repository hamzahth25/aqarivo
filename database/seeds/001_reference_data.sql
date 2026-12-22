-- AQARIVO reference data only. Run after aqarivo_schema.sql.
-- No fake accounts, passwords, properties, or transactions.
BEGIN;
INSERT INTO countries (code, name_en, name_ar, currency) VALUES
('LB','Lebanon','لبنان','LBP'),
('AE','United Arab Emirates','الإمارات العربية المتحدة','AED'),
('SA','Saudi Arabia','السعودية','SAR'),
('QA','Qatar','قطر','QAR'),
('JO','Jordan','الأردن','JOD'),
('EG','Egypt','مصر','EGP'),
('PS','Palestine','فلسطين','ILS'),
('IQ','Iraq','العراق','IQD'),
('KW','Kuwait','الكويت','KWD'),
('BH','Bahrain','البحرين','BHD'),
('OM','Oman','عُمان','OMR'),
('TR','Turkey','تركيا','TRY')
ON CONFLICT (code) DO NOTHING;

INSERT INTO cities(country_id,name_en,name_ar)
SELECT c.id, v.name_en, v.name_ar FROM (VALUES
('LB','Beirut','بيروت'),('LB','Sidon','صيدا'),('LB','Tripoli','طرابلس'),('LB','Tyre','صور'),
('AE','Dubai','دبي'),('AE','Abu Dhabi','أبو ظبي'),('SA','Riyadh','الرياض'),('SA','Jeddah','جدة'),
('QA','Doha','الدوحة'),('JO','Amman','عمّان'),('EG','Cairo','القاهرة'),('PS','Ramallah','رام الله'),
('IQ','Baghdad','بغداد'),('KW','Kuwait City','مدينة الكويت'),('BH','Manama','المنامة'),
('OM','Muscat','مسقط'),('TR','Istanbul','إسطنبول')) AS v(code,name_en,name_ar)
JOIN countries c ON c.code = v.code
ON CONFLICT (country_id,name_en) DO NOTHING;

INSERT INTO property_types(slug,name_en,name_ar) VALUES
('apartment','Apartment','شقة'),('villa','Villa','فيلا'),('house','House','منزل'),
('land','Land','أرض'),('office','Office','مكتب'),('shop','Shop','محل تجاري'),
('warehouse','Warehouse','مستودع'),('building','Building','مبنى')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO amenities(slug,name_en,name_ar) VALUES
('parking','Parking','موقف سيارات'),('elevator','Elevator','مصعد'),('balcony','Balcony','شرفة'),
('garden','Garden','حديقة'),('pool','Swimming pool','مسبح'),('security','Security','حراسة'),
('furnished','Furnished','مفروش'),('air-conditioning','Air conditioning','تكييف'),
('solar-power','Solar power','طاقة شمسية'),('generator','Generator','مولد كهرباء')
ON CONFLICT (slug) DO NOTHING;

-- Illustrative demo prices and quotas, not real commercial prices.
-- Free tier is implicit. Paid subscription snapshots are created by the application.
INSERT INTO subscription_plans(code,name_en,name_ar,price,currency,duration_days,listing_limit,featured_limit) VALUES
('free','Free','مجاني',0,'USD',30,3,0),
('premium','Premium','مميز',19.00,'USD',30,15,3),
('agency','Agency','مكتب عقاري',49.00,'USD',30,50,10)
ON CONFLICT (code) DO NOTHING;
COMMIT;
