-- Auto-verify each member's first binding per platform while keeping edits and
-- delete-then-rebind flows under administrator review, plus a one-shot
-- service-role claim RPC for first-binding immediate synchronization.

create table if not exists private.platform_account_first_bindings (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  platform public.platform_name not null,
  first_bound_at timestamptz not null default now(),
  first_sync_requested_at timestamptz,
  primary key (profile_id, platform)
);

alter table private.platform_account_first_bindings enable row level security;
revoke all on table private.platform_account_first_bindings from public, anon, authenticated;
grant select, insert, update, delete on table private.platform_account_first_bindings to service_role;

comment on table private.platform_account_first_bindings is
  'Tracks the first-ever binding per (profile_id, platform) so first binds auto-verify once while edits and delete-then-rebind flows require admin review.';

-- Backfill existing bindings as already bound and already past the one-shot
-- member-initiated first-binding sync gate.
insert into private.platform_account_first_bindings (
  profile_id,
  platform,
  first_bound_at,
  first_sync_requested_at
)
select
  account.profile_id,
  account.platform,
  account.created_at,
  now()
from public.platform_accounts as account
on conflict (profile_id, platform) do nothing;

create or replace function public.prepare_platform_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_is_admin boolean := public.is_admin()
    or coalesce((select auth.role()), '') = 'service_role'
    or ((select auth.role()) is null and session_user in ('postgres', 'supabase_admin'));
  external_id_changed boolean := false;
  is_first_binding boolean := false;
begin
  new.external_id := btrim(new.external_id);
  new.normalized_external_id := lower(new.external_id);

  if tg_op = 'INSERT' then
    insert into private.platform_account_first_bindings (
      profile_id,
      platform,
      first_sync_requested_at
    )
    values (
      new.profile_id,
      new.platform,
      case
        when requester_is_admin
          or new.platform in ('xcpc_elo'::public.platform_name, 'qoj'::public.platform_name)
          then now()
        else null
      end
    )
    on conflict (profile_id, platform) do nothing
    returning true into is_first_binding;

    is_first_binding := coalesce(is_first_binding, false);

    if not requester_is_admin then
      if is_first_binding then
        new.status := 'verified';
        new.verified_at := now();
        new.verification_error_code := null;
        new.verification_error_message := null;
      else
        new.status := 'pending';
        new.verified_at := null;
        new.verification_error_code := null;
        new.verification_error_message := null;
      end if;
    end if;
  else
    external_id_changed := new.external_id is distinct from old.external_id;

    if not requester_is_admin then
      if new.profile_id is distinct from old.profile_id
        or new.platform is distinct from old.platform
        or new.status is distinct from old.status
        or new.verified_at is distinct from old.verified_at
        or new.verification_error_code is distinct from old.verification_error_code
        or new.verification_error_message is distinct from old.verification_error_message then
        raise exception 'Managed platform account fields can only be changed by an administrator.';
      end if;

      if external_id_changed then
        new.status := 'pending';
        new.verified_at := null;
        new.verification_error_code := null;
        new.verification_error_message := null;
      end if;
    elsif external_id_changed and new.status = old.status then
      new.status := 'pending';
      new.verified_at := null;
      new.verification_error_code := null;
      new.verification_error_message := null;
    end if;
  end if;

  if new.status = 'verified' then
    new.verified_at := coalesce(new.verified_at, now());
    new.verification_error_code := null;
    new.verification_error_message := null;
  else
    new.verified_at := null;
  end if;

  return new;
end;
$$;

create or replace function public.claim_first_binding_sync(
  target_profile_id uuid,
  target_platforms public.platform_name[]
)
returns public.platform_name[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed_platforms public.platform_name[];
begin
  if coalesce((select auth.role()), '') <> 'service_role'
    and not ((select auth.role()) is null and session_user in ('postgres', 'supabase_admin')) then
    raise exception 'Service role access required.' using errcode = '42501';
  end if;

  if target_profile_id is null
    or target_platforms is null
    or coalesce(array_length(target_platforms, 1), 0) = 0 then
    return array[]::public.platform_name[];
  end if;

  with eligible as (
    select b.profile_id, b.platform
    from private.platform_account_first_bindings as b
    join public.platform_accounts as a
      on a.profile_id = b.profile_id
     and a.platform = b.platform
    where b.profile_id = target_profile_id
      and b.platform = any(target_platforms)
      and b.platform not in ('xcpc_elo'::public.platform_name, 'qoj'::public.platform_name)
      and b.first_sync_requested_at is null
      and a.status = 'verified'
    for update of b
  ),
  updated as (
    update private.platform_account_first_bindings as b
    set first_sync_requested_at = now()
    from eligible as e
    where b.profile_id = e.profile_id
      and b.platform = e.platform
    returning b.platform
  )
  select coalesce(
    array_agg(u.platform order by u.platform::text),
    array[]::public.platform_name[]
  )
  into claimed_platforms
  from updated as u;

  return claimed_platforms;
end;
$$;

revoke all on function public.claim_first_binding_sync(uuid, public.platform_name[])
  from public, anon, authenticated;
grant execute on function public.claim_first_binding_sync(uuid, public.platform_name[])
  to service_role;

comment on function public.claim_first_binding_sync(uuid, public.platform_name[]) is
  'Atomically claims at most one member-initiated immediate synchronization per first-time verified non-QOJ platform binding.';
