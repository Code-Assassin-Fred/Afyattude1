ALTER TABLE identity.users
  ADD COLUMN IF NOT EXISTS firebase_uid TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_identity_users_firebase_uid
  ON identity.users (firebase_uid)
  WHERE firebase_uid IS NOT NULL;
