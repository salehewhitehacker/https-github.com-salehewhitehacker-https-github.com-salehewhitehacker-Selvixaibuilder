-- Migration 0003: Ensure encrypted NextSMS v2 configuration column exists on public.admin_mfa_settings
-- Safe, additive, idempotent migration preserving all existing rows and settings.

ALTER TABLE IF EXISTS public.admin_mfa_settings
  ADD COLUMN IF NOT EXISTS nextsms_config_encrypted TEXT;
