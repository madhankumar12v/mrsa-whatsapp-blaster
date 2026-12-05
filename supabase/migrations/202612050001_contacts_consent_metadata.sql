-- Add the consent metadata already used by the MrSa Contacts UI and Chrome Assistant.
-- This migration is additive: it preserves existing contact rows and does not infer consent.
alter table public.contacts
  add column if not exists consent_evidence text,
  add column if not exists consent_scope text,
  add column if not exists consent_at timestamptz,
  add column if not exists opted_out_at timestamptz,
  add column if not exists opt_out_source text;

-- Keep scope values aligned with the existing Contacts form.
-- NULL is intentional for legacy contacts until verifiable consent is recorded.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'contacts_consent_scope_check'
      and conrelid = 'public.contacts'::regclass
  ) then
    alter table public.contacts
      add constraint contacts_consent_scope_check
      check (consent_scope is null or consent_scope in ('marketing', 'utility', 'all'));
  end if;
end;
$$;

comment on column public.contacts.consent_evidence is
  'Verifiable reference or details supporting the customer consent record.';
comment on column public.contacts.consent_scope is
  'Recorded WhatsApp consent scope: marketing, utility, or all; NULL means not recorded.';
comment on column public.contacts.consent_at is
  'Original date/time when the customer explicitly opted in.';
comment on column public.contacts.opted_out_at is
  'Date/time when the customer opted out.';
comment on column public.contacts.opt_out_source is
  'Source or actor description for the recorded opt-out.';

create index if not exists contacts_workspace_marketing_consent_idx
  on public.contacts (workspace_id, created_at desc)
  where consent_status = 'opted_in' and consent_scope in ('marketing', 'all');
