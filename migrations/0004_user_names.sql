-- Separate first / last name fields for customer profiles.
ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT '';
UPDATE users SET first_name = name, last_name = '' WHERE first_name = '';
