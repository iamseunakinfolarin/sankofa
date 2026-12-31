-- Prime Sphere engine: first migration.
-- One Supabase project per app, so there is no app_id anywhere.
-- Every table has row level security. Published content is readable by anyone;
-- everything else is private to its owner or the server (service_role).

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.content_item_table(p_item_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_item_type
    when 'story' then 'public.stories'
    when 'short' then 'public.shorts'
    when 'proverb' then 'public.proverbs'
    when 'phrase' then 'public.phrases'
    when 'fact' then 'public.facts'
    when 'person' then 'public.people'
    when 'collection' then 'public.collections'
  end
$$;

create or replace function public.min_sources_for(p_item_type text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_item_type when 'story' then 2 when 'short' then 1 when 'fact' then 1 else 0 end
$$;

-- Slugs become share links, so they never change once set.
create or replace function public.forbid_slug_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'slug is permanent: cannot change "%" to "%" on %', old.slug, new.slug, tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Taxonomy
-- ---------------------------------------------------------------------------

create table public.pillars (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  sort_order int not null default 0,
  source_locale text not null default 'en'
);

create table public.countries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

create table public.eras (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  start_year int,
  end_year int
);

create table public.languages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

-- born and died are text because many historical dates are approximate ("c. 1280").
create table public.people (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  born text,
  died text,
  is_living boolean not null default false,
  country_id uuid references public.countries (id) on delete set null,
  summary text,
  portrait_key text,
  portrait_credit text,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  pillar_id uuid not null references public.pillars (id),
  cover_key text,
  cover_credit text, -- says where the cover came from, or that it is an illustration
  sort_order int not null default 0,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  collection_id uuid references public.collections (id) on delete set null,
  pillar_id uuid not null references public.pillars (id),
  title text not null,
  summary text,
  reading_minutes int,
  sort_order int not null default 0,
  is_free boolean not null default false,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  needs_legal_review boolean not null default false,
  legal_reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);
create index stories_collection_idx on public.stories (collection_id, sort_order);

-- The text of a story lives apart from its listing, so paid text can be locked
-- (Phase 6) by changing one policy, without moving any data.
-- blocks is an ordered list, each block with a permanent id that saved quotes and
-- reading positions point at:
-- [{ "id": "b1", "type": "heading" | "paragraph" | "image" | "quote", ... }]
create table public.story_bodies (
  story_id uuid primary key references public.stories (id) on delete cascade,
  blocks jsonb not null default '[]'::jsonb,
  -- The number the next new block will get. Ids are never reused.
  next_block_number int not null default 1,
  constraint story_bodies_blocks_is_array check (jsonb_typeof(blocks) = 'array')
);

create table public.shorts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  story_id uuid references public.stories (id) on delete set null,
  pillar_id uuid not null references public.pillars (id),
  title text not null,
  description text,
  is_dramatized boolean not null default false,
  duration_ms int,
  video_key text,
  poster_key text,
  captions_key text,
  sort_order int not null default 0,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);
create index shorts_feed_idx on public.shorts (is_published, sort_order, published_at desc);

create table public.proverbs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  language_id uuid not null references public.languages (id),
  original_text text not null,
  translation text not null,
  meaning text,
  story_text text,
  audio_key text, -- empty at launch; native speaker readings are added later
  people_group text,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);

create table public.phrases (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  language_id uuid not null references public.languages (id),
  original_text text not null,
  literal_translation text not null,
  usage_note text,
  audio_key text,
  speaker_credit text,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);

create table public.facts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  pillar_id uuid not null references public.pillars (id),
  text text not null,
  story_id uuid references public.stories (id) on delete set null,
  source_locale text not null default 'en',
  reviewed_by text,
  reviewed_at date,
  is_published boolean not null default false,
  published_at timestamptz
);

-- key is a fingerprint of the citation so the same source is stored once.
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  title text not null,
  author text,
  publisher text,
  year int,
  url text
);

