-- AI Traffic Gravity (aitrafficgravity.com)
-- Migration: 0002_harden_rls.sql
-- Purpose: Idempotent follow-up RLS hardening for live Supabase Postgres.
-- Fixes:
--   1. Replaces the self-referencing org_owner_manage_org_members policy with a
--      non-recursive SECURITY DEFINER helper public.is_org_admin(UUID) to avoid
--      Postgres 42P17 infinite recursion on public.org_members queries.
--   2. Protects all 7 server-managed billing columns on public.organizations via
--      a BEFORE UPDATE trigger so only service_role / postgres can mutate entitlements.

-- 1. Non-recursive org admin check (SECURITY DEFINER bypasses RLS on org_members cleanly)
CREATE OR REPLACE FUNCTION public.is_org_admin(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.org_members
    WHERE org_members.org_id = target_org_id
      AND org_members.user_id = auth.uid()
      AND org_members.role IN ('owner', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_org_admin(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_org_admin(UUID) TO authenticated, service_role;

DROP POLICY IF EXISTS "org_owner_manage_org_members" ON public.org_members;

CREATE POLICY "org_owner_manage_org_members"
  ON public.org_members
  FOR ALL
  TO authenticated
  USING (public.is_org_admin(org_members.org_id))
  WITH CHECK (public.is_org_admin(org_members.org_id));

-- 2. Column-level billing protection trigger on public.organizations
CREATE OR REPLACE FUNCTION public.protect_organization_billing_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF COALESCE(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF (
    NEW.plan IS DISTINCT FROM OLD.plan OR
    NEW.dodo_customer_id IS DISTINCT FROM OLD.dodo_customer_id OR
    NEW.dodo_subscription_id IS DISTINCT FROM OLD.dodo_subscription_id OR
    NEW.subscription_status IS DISTINCT FROM OLD.subscription_status OR
    NEW.current_period_end IS DISTINCT FROM OLD.current_period_end OR
    NEW.past_due_ends_at IS DISTINCT FROM OLD.past_due_ends_at OR
    NEW.flagged_for_review IS DISTINCT FROM OLD.flagged_for_review
  ) THEN
    RAISE EXCEPTION 'Billing columns on organizations can only be modified by service_role.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_organization_billing_columns() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_protect_organization_billing_columns ON public.organizations;

CREATE TRIGGER trg_protect_organization_billing_columns
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_organization_billing_columns();

-- Keep billing_webhook_events strictly service-role only (idempotent defense-in-depth)
REVOKE ALL ON public.billing_webhook_events FROM anon, authenticated;
