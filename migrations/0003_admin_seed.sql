-- Primary administrator account (role = admin).
-- Only the PBKDF2-SHA256 hash is stored here; no plaintext password exists in the repository.
INSERT INTO users (id, email, name, password_hash, role, status, phone, city, preferences, created_at, updated_at)
SELECT 'usr_primary_admin', 'radman@gmail.com', 'مدیر رامیر', 'pbkdf2-sha256$210000$EE4kmAi8iN3Gj2MyGQvtuA$zNeWwdtSCpnhc7AtY4BAWuZriZKRJAnF2v_2izDhAzY', 'admin', 'active', NULL, NULL, '{"newsletter":false}', strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'radman@gmail.com');
