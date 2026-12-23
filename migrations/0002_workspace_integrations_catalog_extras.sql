-- Migration 0002: Sync remaining Drizzle schema columns on public.workspace_integrations_catalog
-- Safe, additive, idempotent. Never drops, truncates, overwrites, or modifies existing rows.

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS created_by_label TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS created_by_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS limitations_text TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS uses_credits BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE IF EXISTS public.workspace_integrations_catalog
  ADD COLUMN IF NOT EXISTS supports_environment BOOLEAN NOT NULL DEFAULT false;
