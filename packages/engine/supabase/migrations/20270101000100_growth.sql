-- Phase 6b: growth. Share previews, link counts, attribution and the conversion report.
-- Adds one table, one column and functions. Nothing is removed or renamed, and no
-- read rule changes.

-- Keeps campaign labels to a plain, short form, so a link cannot write arbitrary text.
create function public.clean_label(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when lower(btrim(p_text)) ~ '^[a-z0-9][a-z0-9_-]{0,39}$' then lower(btrim(p_text)) end
$$;

-- ---------------------------------------------------------------------------
-- Share previews: what a web page may show of any published item, paid or not
-- ---------------------------------------------------------------------------

-- A story gives its opening; a Short its poster, not its video; a proverb and a phrase
-- their words; a person their summary; a fact its text. Never the paid remainder.
create function public.share_preview(p_type text, p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_type = 'story' then
    select jsonb_build_object(
      'type', 'story', 'slug', s.slug, 'title', s.title, 'summary', s.summary, 'kicker', s.pillar_name,
      'collection_title', s.collection_title, 'reading_minutes', s.reading_minutes,
      'opening', public.story_preview(s.id),
      'image_key', (select c.cover_key from public.collections c where c.slug = s.collection_slug and c.is_published),
      'sources', (select p.sources from public.story_page p where p.id = s.id))
    into v from public.stories_list s where s.slug = p_slug;
  elsif p_type = 'short' then
    select jsonb_build_object(
      'type', 'short', 'slug', s.slug, 'title', s.title, 'summary', s.description, 'kicker', s.pillar_name,
      'image_key', s.poster_key, 'is_dramatized', s.is_dramatized, 'duration_ms', s.duration_ms, 'sources', s.sources)
    into v from public.shorts_feed s where s.slug = p_slug;
  elsif p_type = 'proverb' then
    select jsonb_build_object(
      'type', 'proverb', 'slug', s.slug, 'title', s.original_text, 'summary', s.translation,
      'kicker', concat_ws(' · ', nullif(s.people_group, '') || ' proverb', s.language_name))
    into v from public.proverbs_list s where s.slug = p_slug;
  elsif p_type = 'phrase' then
    select jsonb_build_object(
      'type', 'phrase', 'slug', s.slug, 'title', s.original_text, 'summary', s.literal_translation, 'kicker', s.language_name)
    into v from public.phrases_list s where s.slug = p_slug;
  elsif p_type = 'person' then
    select jsonb_build_object(
      'type', 'person', 'slug', s.slug, 'title', s.name, 'summary', s.summary, 'kicker', s.country_name,
      'born', s.born, 'died', s.died, 'is_living', s.is_living, 'image_key', s.portrait_key, 'image_credit', s.portrait_credit)
    into v from public.people_list s where s.slug = p_slug;
  elsif p_type = 'fact' then
    select jsonb_build_object('type', 'fact', 'slug', s.slug, 'title', s.text, 'summary', null, 'kicker', s.pillar_name, 'sources', s.sources)
    into v from public.facts_list s where s.slug = p_slug;
  end if;
  return v;
end
$$;

-- ---------------------------------------------------------------------------
-- Link opens: anonymous totals. No reader, no address, nothing about the visitor.
-- ---------------------------------------------------------------------------

create table public.link_opens (
  day date not null,
  item_type text not null,
  slug text not null,
  source text not null default '',
  campaign text not null default '',
  opens int not null default 0,
  primary key (day, item_type, slug, source, campaign)
);
alter table public.link_opens enable row level security;
revoke all on public.link_opens from anon, authenticated;
grant all on public.link_opens to service_role;

-- Adds one to the day's total for a share page. Counts only links to items that exist.
create function public.count_link_open(p_type text, p_slug text, p_source text default null, p_campaign text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.share_preview(p_type, p_slug) is null then
    return;
  end if;
  insert into public.link_opens (day, item_type, slug, source, campaign, opens)
  values ((now() at time zone 'utc')::date, p_type, p_slug, coalesce(public.clean_label(p_source), ''), coalesce(public.clean_label(p_campaign), ''), 1)
  on conflict (day, item_type, slug, source, campaign) do update set opens = public.link_opens.opens + 1;
end
$$;

-- ---------------------------------------------------------------------------
-- Attribution and conversion events: readers aged 13 and over with a session only.
-- Kid-safe mode has no session, so none of this can be called for a child.
-- ---------------------------------------------------------------------------

-- Where this reader came from. The first source recorded stays.
create function public.record_attribution(p_source text, p_campaign text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_source text := public.clean_label(p_source);
begin
  if v_user is null then
    raise exception 'no session' using errcode = 'insufficient_privilege';
  end if;
  if v_source is null then
    return false;
  end if;
  insert into public.attribution (user_id, source, campaign) values (v_user, v_source, public.clean_label(p_campaign))
  on conflict (user_id) do nothing;
  return found;
end
$$;

-- 'open': the app was opened on this day (once a day). 'first_story': a story was read to the end (once ever).
create function public.track(p_kind text, p_day date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
  v_day date := case when p_day between v_today - 1 and v_today + 1 then p_day else v_today end;
begin
  if v_user is null then
    raise exception 'no session' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 1));
  if p_kind = 'open' then
    if not exists (select 1 from public.usage_events e where e.user_id = v_user and e.kind = 'open' and e.day = v_day) then
      insert into public.usage_events (user_id, kind, day) values (v_user, 'open', v_day);
    end if;
  elsif p_kind = 'first_story' then
    if not exists (select 1 from public.usage_events e where e.user_id = v_user and e.kind = 'first_story') then
      insert into public.usage_events (user_id, kind, day) values (v_user, 'first_story', v_day);
    end if;
  end if;
end
$$;

-- Whether a purchase event was a free trial, for the report.
alter table public.subscription_events add column is_trial boolean;

create function public.apply_subscription_event(
  p_event_id text, p_type text, p_user_id uuid, p_product_id text, p_expires_at timestamptz, p_event_at timestamptz,
  p_ends_now boolean, p_transfer_from uuid[], p_is_trial boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome text;
begin
  v_outcome := public.apply_subscription_event(p_event_id, p_type, p_user_id, p_product_id, p_expires_at, p_event_at, p_ends_now, p_transfer_from);
  if v_outcome <> 'duplicate' then
    update public.subscription_events set is_trial = p_is_trial where event_id = p_event_id;
  end if;
  return v_outcome;
end
$$;

-- The report card: for each source and campaign, how many link opens, installs,
-- first stories read, returns a week on, trials and paid subscriptions.
-- Readers with no recorded source are counted under '(none)'.
create view public.growth_report
with (security_invoker = true)
as
with readers as (
  select u.id as user_id, coalesce(a.source, '(none)') as source, coalesce(a.campaign, '') as campaign,
         (select min(e.day) from public.usage_events e where e.user_id = u.id and e.kind = 'open') as first_day
  from auth.users u
  left join public.attribution a on a.user_id = u.id
  where a.user_id is not null or exists (select 1 from public.usage_events e where e.user_id = u.id and e.kind = 'open')
),
per_reader as (
  select r.source, r.campaign,
    count(*) as installs,
    count(*) filter (where exists (select 1 from public.usage_events e where e.user_id = r.user_id and e.kind = 'first_story')) as first_story_read,
    count(*) filter (where exists (select 1 from public.usage_events e where e.user_id = r.user_id and e.kind = 'open' and e.day >= r.first_day + 7)) as day7_return,
    count(*) filter (where exists (select 1 from public.subscription_events s where s.user_id = r.user_id and s.is_trial and s.outcome = 'applied')) as trial_started,
    count(*) filter (where exists (select 1 from public.subscription_events s where s.user_id = r.user_id and s.is_trial is not true
                                    and s.type in ('INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE') and s.outcome = 'applied')) as subscribed
  from readers r group by r.source, r.campaign
),
links as (
  select case when l.source = '' then '(none)' else l.source end as source, l.campaign, sum(l.opens) as link_opened
  from public.link_opens l group by 1, 2
)
select coalesce(p.source, l.source) as source, coalesce(p.campaign, l.campaign) as campaign,
       coalesce(l.link_opened, 0)::int as link_opened, coalesce(p.installs, 0)::int as installs,
       coalesce(p.first_story_read, 0)::int as first_story_read, coalesce(p.day7_return, 0)::int as day7_return,
       coalesce(p.trial_started, 0)::int as trial_started, coalesce(p.subscribed, 0)::int as subscribed
from per_reader p full join links l on l.source = p.source and l.campaign = p.campaign;

revoke all on public.growth_report from anon, authenticated;
grant select on public.growth_report to service_role;

revoke all on function
  public.clean_label(text), public.share_preview(text, text), public.count_link_open(text, text, text, text),
  public.record_attribution(text, text), public.track(text, date),
  public.apply_subscription_event(text, text, uuid, text, timestamptz, timestamptz, boolean, uuid[], boolean)
from public, anon, authenticated;
grant execute on function public.clean_label(text), public.share_preview(text, text), public.count_link_open(text, text, text, text)
  to anon, authenticated, service_role;
grant execute on function public.record_attribution(text, text), public.track(text, date) to authenticated, service_role;
grant execute on function public.apply_subscription_event(text, text, uuid, text, timestamptz, timestamptz, boolean, uuid[], boolean) to service_role;