create table public.content_sources (
  item_type text not null check (item_type in ('story', 'short', 'proverb', 'phrase', 'fact', 'person', 'collection')),
  item_id uuid not null,
  source_id uuid not null references public.sources (id) on delete restrict,
  sort_order int not null default 0,
  primary key (item_type, item_id, source_id)
);

create table public.content_tags (
  item_type text not null check (item_type in ('story', 'short', 'proverb', 'phrase', 'fact', 'person', 'collection')),
  item_id uuid not null,
  tag_type text not null check (tag_type in ('country', 'era', 'person', 'proverb')),
  tag_id uuid not null,
  primary key (item_type, item_id, tag_type, tag_id)
);
create index content_tags_by_tag_idx on public.content_tags (tag_type, tag_id);

-- Translation-ready text: the base text stays in the main tables, other
-- locales are rows here. fields is { "<column>": "<translated value>" }.
create table public.translations (
  item_type text not null check (item_type in ('story', 'short', 'proverb', 'phrase', 'fact', 'person', 'collection', 'pillar')),
  item_id uuid not null,
  locale text not null,
  fields jsonb not null,
  reviewed_by text,
  reviewed_at date,
  primary key (item_type, item_id, locale)
);

-- The story of the day is one story or one Short.
create table public.daily_schedule (
  date date primary key,
  story_id uuid references public.stories (id) on delete set null,
  short_id uuid references public.shorts (id) on delete set null,
  proverb_id uuid references public.proverbs (id) on delete set null,
  phrase_id uuid references public.phrases (id) on delete set null,
  person_id uuid references public.people (id) on delete set null,
  fact_id uuid references public.facts (id) on delete set null
);

-- ---------------------------------------------------------------------------
-- People and access
-- ---------------------------------------------------------------------------

-- Under-13 profiles hold no personal data. In kid-safe mode no row is created at all.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  age_band text not null check (age_band in ('under_13', '13_plus')),
  favorite_language_id uuid references public.languages (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.reading_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  story_id uuid not null references public.stories (id) on delete cascade,
  position numeric not null default 0 check (position >= 0 and position <= 1),
  block_id text,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

create table public.watch_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  short_id uuid not null references public.shorts (id) on delete cascade,
  position_ms int not null default 0,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, short_id)
);

-- block_id is '' for a whole item, or a story block id for a saved quote.
create table public.saves (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('story', 'short', 'proverb', 'phrase', 'fact', 'person', 'collection')),
  item_id uuid not null,
  block_id text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id, block_id)
);

create table public.likes (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('story', 'short', 'proverb', 'phrase', 'fact', 'person', 'collection')),
  item_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

-- Drives the free limits. Written by the server only.
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  item_id uuid,
  occurred_at timestamptz not null default now()
);
create index usage_events_user_idx on public.usage_events (user_id, kind, occurred_at desc);

create table public.daily_opens (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  primary key (user_id, date)
);

create table public.attribution (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text not null,
  campaign text,
  first_seen_at timestamptz not null default now()
);

-- Written only by the RevenueCat webhook.
create table public.subscriptions (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null,
  is_active boolean not null default false,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- The one table every access check reads.
create table public.access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);
create index access_grants_user_idx on public.access_grants (user_id, ends_at);

-- ---------------------------------------------------------------------------
-- Rules enforced by the database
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
begin
  if not new.is_published then
    return new;
  end if;

  if coalesce(btrim(v_row ->> 'reviewed_by'), '') = '' or (v_row ->> 'reviewed_at') is null then
    raise exception 'cannot publish % "%": it needs a named reviewer and a review date', v_type, new.slug
      using errcode = 'check_violation';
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
  if v_min = 0 then
    return old;
  end if;
  execute format('select is_published from %s where id = $1', public.content_item_table(old.item_type))
    into v_published using old.item_id;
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

-- item_type + item_id links have no foreign key, so check the item exists.
create or replace function public.check_content_link()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_found boolean;
  v_tag_table regclass;
