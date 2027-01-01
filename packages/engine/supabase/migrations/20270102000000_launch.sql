-- Phase 7a: the weekly funnel. One view, readable only by scripts holding the secret key.
-- No table, rule or existing view changes.

-- One row per week (weeks start on Monday, UTC): how many share links were opened, how many
-- readers aged 13 and over opened the app for the first time, finished a first story,
-- started a trial, and paid.
create view public.growth_weekly
with (security_invoker = true)
as
with weeks as (
  select date_trunc('week', l.day)::date as week, sum(l.opens)::int as link_opened, 0 as new_readers, 0 as first_story_read, 0 as trial_started, 0 as subscribed
    from public.link_opens l group by 1
  union all
  select date_trunc('week', f.first_day)::date, 0, count(*)::int, 0, 0, 0
    from (select min(e.day) as first_day from public.usage_events e where e.kind = 'open' group by e.user_id) f group by 1
  union all
  select date_trunc('week', e.day)::date, 0, 0, count(*)::int, 0, 0
    from public.usage_events e where e.kind = 'first_story' group by 1
  union all
  select date_trunc('week', s.event_at at time zone 'utc')::date, 0, 0, 0,
         count(distinct s.user_id) filter (where s.is_trial)::int,
         count(distinct s.user_id) filter (where s.is_trial is not true and s.type in ('INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE'))::int
    from public.subscription_events s where s.outcome = 'applied' and s.event_at is not null group by 1
)
select week, sum(link_opened)::int as link_opened, sum(new_readers)::int as new_readers, sum(first_story_read)::int as first_story_read,
       sum(trial_started)::int as trial_started, sum(subscribed)::int as subscribed
from weeks group by week;

revoke all on public.growth_weekly from anon, authenticated;
grant select on public.growth_weekly to service_role;
