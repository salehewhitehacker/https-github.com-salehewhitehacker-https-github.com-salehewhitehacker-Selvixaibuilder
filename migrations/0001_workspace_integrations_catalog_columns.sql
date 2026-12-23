-- Migration 0001: Ensure the 5 required link columns exist on public.workspace_integrations_catalog
-- Safe, additive, idempotent. Never drops, truncates, overwrites, or modifies existing rows.

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS docs_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS terms_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS pricing_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS provider_rules_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS credentials_url TEXT NOT NULL DEFAULT '';
