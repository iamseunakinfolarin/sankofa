-- Phase 6a: access. This is the first migration that takes access away.
--
-- Free readers keep: every Today card, the first story of each collection, the story
-- of the day, any three Shorts a day, every fact, and the day's proverb, phrase and
-- Great African. Everything else needs an access grant.
--
-- No table is removed or renamed. usage_events gains a column. Policies on
-- story_bodies, proverbs, phrases and people are replaced.

-- ---------------------------------------------------------------------------
-- Who has access
-- ---------------------------------------------------------------------------

-- One grant per subscription product per reader, so a renewal moves the end date.
create unique index access_grants_user_source_key on public.access_grants (user_id, source);

-- True when the caller holds a grant that covers this moment. The one question every lock asks.
create function public.has_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.access_grants g
    where g.user_id = (select auth.uid())
      and g.starts_at <= now()
      and (g.ends_at is null or g.ends_at > now())
  )
$$;

-- ---------------------------------------------------------------------------
-- Today's picks are worked out once, for everyone
-- ---------------------------------------------------------------------------

-- The picks must not depend on who asks, or a free reader's Today would differ from a
-- subscriber's. So this now runs as the owner. The list views it reads show published
-- items only. Readers may ask only for yesterday to tomorrow; scripts may ask for any day.
alter function public.daily_cards(date) security definer;

create or replace function public.guard_daily_cards_date(p_date date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('role', true), '') not in ('anon', 'authenticated')
      or p_date between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1
$$;

-- Readers reach the picks through this, by way of today_cards. Another date returns nothing.
create function public.daily_cards_for_reader(p_date date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.guard_daily_cards_date(p_date) then public.daily_cards(p_date) end
$$;

revoke all on function public.daily_cards(date) from public, anon, authenticated;

create or replace view public.today_cards
with (security_invoker = true)
as
select d::date as date, public.daily_cards_for_reader(d::date) as cards
from generate_series(
  (now() at time zone 'utc')::date - 1,
  (now() at time zone 'utc')::date + 1,
  interval '1 day'
) as d;

-- The ids of everything on a Today card from yesterday to tomorrow. These are free.
create function public.open_item_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct (item ->> 'id')::uuid), '{}')
  from generate_series(-1, 1) as offs
  cross join lateral (select public.daily_cards((now() at time zone 'utc')::date + offs) as cards) c
  cross join lateral (
    select c.cards -> k as item from unnest(array['story', 'short', 'proverb', 'phrase', 'person', 'fact']) as k
    union all
    select v from jsonb_each(c.cards -> 'phrases_by_language') as e(k, v)
  ) items
  where jsonb_typeof(item) = 'object'
$$;

-- ---------------------------------------------------------------------------
-- Stories: the text is locked, the listing is not
-- ---------------------------------------------------------------------------

-- Free stories: marked free, first in their collection, or on a Today card.
create function public.story_is_open(p_story_id uuid, p_open uuid[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.stories st
    where st.id = p_story_id and st.is_published and (
      st.is_free
      or st.id = any(p_open)
      or (st.collection_id is not null and not exists (
        select 1 from public.stories o
        where o.collection_id = st.collection_id and o.is_published
          and (o.sort_order, o.slug) < (st.sort_order, st.slug)
      ))
    )
  )
$$;

drop policy "text of visible stories" on public.story_bodies;
create policy "text of open stories" on public.story_bodies for select to anon, authenticated
  using (
    exists (select 1 from public.stories s where s.id = story_id)
    and ((select public.has_access()) or public.story_is_open(story_id, (select public.open_item_ids())))
  );

-- What a locked story shows: everything up to and including its first paragraph.
create function public.story_preview(p_story_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(b.block order by b.n), '[]'::jsonb)
  from public.stories st
  join public.story_bodies sb on sb.story_id = st.id
  cross join lateral jsonb_array_elements(sb.blocks) with ordinality as b(block, n)
  where st.id = p_story_id and st.is_published
    and b.n <= coalesce((
      select min(f.n) from jsonb_array_elements(sb.blocks) with ordinality as f(block, n)
      where f.block ->> 'type' = 'paragraph'
    ), 0)
$$;

-- The story page: full text when the reader may read it, the preview when not.
create or replace view public.story_page
with (security_invoker = true)
as
select
  l.*,
  coalesce(b.blocks, public.story_preview(l.id)) as blocks,
  coalesce((
    select jsonb_agg(jsonb_build_object('type', t.tag_type, 'slug', t.slug, 'name', t.name) order by t.tag_type, t.name)
    from (
      select ct.tag_type, co.code as slug, co.name
        from public.content_tags ct join public.countries co on co.id = ct.tag_id
        where ct.item_type = 'story' and ct.item_id = l.id and ct.tag_type = 'country'
      union all
      select ct.tag_type, e.slug, e.name
        from public.content_tags ct join public.eras e on e.id = ct.tag_id
        where ct.item_type = 'story' and ct.item_id = l.id and ct.tag_type = 'era'
      union all
      select ct.tag_type, pe.slug, pe.name
        from public.content_tags ct join public.people pe on pe.id = ct.tag_id
        where ct.item_type = 'story' and ct.item_id = l.id and ct.tag_type = 'person'
    ) t
  ), '[]'::jsonb) as tags,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('title', src.title, 'author', src.author, 'publisher', src.publisher, 'year', src.year, 'url', src.url)
      order by cs.sort_order, src.title)
    from public.content_sources cs
    join public.sources src on src.id = cs.source_id
    where cs.item_type = 'story' and cs.item_id = l.id
  ), '[]'::jsonb) as sources,
  (
    select jsonb_build_object('slug', sh.slug, 'title', sh.title, 'poster_key', sh.poster_key, 'duration_ms', sh.duration_ms)
    from public.shorts sh
    where sh.story_id = l.id and sh.is_published
    order by sh.sort_order, sh.slug
    limit 1
  ) as short,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('slug', pr.slug, 'original_text', pr.original_text, 'translation', pr.translation)
      order by pr.slug)
    from public.content_tags ct
    join public.proverbs pr on pr.id = ct.tag_id
    where ct.item_type = 'story' and ct.item_id = l.id and ct.tag_type = 'proverb'
  ), '[]'::jsonb) as proverbs,
  (b.story_id is null) as is_locked
