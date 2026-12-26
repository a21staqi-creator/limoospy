-- LIMOO optional profile fields. City and age range are private account settings only.
ALTER TABLE users ADD COLUMN avatar_key TEXT NOT NULL DEFAULT 'lemon';
ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN interests TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN city_private TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN age_range_private TEXT NOT NULL DEFAULT '';
