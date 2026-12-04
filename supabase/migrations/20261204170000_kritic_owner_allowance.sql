-- The existing owner check pins the immutable auth ID, confirmed email and current session.
create function public.has_unlimited_kritic_requests() returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.is_expansion_owner() and exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin and verified and email_verified
  )
$$;

create function public.reserve_kritic_request_v3() returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  if public.has_unlimited_kritic_requests() then
    return '{"ticket":null,"remaining":null,"final":false,"unlimited":true}'::jsonb;
  end if;
  return public.reserve_kritic_request_v2();
end
$$;

revoke all on function public.has_unlimited_kritic_requests(), public.reserve_kritic_request_v3() from public, anon;
grant execute on function public.has_unlimited_kritic_requests(), public.reserve_kritic_request_v3() to authenticated;
