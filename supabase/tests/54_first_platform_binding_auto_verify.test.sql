begin;

create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data)
values (
  '54000000-0000-4000-8000-000000000001',
  'first-binding-member@example.test',
  '{"full_name":"首次绑定成员"}'::jsonb
);

update public.profiles
set
  review_status = 'approved',
  approved_at = now()
where id = '54000000-0000-4000-8000-000000000001';

-- Act as the approved member.
select set_config('request.jwt.claim.sub', '54000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"54000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
set local role authenticated;

-- 1. First-time Codeforces and QOJ bindings auto-verify immediately.
insert into public.platform_accounts (
  profile_id, platform, external_id, normalized_external_id
)
values
  ('54000000-0000-4000-8000-000000000001', 'codeforces', 'First_CF', 'first_cf'),
  ('54000000-0000-4000-8000-000000000001', 'qoj', 'first_qoj', 'first_qoj');

select is(
  (
    select status::text
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'codeforces'
  ),
  'verified',
  'first-time Codeforces binding is automatically verified'
);

select ok(
  (
    select verified_at is not null
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'codeforces'
  ),
  'first-time Codeforces binding records verified_at'
);

select is(
  (
    select status::text
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'qoj'
  ),
  'verified',
  'first-time QOJ binding is automatically verified'
);

-- 2. Authenticated members cannot call claim_first_binding_sync or read private table.
select throws_like(
  $$
    select public.claim_first_binding_sync(
      '54000000-0000-4000-8000-000000000001',
      array['codeforces'::public.platform_name]
    )
  $$,
  '%permission denied%',
  'authenticated member cannot call service-only claim_first_binding_sync'
);

select throws_like(
  $$ select * from private.platform_account_first_bindings $$,
  '%permission denied%',
  'authenticated member cannot read private.platform_account_first_bindings'
);

-- 3. Modifying an existing account puts it back into pending review.
update public.platform_accounts
set external_id = 'Changed_CF'
where profile_id = '54000000-0000-4000-8000-000000000001'
  and platform = 'codeforces';

select is(
  (
    select status::text
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'codeforces'
  ),
  'pending',
  'editing an existing platform account requires administrator review'
);

select ok(
  (
    select verified_at is null
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'codeforces'
  ),
  'editing an existing platform account clears verified_at'
);

-- 4. Deleting and re-inserting the same platform cannot bypass review.
delete from public.platform_accounts
where profile_id = '54000000-0000-4000-8000-000000000001'
  and platform = 'qoj';

insert into public.platform_accounts (
  profile_id, platform, external_id, normalized_external_id
)
values (
  '54000000-0000-4000-8000-000000000001', 'qoj', 'second_qoj', 'second_qoj'
);

select is(
  (
    select status::text
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'qoj'
  ),
  'pending',
  'deleting and re-binding a platform still requires administrator review'
);

-- 5. First-time AtCoder binding still auto-verifies and is claimable once by service_role.
insert into public.platform_accounts (
  profile_id, platform, external_id, normalized_external_id
)
values (
  '54000000-0000-4000-8000-000000000001', 'atcoder', 'first_atc', 'first_atc'
);

select is(
  (
    select status::text
    from public.platform_accounts
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'atcoder'
  ),
  'verified',
  'first-time AtCoder binding auto-verifies independently of other platforms'
);

reset role;

-- 6. Service-role one-shot claim only returns verified first-time non-QOJ platforms once.
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

select is(
  public.claim_first_binding_sync(
    '54000000-0000-4000-8000-000000000001',
    array[
      'atcoder'::public.platform_name,
      'codeforces'::public.platform_name,
      'qoj'::public.platform_name,
      'xcpc_elo'::public.platform_name
    ]
  ),
  array['atcoder'::public.platform_name],
  'claim_first_binding_sync returns only unclaimed verified non-QOJ first bindings'
);

select is(
  public.claim_first_binding_sync(
    '54000000-0000-4000-8000-000000000001',
    array['atcoder'::public.platform_name]
  ),
  array[]::public.platform_name[],
  'claim_first_binding_sync cannot be claimed a second time for the same platform'
);

reset role;

-- 7. Anonymous role cannot invoke claim_first_binding_sync.
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select throws_like(
  $$
    select public.claim_first_binding_sync(
      '54000000-0000-4000-8000-000000000001',
      array['atcoder'::public.platform_name]
    )
  $$,
  '%permission denied%',
  'anon role cannot invoke claim_first_binding_sync'
);

reset role;

-- 8. Verify QOJ first-binding record has first_sync_requested_at pre-marked (cloud sync skipped).
select ok(
  (
    select first_sync_requested_at is not null
    from private.platform_account_first_bindings
    where profile_id = '54000000-0000-4000-8000-000000000001'
      and platform = 'qoj'
  ),
  'first-time QOJ binding skips automatic cloud sync claim'
);

select * from finish();

rollback;
