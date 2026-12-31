-- Phase 3: proverbs, phrases, Great Africans and facts.
-- This migration only adds columns, rules and views. Nothing is removed or renamed.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.people
  -- The short profile on a person's page. summary stays as the one-line version for cards.
  add column profile text,
  -- A "Great African": shown in the library and offered to the daily schedule.
  -- People who are only named in a story stay false.
  add column is_featured boolean not null default false,
  -- A featured profile of a living person gets a legal read before publishing.
  add column needs_legal_review boolean not null default false,
  add column legal_reviewed_at date;

-- Length of the recording, for the play button.
alter table public.phrases add column audio_ms int;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- Nothing is published without a named reviewer, a review date and enough sources.
-- Arguments: item type, then any columns that must be filled before publishing.
create or replace function public.enforce_publish_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type text := tg_argv[0];
  v_row jsonb := to_jsonb(new);
  v_min int := public.min_sources_for(v_type);
  v_count int;
  v_col text;
  v_featured boolean := v_type = 'person' and coalesce((v_row ->> 'is_featured')::boolean, false);
begin
  if not new.is_published then
    return new;
  end if;

  if coalesce(btrim(v_row ->> 'reviewed_by'), '') = '' or (v_row ->> 'reviewed_at') is null then
    raise exception 'cannot publish % "%": it needs a named reviewer and a review date', v_type, new.slug
      using errcode = 'check_violation';
  end if;

  -- A featured profile states facts about a real person, so it is sourced like a fact.
  if v_featured then
    v_min := 1;
  end if;

  if v_min > 0 then
    select count(*) into v_count
    from public.content_sources cs
    where cs.item_type = v_type and cs.item_id = new.id;
    if v_count < v_min then
      raise exception 'cannot publish % "%": it has % source(s) and needs at least %', v_type, new.slug, v_count, v_min
        using errcode = 'check_violation';
    end if;
  end if;

  if v_type = 'story' and (v_row ->> 'legal_reviewed_at') is null then
    if (v_row ->> 'needs_legal_review')::boolean then
      raise exception 'cannot publish story "%": it needs a legal read first', new.slug
        using errcode = 'check_violation';
    end if;
    -- A story about a living person always needs the legal read, flagged or not.
    if exists (
      select 1 from public.content_tags ct
      join public.people pe on pe.id = ct.tag_id
      where ct.item_type = 'story' and ct.item_id = new.id and ct.tag_type = 'person' and pe.is_living
    ) then
      raise exception 'cannot publish story "%": it is about a living person and needs a legal read first', new.slug
        using errcode = 'check_violation';
    end if;
  end if;

  if v_type = 'story' and not exists (
    select 1 from public.story_bodies b where b.story_id = new.id and jsonb_array_length(b.blocks) > 0
  ) then
    raise exception 'cannot publish story "%": it has no text', new.slug using errcode = 'check_violation';
  end if;

  if v_type = 'collection' and not exists (
    select 1 from public.stories st where st.collection_id = new.id and st.is_published
  ) then
    raise exception 'cannot publish collection "%": publish at least one of its stories first', new.slug
      using errcode = 'check_violation';
  end if;

  if v_type = 'person' and (v_row ->> 'legal_reviewed_at') is null then
    if (v_row ->> 'needs_legal_review')::boolean or (v_featured and (v_row ->> 'is_living')::boolean) then
      raise exception 'cannot publish person "%": a profile of a living person needs a legal read first', new.slug
        using errcode = 'check_violation';
    end if;
  end if;

  if v_featured then
    if coalesce(btrim(v_row ->> 'profile'), '') = '' then
      raise exception 'cannot publish person "%": a Great African needs a profile', new.slug using errcode = 'check_violation';
    end if;
    -- A portrait is optional, but one without a credit is never shown.
    if (v_row ->> 'portrait_key') is not null and coalesce(btrim(v_row ->> 'portrait_credit'), '') = '' then
      raise exception 'cannot publish person "%": the portrait needs a credit', new.slug using errcode = 'check_violation';
    end if;
  end if;

  for i in 1 .. tg_nargs - 1 loop
    v_col := tg_argv[i];
    if coalesce(btrim(v_row ->> v_col), '') = '' then
      raise exception 'cannot publish % "%": % is missing', v_type, new.slug, v_col
        using errcode = 'check_violation';
    end if;
  end loop;

  if new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end
$$;

-- A published item cannot drop below its minimum number of sources.
create or replace function public.guard_published_sources()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_min int := public.min_sources_for(old.item_type);
  v_published boolean;
  v_count int;
begin
  if old.item_type = 'person' then
    select pe.is_published, case when pe.is_featured then 1 else 0 end
      into v_published, v_min
    from public.people pe where pe.id = old.item_id;
  elsif v_min > 0 then
    execute format('select is_published from %s where id = $1', public.content_item_table(old.item_type))
      into v_published using old.item_id;
  end if;
  if coalesce(v_min, 0) = 0 then
    return old;
  end if;
  if coalesce(v_published, false) then
    select count(*) into v_count
    from public.content_sources cs
    where cs.item_type = old.item_type and cs.item_id = old.item_id;
    if v_count < v_min then
      raise exception 'a published % needs at least % source(s); unpublish it before removing sources', old.item_type, v_min
        using errcode = 'check_violation';
    end if;
  end if;
  return old;