begin
  if new.item_type <> 'pillar' then
    execute format('select exists (select 1 from %s where id = $1)', public.content_item_table(new.item_type))
      into v_found using new.item_id;
  else
    select exists (select 1 from public.pillars where id = new.item_id) into v_found;
  end if;
  if not v_found then
    raise exception '% % does not exist', new.item_type, new.item_id using errcode = 'foreign_key_violation';
  end if;

  if tg_table_name = 'content_tags' then
    v_tag_table := case (to_jsonb(new) ->> 'tag_type')
      when 'country' then 'public.countries'::regclass
      when 'era' then 'public.eras'::regclass
      when 'person' then 'public.people'::regclass
      when 'proverb' then 'public.proverbs'::regclass
    end;
    execute format('select exists (select 1 from %s where id = $1)', v_tag_table)
      into v_found using (to_jsonb(new) ->> 'tag_id')::uuid;
    if not v_found then
      raise exception 'tag % % does not exist', to_jsonb(new) ->> 'tag_type', to_jsonb(new) ->> 'tag_id'
        using errcode = 'foreign_key_violation';
    end if;
  end if;
  return new;
end
$$;

-- When an item is deleted, remove its links. Argument: item type.
create or replace function public.cleanup_content_links()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type text := tg_argv[0];
begin
  delete from public.content_tags where item_type = v_type and item_id = old.id;
  delete from public.translations where item_type = v_type and item_id = old.id;
  delete from public.saves where item_type = v_type and item_id = old.id;
  delete from public.likes where item_type = v_type and item_id = old.id;
  -- content_sources last, bypassing the published-sources guard: the item is already gone.
  delete from public.content_sources where item_type = v_type and item_id = old.id;
  return old;
end
$$;

create or replace function public.cleanup_tag_links()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.content_tags where tag_type = tg_argv[0] and tag_id = old.id;
  return old;
end
$$;

create trigger collections_publish before insert or update on public.collections
  for each row execute function public.enforce_publish_rules('collection');
create trigger stories_publish before insert or update on public.stories
  for each row execute function public.enforce_publish_rules('story');
create trigger shorts_publish before insert or update on public.shorts
  for each row execute function public.enforce_publish_rules('short', 'video_key', 'poster_key', 'captions_key', 'duration_ms');
create trigger proverbs_publish before insert or update on public.proverbs
  for each row execute function public.enforce_publish_rules('proverb');
-- Phrases are voiced by native speakers: no audio or no speaker credit, no publishing.
create trigger phrases_publish before insert or update on public.phrases
  for each row execute function public.enforce_publish_rules('phrase', 'audio_key', 'speaker_credit');
create trigger facts_publish before insert or update on public.facts
  for each row execute function public.enforce_publish_rules('fact');
create trigger people_publish before insert or update on public.people
  for each row execute function public.enforce_publish_rules('person');

create trigger content_sources_guard after delete on public.content_sources
  for each row execute function public.guard_published_sources();
create trigger content_sources_link before insert or update on public.content_sources
  for each row execute function public.check_content_link();
create trigger content_tags_link before insert or update on public.content_tags
  for each row execute function public.check_content_link();
create trigger translations_link before insert or update on public.translations
  for each row execute function public.check_content_link();

create trigger collections_cleanup after delete on public.collections
  for each row execute function public.cleanup_content_links('collection');
create trigger stories_cleanup after delete on public.stories
  for each row execute function public.cleanup_content_links('story');
create trigger shorts_cleanup after delete on public.shorts
  for each row execute function public.cleanup_content_links('short');
create trigger proverbs_cleanup after delete on public.proverbs
  for each row execute function public.cleanup_content_links('proverb');
create trigger phrases_cleanup after delete on public.phrases
  for each row execute function public.cleanup_content_links('phrase');
create trigger facts_cleanup after delete on public.facts
  for each row execute function public.cleanup_content_links('fact');
create trigger people_cleanup after delete on public.people
  for each row execute function public.cleanup_content_links('person');

