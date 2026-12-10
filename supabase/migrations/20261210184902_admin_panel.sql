-- Admin panel phase 1: roles and permissions, invites, request assignment, deletion of personal
-- details, and an insert-only audit log. Design: docs/superpowers/specs/2026-12-10-admin-panel-phase1-design.md.
-- Access model unchanged: only the backend (service_role) reads and writes these tables.

-- ---------------------------------------------------------------- roles
create table public.staff_roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]{2,32}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  permissions text[] not null default '{}',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  -- Only known permission keys (backend/app/domain/permissions.py).
  check (permissions <@ array['requests.view_all_contacts', 'requests.assign', 'requests.change_status',
                               'requests.price', 'customers.delete_personal', 'users.manage', 'audit.view']),
  -- The owner role can always manage people, so the panel can never lock everyone out.
  check (key <> 'owner' or 'users.manage' = any (permissions))
);

insert into public.staff_roles (key, name, permissions, is_system) values
  ('owner', 'Owner', array['requests.view_all_contacts', 'requests.assign', 'requests.change_status',
                           'requests.price', 'customers.delete_personal', 'users.manage', 'audit.view'], true),
  ('manager', 'Manager', array['requests.view_all_contacts', 'requests.assign', 'requests.change_status',
                               'requests.price', 'customers.delete_personal', 'audit.view'], true),
  ('staff', 'Staff', array['requests.change_status', 'requests.price'], true);

-- ---------------------------------------------------------------- people
alter table public.staff_profiles
  add column role_id uuid references public.staff_roles (id),
  add column email text check (email is null or char_length(email) <= 254),
  add column last_sign_in_at timestamptz;

-- People who were staff before roles existed become owners, and get their sign-in email.
update public.staff_profiles set role_id = (select id from public.staff_roles where key = 'owner');
update public.staff_profiles p set email = lower(u.email) from auth.users u where u.id = p.id and p.email is null;
alter table public.staff_profiles alter column role_id set not null;
create index staff_profiles_role_idx on public.staff_profiles (role_id);
create unique index staff_profiles_email_idx on public.staff_profiles (lower(email)) where email is not null;

create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  role_id uuid not null references public.staff_roles (id),
  invited_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  revoked_at timestamptz
);
create unique index staff_invites_open_email_idx on public.staff_invites (email)
  where used_at is null and revoked_at is null;
create index staff_invites_role_idx on public.staff_invites (role_id);
create index staff_invites_invited_by_idx on public.staff_invites (invited_by);

-- ---------------------------------------------------------------- requests
alter table public.quotation_requests
  add column assigned_to uuid references public.staff_profiles (id),
  add column personal_deleted_at timestamptz,
  alter column phone drop not null,
  alter column email drop not null,
  drop constraint quotation_requests_phone_check,
  drop constraint quotation_requests_email_check,
  -- Contact details may be empty only once they have been deleted on the customer's request.
  add constraint quotation_requests_phone_check check (
    (personal_deleted_at is not null and phone is null)
    or (phone is not null and phone ~ '^\+?[0-9]{7,15}$')),
  add constraint quotation_requests_email_check check (
    (personal_deleted_at is not null and email is null)
    or (email is not null and char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
create index quotation_requests_assigned_idx on public.quotation_requests (assigned_to);

-- ---------------------------------------------------------------- audit log (insert-only)
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.staff_profiles (id),
  action text not null check (action in ('request.assign', 'quotation.price', 'customer.delete_personal',
                                         'user.invite', 'user.deactivate', 'user.role_change',
                                         'role.permissions_change')),
  target_kind text not null check (char_length(target_kind) between 1 and 32),
  target_id text not null check (char_length(target_id) between 1 and 128),
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object')
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_action_idx on public.audit_log (action, at desc);
create index audit_log_target_idx on public.audit_log (target_kind, target_id);
create index audit_log_actor_idx on public.audit_log (actor_id);
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.reject_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.reject_change();

-- ---------------------------------------------------------------- access
alter table public.staff_roles enable row level security;
alter table public.staff_invites enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.staff_roles, public.staff_invites, public.audit_log from anon, authenticated;
grant select, insert, update, delete on public.staff_roles, public.staff_invites to service_role;
revoke all on public.audit_log from service_role;
grant select, insert on public.audit_log to service_role;
grant usage, select on all sequences in schema public to service_role;
