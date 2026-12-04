-- =====================================================================
-- VerumVine – website forms (verumvine.co.za)
-- Contact messages, waitlist sign-ups, partner pledges and account-deletion
-- requests. Only the site-form function writes here (as the service role);
-- only VerumVine admins can read or update.
-- =====================================================================

create table if not exists public.site_submissions (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('contact','waitlist','partner','deletion')),
  name          text check (char_length(name) <= 100),
  email         text not null check (char_length(email) between 5 and 200),
  inquiry_type  text check (char_length(inquiry_type) <= 60),
  message       text check (char_length(message) <= 3000),
  amount_rands  int check (amount_rands between 10 and 1000000),
  frequency     text check (frequency in ('once','monthly')),
  reference     text unique,
  status        text not null default 'new' check (status in ('new','handled','spam')),
  admin_note    text,
  ip_hash       text,          -- hashed, only used to stop spam floods
  created_at    timestamptz not null default now(),
  check (kind <> 'partner' or (amount_rands is not null and frequency is not null and reference is not null))
);
create index if not exists site_submissions_recent on public.site_submissions (ip_hash, created_at desc);
create index if not exists site_submissions_kind on public.site_submissions (kind, status, created_at desc);

alter table public.site_submissions enable row level security;

drop policy if exists "site admins read" on public.site_submissions;
create policy "site admins read" on public.site_submissions for select to authenticated using (public.is_admin());
drop policy if exists "site admins update" on public.site_submissions;
create policy "site admins update" on public.site_submissions for update to authenticated using (public.is_admin());
drop policy if exists "site admins delete" on public.site_submissions;
create policy "site admins delete" on public.site_submissions for delete to authenticated using (public.is_admin());