create trigger countries_tag_cleanup after delete on public.countries
  for each row execute function public.cleanup_tag_links('country');
create trigger eras_tag_cleanup after delete on public.eras
  for each row execute function public.cleanup_tag_links('era');
create trigger people_tag_cleanup after delete on public.people
  for each row execute function public.cleanup_tag_links('person');
create trigger proverbs_tag_cleanup after delete on public.proverbs
  for each row execute function public.cleanup_tag_links('proverb');

create trigger pillars_slug before update on public.pillars for each row execute function public.forbid_slug_change();
create trigger eras_slug before update on public.eras for each row execute function public.forbid_slug_change();
create trigger people_slug before update on public.people for each row execute function public.forbid_slug_change();
create trigger collections_slug before update on public.collections for each row execute function public.forbid_slug_change();
create trigger stories_slug before update on public.stories for each row execute function public.forbid_slug_change();
create trigger shorts_slug before update on public.shorts for each row execute function public.forbid_slug_change();
create trigger proverbs_slug before update on public.proverbs for each row execute function public.forbid_slug_change();
create trigger phrases_slug before update on public.phrases for each row execute function public.forbid_slug_change();
create trigger facts_slug before update on public.facts for each row execute function public.forbid_slug_change();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

-- True when the caller can see the item. It runs with the caller's rights, so for
-- anonymous readers it is true only for published items.
create or replace function public.content_item_visible(p_item_type text, p_item_id uuid)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_found boolean;
begin
  if p_item_type = 'pillar' then
    return true;
  end if;
  execute format('select exists (select 1 from %s where id = $1)', public.content_item_table(p_item_type))
    into v_found using p_item_id;
  return v_found;
end
$$;

alter table public.pillars enable row level security;
alter table public.countries enable row level security;
alter table public.eras enable row level security;
alter table public.languages enable row level security;
alter table public.people enable row level security;
alter table public.collections enable row level security;
alter table public.stories enable row level security;
alter table public.story_bodies enable row level security;
alter table public.shorts enable row level security;
alter table public.proverbs enable row level security;
alter table public.phrases enable row level security;
alter table public.facts enable row level security;
alter table public.sources enable row level security;
alter table public.content_sources enable row level security;
alter table public.content_tags enable row level security;
alter table public.translations enable row level security;
alter table public.daily_schedule enable row level security;
alter table public.profiles enable row level security;
alter table public.reading_progress enable row level security;
alter table public.watch_progress enable row level security;
alter table public.saves enable row level security;
alter table public.likes enable row level security;
alter table public.usage_events enable row level security;
alter table public.daily_opens enable row level security;
alter table public.attribution enable row level security;
alter table public.subscriptions enable row level security;
alter table public.access_grants enable row level security;

-- Taxonomy and citations: readable by anyone.
create policy "anyone can read" on public.pillars for select to anon, authenticated using (true);
create policy "anyone can read" on public.countries for select to anon, authenticated using (true);
create policy "anyone can read" on public.eras for select to anon, authenticated using (true);
create policy "anyone can read" on public.languages for select to anon, authenticated using (true);
create policy "anyone can read" on public.sources for select to anon, authenticated using (true);

-- Content: readable once published.
create policy "published is readable" on public.people for select to anon, authenticated using (is_published);
create policy "published is readable" on public.collections for select to anon, authenticated using (is_published);
create policy "published is readable" on public.stories for select to anon, authenticated using (is_published);
create policy "published is readable" on public.shorts for select to anon, authenticated using (is_published);
create policy "published is readable" on public.proverbs for select to anon, authenticated using (is_published);
create policy "published is readable" on public.phrases for select to anon, authenticated using (is_published);
create policy "published is readable" on public.facts for select to anon, authenticated using (is_published);

-- Story text: readable when its story is. Phase 6 narrows this to free stories and subscribers.
create policy "text of visible stories" on public.story_bodies for select to anon, authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));