from public.stories_list l
left join public.story_bodies b on b.story_id = l.id;

-- Story listings with a lock mark for this reader. (Not a column of stories_list:
-- the daily picks read that view, and the lock depends on the daily picks.)
create view public.stories_catalog
with (security_invoker = true)
as
select
  l.*,
  not ((select public.has_access()) or public.story_is_open(l.id, (select public.open_item_ids()))) as is_locked
from public.stories_list l;

revoke all on public.stories_catalog from anon, authenticated;
grant select on public.stories_catalog to anon, authenticated;
grant all on public.stories_catalog to service_role;

-- ---------------------------------------------------------------------------
-- Proverbs, phrases and Great Africans: today's only, unless the reader has access
-- ---------------------------------------------------------------------------

drop policy "published is readable" on public.proverbs;
create policy "open or paid" on public.proverbs for select to anon, authenticated
  using (is_published and ((select public.has_access()) or id = any((select public.open_item_ids())::uuid[])));

drop policy "published is readable" on public.phrases;
create policy "open or paid" on public.phrases for select to anon, authenticated
  using (is_published and ((select public.has_access()) or id = any((select public.open_item_ids())::uuid[])));

-- People who are only named in stories stay readable. A Great African's page is paid.
drop policy "published is readable" on public.people;
create policy "open or paid" on public.people for select to anon, authenticated
  using (is_published and (not is_featured or (select public.has_access()) or id = any((select public.open_item_ids())::uuid[])));

-- How much a free reader is missing, for the paywall. Counts only, no content.
create function public.library_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'stories', (select count(*) from public.stories where is_published),
    'shorts', (select count(*) from public.shorts where is_published),
    'proverbs', (select count(*) from public.proverbs where is_published),
    'phrases', (select count(*) from public.phrases where is_published),
    'people', (select count(*) from public.people where is_published and is_featured)
  )
$$;

-- ---------------------------------------------------------------------------
-- Shorts: any three a day
-- ---------------------------------------------------------------------------

-- The reader's own calendar day the event counts toward.
alter table public.usage_events add column day date;
create unique index usage_events_once_a_day on public.usage_events (user_id, kind, day, item_id) where day is not null;

create function public.free_shorts_per_day()
returns int
language sql
immutable
set search_path = ''
as $$ select 3 $$;

-- Called when a Short starts. Says whether it may play, and counts it if it is a
-- new one for the day. p_day is the reader's calendar day; a day the server cannot
-- believe (more than one away from its own) is replaced by the server's.
create function public.start_short(p_short_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
  v_day date := case when p_day between v_today - 1 and v_today + 1 then p_day else v_today end;
  v_limit int := public.free_shorts_per_day();
  v_used int;
begin
  if v_user is null then
    raise exception 'no session' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.shorts s where s.id = p_short_id and s.is_published) then
    raise exception 'no such Short' using errcode = 'no_data_found';
  end if;
  if public.has_access() then
    return jsonb_build_object('allowed', true, 'subscribed', true, 'used', 0, 'limit', v_limit);
  end if;
  -- Two Shorts started at the same moment must not both slip under the limit.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  select count(*) into v_used from public.usage_events e where e.user_id = v_user and e.kind = 'short' and e.day = v_day;
  if p_short_id = any(public.open_item_ids())
     or exists (select 1 from public.usage_events e where e.user_id = v_user and e.kind = 'short' and e.day = v_day and e.item_id = p_short_id) then
    return jsonb_build_object('allowed', true, 'subscribed', false, 'used', v_used, 'limit', v_limit);
  end if;
  if v_used >= v_limit then
    return jsonb_build_object('allowed', false, 'subscribed', false, 'used', v_used, 'limit', v_limit);
  end if;
  insert into public.usage_events (user_id, kind, item_id, day) values (v_user, 'short', p_short_id, v_day);
  return jsonb_build_object('allowed', true, 'subscribed', false, 'used', v_used + 1, 'limit', v_limit);
