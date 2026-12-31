-- Phase 5: accounts for readers aged 13 and over, and Explore.
-- Adds views and one function, and tightens one rule. No table is added, removed or renamed.

-- A reader under 13 never has an account, so the database refuses to hold one.
alter table public.profiles drop constraint profiles_age_band_check;
alter table public.profiles add constraint profiles_age_band_check check (age_band = '13_plus');

-- In-app account deletion. Removing the user removes every row that belongs to them
-- (profile, saves, likes, progress, days opened) through the tables' own cascades.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  delete from auth.users where id = (select auth.uid());
end
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Everything Explore can gather under a pillar, a country or an era.
-- Built on the list views, so it can only ever contain published items.
create view public.explore_items
with (security_invoker = true)
as
select 'pillar'::text as tag_kind, s.pillar_slug as tag_slug, 'story'::text as item_type, s.id as item_id, s.slug as item_slug,
       s.title, s.summary as detail, null::text as media_key
  from public.stories_list s
union all
select 'pillar', sh.pillar_slug, 'short', sh.id, sh.slug, sh.title, sh.description, sh.poster_key
  from public.shorts_feed sh
union all
select 'pillar', f.pillar_slug, 'fact', f.id, f.slug, f.text, null, null
  from public.facts_list f
union all
select ct.tag_type, co.code, 'story', s.id, s.slug, s.title, s.summary, null
  from public.content_tags ct
  join public.countries co on co.id = ct.tag_id
  join public.stories_list s on s.id = ct.item_id
  where ct.item_type = 'story' and ct.tag_type = 'country'
union all
select ct.tag_type, co.code, 'short', sh.id, sh.slug, sh.title, sh.description, sh.poster_key
  from public.content_tags ct
  join public.countries co on co.id = ct.tag_id
  join public.stories_list s on s.id = ct.item_id
  join public.shorts_feed sh on sh.story_slug = s.slug
  where ct.item_type = 'story' and ct.tag_type = 'country'
union all
select 'country', p.country_code, 'person', p.id, p.slug, p.name, p.summary, p.portrait_key
  from public.people_list p
  where p.country_code is not null
union all
select ct.tag_type, e.slug, 'story', s.id, s.slug, s.title, s.summary, null
  from public.content_tags ct
  join public.eras e on e.id = ct.tag_id
  join public.stories_list s on s.id = ct.item_id
  where ct.item_type = 'story' and ct.tag_type = 'era'
union all
select ct.tag_type, e.slug, 'short', sh.id, sh.slug, sh.title, sh.description, sh.poster_key
  from public.content_tags ct
  join public.eras e on e.id = ct.tag_id
  join public.stories_list s on s.id = ct.item_id
  join public.shorts_feed sh on sh.story_slug = s.slug
  where ct.item_type = 'story' and ct.tag_type = 'era';

-- The choices Explore offers: only those with something published under them.
create view public.explore_index
with (security_invoker = true)
as
select 'pillar'::text as kind, p.slug, p.name, p.sort_order, count(*)::int as item_count
  from public.pillars p
  join public.explore_items i on i.tag_kind = 'pillar' and i.tag_slug = p.slug
  group by p.id
union all
select 'country', co.code, co.name, 0, count(*)::int
  from public.countries co
  join public.explore_items i on i.tag_kind = 'country' and i.tag_slug = co.code
  group by co.id
union all
select 'era', e.slug, e.name, coalesce(e.start_year, 0), count(*)::int
  from public.eras e
  join public.explore_items i on i.tag_kind = 'era' and i.tag_slug = e.slug
  group by e.id
union all
-- A person is offered when they are a Great African or a published story is about them.
select 'person', pe.slug, pe.name, 0,
       (select count(*)::int from public.content_tags ct join public.stories_list s on s.id = ct.item_id
         where ct.item_type = 'story' and ct.tag_type = 'person' and ct.tag_id = pe.id)
  from public.people pe
  where pe.is_published and (pe.is_featured or exists (
    select 1 from public.content_tags ct join public.stories_list s on s.id = ct.item_id
    where ct.item_type = 'story' and ct.tag_type = 'person' and ct.tag_id = pe.id));

revoke all on public.explore_items, public.explore_index from anon, authenticated;
grant select on public.explore_items, public.explore_index to anon, authenticated;
grant all on public.explore_items, public.explore_index to service_role;