create policy "links of visible items" on public.content_sources for select to anon, authenticated
  using (public.content_item_visible(item_type, item_id));
create policy "links of visible items" on public.content_tags for select to anon, authenticated
  using (public.content_item_visible(item_type, item_id));
create policy "links of visible items" on public.translations for select to anon, authenticated
  using (public.content_item_visible(item_type, item_id));

-- The schedule is readable up to tomorrow (to cover every time zone), not beyond.
create policy "up to tomorrow" on public.daily_schedule for select to anon, authenticated
  using (date <= (now() at time zone 'utc')::date + 1);

-- A person's own rows.
create policy "own row: read" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "own row: insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own row: update" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows" on public.reading_progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.watch_progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.saves for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.likes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own rows: read" on public.daily_opens for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.daily_opens for insert to authenticated with check ((select auth.uid()) = user_id);

-- Read your own; only the server writes.
create policy "own rows: read" on public.usage_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "own row: read" on public.attribution for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: read" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: read" on public.access_grants for select to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

-- The Shorts feed in one read: the Short, its pillar, its story slug and its sources.
-- security_invoker keeps row level security in force for whoever reads the view.
create view public.shorts_feed
with (security_invoker = true)
as
select
  s.id,
  s.slug,
  s.title,
  s.description,
  s.is_dramatized,
  s.duration_ms,
  s.video_key,
  s.poster_key,
  s.captions_key,
  s.sort_order,
  s.published_at,
  p.slug as pillar_slug,
  p.name as pillar_name,
  st.slug as story_slug,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('title', src.title, 'author', src.author, 'publisher', src.publisher, 'year', src.year, 'url', src.url)
      order by cs.sort_order, src.title)
    from public.content_sources cs
    join public.sources src on src.id = cs.source_id
    where cs.item_type = 'short' and cs.item_id = s.id
  ), '[]'::jsonb) as sources
from public.shorts s
join public.pillars p on p.id = s.pillar_id
left join public.stories st on st.id = s.story_id
where s.is_published;

-- The library: collections with their pillar and how many stories can be read.
create view public.collections_list
with (security_invoker = true)
as
select
  c.id,
  c.slug,
  c.title,
  c.description,
  c.cover_key,
  c.cover_credit,
  c.sort_order,
  p.slug as pillar_slug,
  p.name as pillar_name,
  p.sort_order as pillar_sort_order,
  (select count(*)::int from public.stories st where st.collection_id = c.id and st.is_published) as story_count
from public.collections c
join public.pillars p on p.id = c.pillar_id
where c.is_published;

-- Story listings, without the text.
create view public.stories_list
with (security_invoker = true)
as
select
  st.id,
  st.slug,
  st.title,
  st.summary,
  st.reading_minutes,
  st.sort_order,
  st.is_free,
  st.published_at,
  p.slug as pillar_slug,
  p.name as pillar_name,
  c.slug as collection_slug,
  c.title as collection_title
from public.stories st
join public.pillars p on p.id = st.pillar_id
left join public.collections c on c.id = st.collection_id
where st.is_published;

-- One story in one read: the listing, the text, tags, sources and its Short.
-- blocks is null when the reader may not see the text.
create view public.story_page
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
  ) as short
from public.stories_list l
left join public.story_bodies b on b.story_id = l.id;

-- ---------------------------------------------------------------------------
-- Grants (explicit: nothing is exposed by default)
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;

grant select on
  public.pillars, public.countries, public.eras, public.languages, public.people,
  public.collections, public.stories, public.story_bodies, public.shorts, public.proverbs, public.phrases, public.facts,
  public.sources, public.content_sources, public.content_tags, public.translations,
  public.daily_schedule, public.shorts_feed, public.collections_list, public.stories_list, public.story_page
to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.reading_progress, public.watch_progress, public.saves, public.likes to authenticated;
grant select, insert on public.daily_opens to authenticated;
grant select on public.usage_events, public.attribution, public.subscriptions, public.access_grants to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