end
$$;

-- What the app shows about the reader's access. Display only: it unlocks nothing.
create function public.access_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'subscribed', public.has_access(),
    'ends_at', (
      select max(coalesce(g.ends_at, 'infinity'::timestamptz)) from public.access_grants g
      where g.user_id = (select auth.uid()) and g.starts_at <= now() and (g.ends_at is null or g.ends_at > now())
    ),
    'shorts_limit', public.free_shorts_per_day()
  )
$$;

-- ---------------------------------------------------------------------------
-- Subscription events (written only by the RevenueCat webhook)
-- ---------------------------------------------------------------------------

-- Every event received, once. No reader can see this table.
create table public.subscription_events (
  event_id text primary key,
  type text not null,
  user_id uuid,
  product_id text,
  event_at timestamptz,
  outcome text,
  received_at timestamptz not null default now()
);
alter table public.subscription_events enable row level security;
revoke all on public.subscription_events from anon, authenticated;
grant all on public.subscription_events to service_role;

-- Applies one event. Safe to repeat, and safe when events arrive out of order: an
-- event older than the last one applied for that product is recorded and ignored.
-- p_ends_now: the access ends at the event's time (expiry, refund).
create function public.apply_subscription_event(
  p_event_id text,
  p_type text,
  p_user_id uuid,
  p_product_id text,
  p_expires_at timestamptz,
  p_event_at timestamptz,
  p_ends_now boolean default false,
  p_transfer_from uuid[] default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome text;
  v_ends timestamptz;
  v_last timestamptz;
  v_from uuid;
begin
  insert into public.subscription_events (event_id, type, user_id, product_id, event_at)
  values (p_event_id, p_type, p_user_id, p_product_id, p_event_at)
  on conflict (event_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    v_outcome := 'unknown_user';
  elsif p_type = 'TRANSFER' then
    -- A purchase restored under another account moves with it.
    foreach v_from in array coalesce(p_transfer_from, '{}') loop
      if v_from <> p_user_id then
        delete from public.subscriptions t using public.subscriptions f
          where t.user_id = p_user_id and f.user_id = v_from and f.product_id = t.product_id;
        update public.subscriptions set user_id = p_user_id where user_id = v_from;
        delete from public.access_grants t using public.access_grants f
          where t.user_id = p_user_id and f.user_id = v_from and f.source = t.source and f.source like 'subscription:%';
        update public.access_grants set user_id = p_user_id where user_id = v_from and source like 'subscription:%';
      end if;
    end loop;
    v_outcome := 'applied';
  elsif p_product_id is null or p_event_at is null then
    v_outcome := 'ignored';
  else
    select s.updated_at into v_last from public.subscriptions s where s.user_id = p_user_id and s.product_id = p_product_id for update;
    if v_last is not null and v_last > p_event_at then
      v_outcome := 'stale';
    else
      v_ends := case when p_ends_now then least(coalesce(p_expires_at, p_event_at), p_event_at) else p_expires_at end;
      insert into public.subscriptions (user_id, product_id, is_active, expires_at, updated_at)
      values (p_user_id, p_product_id, v_ends is null or v_ends > now(), v_ends, p_event_at)
      on conflict (user_id, product_id) do update
        set is_active = excluded.is_active, expires_at = excluded.expires_at, updated_at = excluded.updated_at;
      insert into public.access_grants (user_id, source, starts_at, ends_at)
      values (p_user_id, 'subscription:' || p_product_id, least(p_event_at, now()), v_ends)
      on conflict (user_id, source) do update set ends_at = excluded.ends_at;
      v_outcome := 'applied';
    end if;
  end if;

  update public.subscription_events set outcome = v_outcome where event_id = p_event_id;
  return v_outcome;
end
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke all on function
  public.has_access(), public.open_item_ids(), public.story_is_open(uuid, uuid[]), public.story_preview(uuid),
  public.library_counts(), public.free_shorts_per_day(), public.start_short(uuid, date), public.access_status(),
  public.daily_cards_for_reader(date), public.guard_daily_cards_date(date),
  public.apply_subscription_event(text, text, uuid, text, timestamptz, timestamptz, boolean, uuid[])
from public, anon, authenticated;

grant execute on function
  public.has_access(), public.open_item_ids(), public.story_is_open(uuid, uuid[]), public.story_preview(uuid),
  public.library_counts(), public.free_shorts_per_day(), public.access_status(),
  public.daily_cards_for_reader(date), public.guard_daily_cards_date(date)
to anon, authenticated, service_role;

grant execute on function public.start_short(uuid, date) to authenticated, service_role;
grant execute on function public.apply_subscription_event(text, text, uuid, text, timestamptz, timestamptz, boolean, uuid[]) to service_role;
