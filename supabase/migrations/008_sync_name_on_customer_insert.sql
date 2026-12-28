-- Fix: populate display_name whenever a row is inserted into public.customers
-- Root cause: on_auth_user_upserted fires on auth.users BEFORE the public.customers
-- row exists, so UPDATE public.customers WHERE auth_user_id = new.id matches 0 rows
-- for brand-new signups. A BEFORE INSERT trigger on public.customers runs at the
-- right time and pulls the name directly from auth.users / auth.identities.

-- 1. Trigger function for public.customers (BEFORE INSERT)
CREATE OR REPLACE FUNCTION public.handle_customer_name_sync()
RETURNS TRIGGER AS $$
DECLARE
  meta JSONB;
  resolved_name TEXT;
BEGIN
  IF NEW.display_name IS NULL OR BTRIM(NEW.display_name) = '' THEN
    SELECT raw_user_meta_data INTO meta
    FROM auth.users
    WHERE id = NEW.auth_user_id;

    resolved_name := COALESCE(
      NULLIF(BTRIM(meta->>'full_name'), ''),
      NULLIF(BTRIM(meta->>'name'), ''),
      NULLIF(BTRIM(meta->>'u_name'), ''),
      NULLIF(BTRIM(meta->>'displayName'), ''),
      NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(meta->>'given_name'), ''), NULLIF(BTRIM(meta->>'family_name'), ''))), '')
    );

    -- Fallback to auth.identities (Google OAuth stores profile fields here too)
    IF resolved_name IS NULL THEN
      SELECT COALESCE(
        NULLIF(BTRIM(identity_data->>'full_name'), ''),
        NULLIF(BTRIM(identity_data->>'name'), ''),
        NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(identity_data->>'given_name'), ''), NULLIF(BTRIM(identity_data->>'family_name'), ''))), '')
      )
      INTO resolved_name
      FROM auth.identities
      WHERE user_id = NEW.auth_user_id
      ORDER BY (provider = 'google') DESC
      LIMIT 1;
    END IF;

    IF resolved_name IS NOT NULL THEN
      NEW.display_name := resolved_name;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_customer_insert_sync_name ON public.customers;
CREATE TRIGGER on_customer_insert_sync_name
  BEFORE INSERT ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_customer_name_sync();

-- 2. Harden existing auth.users trigger against empty strings and add given/family fallback
CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS TRIGGER AS $$
DECLARE
  resolved_name TEXT;
BEGIN
  resolved_name := COALESCE(
    NULLIF(BTRIM(new.raw_user_meta_data->>'full_name'), ''),
    NULLIF(BTRIM(new.raw_user_meta_data->>'name'), ''),
    NULLIF(BTRIM(new.raw_user_meta_data->>'u_name'), ''),
    NULLIF(BTRIM(new.raw_user_meta_data->>'displayName'), ''),
    NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(new.raw_user_meta_data->>'given_name'), ''), NULLIF(BTRIM(new.raw_user_meta_data->>'family_name'), ''))), '')
  );

  IF resolved_name IS NOT NULL THEN
    UPDATE public.customers
    SET display_name = resolved_name
    WHERE auth_user_id = new.id
      AND (display_name IS NULL OR BTRIM(display_name) = '');
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Backfill all existing customers still missing a display_name
UPDATE public.customers c
SET display_name = COALESCE(
  NULLIF(BTRIM(u.raw_user_meta_data->>'full_name'), ''),
  NULLIF(BTRIM(u.raw_user_meta_data->>'name'), ''),
  NULLIF(BTRIM(u.raw_user_meta_data->>'u_name'), ''),
  NULLIF(BTRIM(u.raw_user_meta_data->>'displayName'), ''),
  NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(u.raw_user_meta_data->>'given_name'), ''), NULLIF(BTRIM(u.raw_user_meta_data->>'family_name'), ''))), ''),
  (
    SELECT COALESCE(
      NULLIF(BTRIM(i.identity_data->>'full_name'), ''),
      NULLIF(BTRIM(i.identity_data->>'name'), ''),
      NULLIF(BTRIM(CONCAT_WS(' ', NULLIF(BTRIM(i.identity_data->>'given_name'), ''), NULLIF(BTRIM(i.identity_data->>'family_name'), ''))), '')
    )
    FROM auth.identities i
    WHERE i.user_id = c.auth_user_id
    ORDER BY (i.provider = 'google') DESC
    LIMIT 1
  )
)
FROM auth.users u
WHERE c.auth_user_id = u.id
  AND (c.display_name IS NULL OR BTRIM(c.display_name) = '');
