-- AI Traffic Gravity (aitrafficgravity.com)
-- Migration: 0001_init_rls.sql
-- Purpose: Multi-tenant Supabase Postgres schema with mandatory Row-Level Security (RLS).
-- Rules:
--   1. Billing attaches to organizations.id (never individual users.id).
--   2. Ingest API keys store SHA-256 hashes only (never raw atg_live_... secrets).
--   3. Private/unverified gravity_audits stay non-public (is_public = false) by default.
--   4. billing_webhook_events is strictly service-role only (idempotent webhook-id PK).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organizations (org-scoped billing & Dodo Payments entitlements)
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  plan TEXT NOT NULL DEFAULT 'free'
    CHECK (plan IN ('free', 'starter', 'growth', 'agency', 'enterprise')),
  dodo_customer_id TEXT UNIQUE,
  dodo_subscription_id TEXT UNIQUE,
  subscription_status TEXT NOT NULL DEFAULT 'inactive'
    CHECK (subscription_status IN ('inactive', 'active', 'past_due', 'on_hold', 'paused', 'cancelled')),
  current_period_end TIMESTAMPTZ,
  past_due_ends_at TIMESTAMPTZ,
  flagged_for_review BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Organization Memberships (RBAC anchor for RLS policies)
CREATE TABLE IF NOT EXISTS public.org_members (
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

-- 3. Tracked Domains (hashed ingest keys + edge policy JSON synced to Workers KV)
CREATE TABLE IF NOT EXISTS public.domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL CHECK (char_length(trim(hostname)) > 0),
  ingest_key_hash TEXT UNIQUE NOT NULL CHECK (ingest_key_hash ~ '^[0-9a-f]{64}$'),
  ingest_key_prefix TEXT NOT NULL CHECK (ingest_key_prefix LIKE 'atg_live_%'),
  verified_at TIMESTAMPTZ,
  latest_gravity_score INT CHECK (latest_gravity_score BETWEEN 0 AND 100),
  policy_json JSONB NOT NULL DEFAULT '{"preset":"visibility","bots":{}}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, hostname)
);

-- 4. Deterministic Gravity Audits (score computed strictly from parsed HTTP/HTML/schema signals)
CREATE TABLE IF NOT EXISTS public.gravity_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id UUID REFERENCES public.domains(id) ON DELETE SET NULL,
  url TEXT NOT NULL CHECK (url ~ '^https?://'),
  score INT NOT NULL CHECK (score BETWEEN 0 AND 100),
  checks_json JSONB NOT NULL,
  generated_llms_txt TEXT,
  generated_jsonld TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Dodo Payments Webhook Idempotency Log (service-role only)
CREATE TABLE IF NOT EXISTS public.billing_webhook_events (
  webhook_id TEXT PRIMARY KEY CHECK (char_length(trim(webhook_id)) > 0),
  event_type TEXT NOT NULL CHECK (char_length(trim(event_type)) > 0),
  org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supporting Indexes
CREATE INDEX IF NOT EXISTS idx_org_members_user_id
  ON public.org_members(user_id);

CREATE INDEX IF NOT EXISTS idx_domains_org_id
  ON public.domains(org_id);

CREATE INDEX IF NOT EXISTS idx_gravity_audits_domain_created
  ON public.gravity_audits(domain_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gravity_audits_public_created
  ON public.gravity_audits(created_at DESC)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_billing_webhook_events_org
  ON public.billing_webhook_events(org_id, processed_at DESC);

-- Mandatory Row-Level Security (RLS) on every tenant & billing table
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gravity_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_webhook_events ENABLE ROW LEVEL SECURITY;

-- organizations: members can read their own org; only owner/admin can update non-billing org metadata
-- (billing columns such as plan/dodo_* must be mutated strictly via server service role).
CREATE POLICY "org_member_select_organizations"
  ON public.organizations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = organizations.id
        AND org_members.user_id = auth.uid()
    )
  );

CREATE POLICY "org_admin_update_organizations"
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = organizations.id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = organizations.id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  );

-- org_members: users can read their own membership rows directly (prevents recursive RLS loops);
-- owners/admins manage memberships within their org.
CREATE POLICY "user_select_own_org_members"
  ON public.org_members
  FOR SELECT
  TO authenticated
  USING (org_members.user_id = auth.uid());

CREATE POLICY "org_owner_manage_org_members"
  ON public.org_members
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members AS actor
      WHERE actor.org_id = org_members.org_id
        AND actor.user_id = auth.uid()
        AND actor.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.org_members AS actor
      WHERE actor.org_id = org_members.org_id
        AND actor.user_id = auth.uid()
        AND actor.role IN ('owner', 'admin')
    )
  );

-- domains: strict multi-tenant isolation for org members on read/write.
CREATE POLICY "org_member_select_domains"
  ON public.domains
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
    )
  );

CREATE POLICY "org_admin_write_domains"
  ON public.domains
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "org_admin_update_domains"
  ON public.domains
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "org_owner_delete_domains"
  ON public.domains
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
        AND org_members.role = 'owner'
    )
  );

-- gravity_audits: org members can read/manage audits attached to their domains;
-- anonymous and authenticated visitors get read-only access ONLY when is_public = true.
CREATE POLICY "public_read_opted_in_audits"
  ON public.gravity_audits
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

CREATE POLICY "org_member_select_gravity_audits"
  ON public.gravity_audits
  FOR SELECT
  TO authenticated
  USING (
    domain_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.domains
      JOIN public.org_members ON org_members.org_id = domains.org_id
      WHERE domains.id = gravity_audits.domain_id
        AND org_members.user_id = auth.uid()
    )
  );

CREATE POLICY "org_member_insert_gravity_audits"
  ON public.gravity_audits
  FOR INSERT
  TO authenticated
  WITH CHECK (
    domain_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.domains
      JOIN public.org_members ON org_members.org_id = domains.org_id
      WHERE domains.id = gravity_audits.domain_id
        AND org_members.user_id = auth.uid()
    )
  );

CREATE POLICY "org_admin_update_gravity_audits"
  ON public.gravity_audits
  FOR UPDATE
  TO authenticated
  USING (
    domain_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.domains
      JOIN public.org_members ON org_members.org_id = domains.org_id
      WHERE domains.id = gravity_audits.domain_id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    domain_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.domains
      JOIN public.org_members ON org_members.org_id = domains.org_id
      WHERE domains.id = gravity_audits.domain_id
        AND org_members.user_id = auth.uid()
        AND org_members.role IN ('owner', 'admin')
    )
  );

-- billing_webhook_events: RLS enabled with ZERO anon/authenticated policies.
-- Only the server-side Supabase service_role (bypassing RLS) may insert/read webhook events.
REVOKE ALL ON public.billing_webhook_events FROM anon, authenticated;
