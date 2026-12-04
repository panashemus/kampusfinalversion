-- Quota counters are shared with the preceding release during rollout.
create table public.kritic_reservations (
  id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users on delete cascade,
  bucket text not null, final_turn boolean not null, created_at timestamptz not null default now()
);
create unique index kritic_one_final on public.kritic_reservations(actor,bucket) where final_turn;
create table public.gemini_attempts (
  model text not null, feature text not null, input_bound int not null, at timestamptz not null default clock_timestamp()
);
create index gemini_recent on public.gemini_attempts(model,at);
alter table public.kritic_reservations enable row level security;
alter table public.gemini_attempts enable row level security;
revoke all on public.kritic_reservations,public.gemini_attempts from public,anon,authenticated;
create function public.reserve_kritic_request_v2() returns jsonb language plpgsql security definer set search_path='' as $$
declare d text:=to_char(now() at time zone 'UTC','YYYY-MM-DD'); used_count int; ticket uuid; last_turn boolean;
begin
 if not public.reserve_kritic_request() then return null; end if;
 select used into strict used_count from public.request_budgets where scope='kritic:'||auth.uid() and bucket=d;
 last_turn:=used_count=20 and not exists(select from public.kritic_reservations where actor=auth.uid() and bucket=d and final_turn);
 insert into public.kritic_reservations(actor,bucket,final_turn) values(auth.uid(),d,last_turn) returning id into ticket;
 delete from public.kritic_reservations where created_at < now()-interval '2 days';
 return jsonb_build_object('ticket',ticket,'remaining',20-used_count,'final',last_turn);
end $$;
create function public.release_failed_kritic_request_v2(p_ticket uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.kritic_reservations;
begin
 delete from public.kritic_reservations where id=p_ticket returning * into r;
 if not found then return false; end if;
 update public.request_budgets set used=greatest(0,used-1) where scope='kritic:global' and bucket=r.bucket;
 update public.request_budgets set used=greatest(0,used-1) where scope='kritic:'||r.actor and bucket=r.bucket;
 return true;
end $$;
create function public.reserve_gemini_attempt(p_model text,p_feature text,p_input integer) returns boolean language plpgsql security definer set search_path='' as $$
declare rpm int; rpd int; t timestamptz; minute_count int; day_count int; tokens bigint;
begin
 if p_input is null or p_input<1 or p_input>200000 or p_feature not in ('kritic','cirkles') then return false; end if;
 select a,b into rpm,rpd from (values
 ('gemini-3.5-flash-lite',15,500),('gemini-3.8-flash',5,20),('gemini-3.6-flash',5,20),
 ('gemini-2.5-flash-lite',10,20),('gemini-4-hydrogen',4,15)) as limits(model,a,b) where model=p_model;
 if not found or (p_model='gemini-4-hydrogen' and p_feature<>'kritic') then return false; end if;
 perform pg_advisory_xact_lock(hashtext('kampus.gemini.'||p_model));
 t:=clock_timestamp();
 delete from public.gemini_attempts where model=p_model and at<=t-interval '24 hours';
 select count(*) filter(where at>t-interval '60 seconds'),count(*),
 coalesce(sum(input_bound) filter(where at>t-interval '60 seconds'),0)
 into minute_count,day_count,tokens from public.gemini_attempts where model=p_model;
 if p_feature='kritic' and p_model in ('gemini-2.5-flash-lite','gemini-3.5-flash-lite') then rpm:=rpm-1; rpd:=rpd-4; end if;
 if minute_count>=rpm or day_count>=rpd or tokens+p_input>200000 then return false; end if;
 insert into public.gemini_attempts values(p_model,p_feature,p_input,t);
 return true;
end $$;
revoke all on function public.reserve_kritic_request_v2(), public.release_failed_kritic_request_v2(uuid),public.reserve_gemini_attempt(text,text,int) from public,anon,authenticated;
grant execute on function public.reserve_kritic_request_v2() to authenticated;
grant execute on function public.release_failed_kritic_request_v2(uuid),public.reserve_gemini_attempt(text,text,int) to service_role;

create function public.academic_attempt_summary() returns table(model_name text,source_feature text,attempts bigint)
language sql stable security definer set search_path='' as $$
 select model,feature,count(*) from public.gemini_attempts
 where public.is_kampus_admin() and at>now()-interval '24 hours' group by model,feature order by model,feature
$$;
revoke all on function public.academic_attempt_summary() from public,anon;
grant execute on function public.academic_attempt_summary() to authenticated;
