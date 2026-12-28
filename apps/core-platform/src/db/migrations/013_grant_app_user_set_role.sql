-- 013_grant_app_user_set_role.sql
-- PostgreSQL 16+ grants ADMIN OPTION (without SET/INHERIT) to the creator of a role.
-- Granting app_user to CURRENT_USER enables `SET LOCAL ROLE app_user` for RLS enforcement.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE format('GRANT app_user TO %I', current_user);
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END
$$;