end
$$;

-- A proverb always credits the people it comes from.
drop trigger proverbs_publish on public.proverbs;
create trigger proverbs_publish before insert or update on public.proverbs
  for each row execute function public.enforce_publish_rules('proverb', 'people_group');

-- ---------------------------------------------------------------------------
-- Views (security_invoker keeps row level security in force for the reader)
-- ---------------------------------------------------------------------------

create view public.proverbs_list
with (security_invoker = true)
as
select
  pr.id,
  pr.slug,
  pr.original_text,
  pr.translation,
  pr.meaning,
  pr.story_text,
  pr.people_group,
  pr.audio_key,
  pr.published_at,
  l.code as language_code,
  l.name as language_name,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('title', src.title, 'author', src.author, 'publisher', src.publisher, 'year', src.year, 'url', src.url)
      order by cs.sort_order, src.title)
    from public.content_sources cs
    join public.sources src on src.id = cs.source_id
    where cs.item_type = 'proverb' and cs.item_id = pr.id
  ), '[]'::jsonb) as sources
from public.proverbs pr
join public.languages l on l.id = pr.language_id
where pr.is_published;

create view public.phrases_list
with (security_invoker = true)
as
select
  ph.id,
  ph.slug,
  ph.original_text,
  ph.literal_translation,
  ph.usage_note,
  ph.audio_key,
  ph.audio_ms,
  ph.speaker_credit,
  ph.published_at,
  l.code as language_code,
  l.name as language_name
from public.phrases ph
join public.languages l on l.id = ph.language_id
where ph.is_published;

create view public.facts_list
with (security_invoker = true)
as
select
  f.id,
  f.slug,
  f.text,
  f.published_at,
  p.slug as pillar_slug,
  p.name as pillar_name,
  st.slug as story_slug,
  st.title as story_title,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('title', src.title, 'author', src.author, 'publisher', src.publisher, 'year', src.year, 'url', src.url)
      order by cs.sort_order, src.title)
    from public.content_sources cs
    join public.sources src on src.id = cs.source_id
    where cs.item_type = 'fact' and cs.item_id = f.id
  ), '[]'::jsonb) as sources
from public.facts f
join public.pillars p on p.id = f.pillar_id
left join public.stories st on st.id = f.story_id
where f.is_published;

-- The Great Africans library: featured people only.
create view public.people_list
with (security_invoker = true)
as
select
  pe.id,
  pe.slug,
  pe.name,
  pe.born,
  pe.died,
  pe.is_living,
  pe.summary,
  pe.portrait_key,
  pe.portrait_credit,
  co.code as country_code,
  co.name as country_name
from public.people pe
left join public.countries co on co.id = pe.country_id
where pe.is_published and pe.is_featured;

-- One person in one read, with every story and Short linked to them.
-- Any published person has a page, featured or not, so names on a story can be opened.
create view public.person_page
with (security_invoker = true)
as
select
  pe.id,
  pe.slug,
  pe.name,
  pe.born,
  pe.died,
  pe.is_living,
  pe.is_featured,
  pe.summary,
  pe.profile,
  pe.portrait_key,
  pe.portrait_credit,
  co.code as country_code,
  co.name as country_name,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('title', src.title, 'author', src.author, 'publisher', src.publisher, 'year', src.year, 'url', src.url)
      order by cs.sort_order, src.title)
    from public.content_sources cs
    join public.sources src on src.id = cs.source_id
    where cs.item_type = 'person' and cs.item_id = pe.id
  ), '[]'::jsonb) as sources,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('slug', sl.slug, 'title', sl.title, 'summary', sl.summary, 'reading_minutes', sl.reading_minutes,
        'collection_title', sl.collection_title)
      order by sl.collection_title, sl.sort_order, sl.slug)
    from public.content_tags ct
    join public.stories_list sl on sl.id = ct.item_id
    where ct.item_type = 'story' and ct.tag_type = 'person' and ct.tag_id = pe.id
  ), '[]'::jsonb) as stories,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('slug', sh.slug, 'title', sh.title, 'poster_key', sh.poster_key, 'duration_ms', sh.duration_ms)
      order by sh.sort_order, sh.slug)
    from public.shorts sh
    where sh.is_published and sh.story_id in (
      select ct.item_id from public.content_tags ct
      where ct.item_type = 'story' and ct.tag_type = 'person' and ct.tag_id = pe.id
    )
  ), '[]'::jsonb) as shorts
from public.people pe
left join public.countries co on co.id = pe.country_id
where pe.is_published;

-- The story page also lists its proverbs. A new column can only be added at the end.
create or replace view public.story_page
with (security_invoker = true)
as
select
  l.*,
  b.blocks,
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
  ), '[]'::jsonb) as proverbs
from public.stories_list l
left join public.story_bodies b on b.story_id = l.id;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant select on
  public.proverbs_list, public.phrases_list, public.facts_list, public.people_list, public.person_page
to anon, authenticated;
grant all on public.proverbs_list, public.phrases_list, public.facts_list, public.people_list, public.person_page to service_role;
