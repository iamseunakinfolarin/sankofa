-- Phase 4: the Today tab. Adds a rule, a function and a view. Nothing is removed or renamed.

-- The story of the day is one story or one Short, never both.
alter table public.daily_schedule
  add constraint daily_schedule_story_or_short check (story_id is null or short_id is null);

-- A remainder that is never negative, for dates before the rotation's starting day.
create or replace function public.turn(p_day int, p_count int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case when p_count > 0 then ((p_day % p_count) + p_count) % p_count else 0 end
$$;

-- The picks for one date: the scheduled items, and for any slot that is empty,
-- unscheduled or unpublished, the published items of that kind taking turns by date.
-- The pick is the same for every reader. It runs with the reader's rights, so it
-- can only ever return published items.
create or replace function public.daily_cards(p_date date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_day int := p_date - date '2026-01-01';
  s public.daily_schedule%rowtype;
  v_story jsonb;
  v_short jsonb;
  v_proverb jsonb;
  v_phrase jsonb;
  v_person jsonb;
  v_fact jsonb;
  v_by_language jsonb;
  v_languages text[];
  v_language text;
  n int;
begin
  select * into s from public.daily_schedule d where d.date = p_date;

  if s.story_id is not null then
    select to_jsonb(x) into v_story from public.stories_list x where x.id = s.story_id;
  end if;
  if v_story is null and s.short_id is not null then
    select to_jsonb(x) into v_short from public.shorts_feed x where x.id = s.short_id;
  end if;
  if v_story is null and v_short is null then
    select count(*) into n from public.stories_list;
    if n > 0 then
      select to_jsonb(x) into v_story from public.stories_list x order by x.slug offset public.turn(v_day, n) limit 1;
    else
      select count(*) into n from public.shorts_feed;
      select to_jsonb(x) into v_short from public.shorts_feed x order by x.slug offset public.turn(v_day, n) limit 1;
    end if;
  end if;

  if s.proverb_id is not null then
    select to_jsonb(x) into v_proverb from public.proverbs_list x where x.id = s.proverb_id;
  end if;
  if v_proverb is null then
    select count(*) into n from public.proverbs_list;
    select to_jsonb(x) into v_proverb from public.proverbs_list x order by x.slug offset public.turn(v_day, n) limit 1;
  end if;

  if s.person_id is not null then
    select to_jsonb(x) into v_person from public.people_list x where x.id = s.person_id;
  end if;
  if v_person is null then
    select count(*) into n from public.people_list;
    select to_jsonb(x) into v_person from public.people_list x order by x.slug offset public.turn(v_day, n) limit 1;
  end if;

  if s.fact_id is not null then
    select to_jsonb(x) into v_fact from public.facts_list x where x.id = s.fact_id;
  end if;
  if v_fact is null then
    select count(*) into n from public.facts_list;
    select to_jsonb(x) into v_fact from public.facts_list x order by x.slug offset public.turn(v_day, n) limit 1;
  end if;

  -- Phrases: with nothing scheduled, the language changes each day and, within a
  -- language, the phrases take turns each time that language comes round.
  select array_agg(distinct x.language_code order by x.language_code) into v_languages from public.phrases_list x;
  if s.phrase_id is not null then
    select to_jsonb(x) into v_phrase from public.phrases_list x where x.id = s.phrase_id;
  end if;
  if v_phrase is null and v_languages is not null then
    n := cardinality(v_languages);
    v_language := v_languages[1 + public.turn(v_day, n)];
    select to_jsonb(x) into v_phrase
    from public.phrases_list x
    where x.language_code = v_language
    order by x.slug
    offset public.turn((v_day - public.turn(v_day, n)) / n, (select count(*)::int from public.phrases_list c where c.language_code = v_language))
    limit 1;
  end if;

  -- One phrase per language for the day, for readers who chose a favorite language.
  select jsonb_object_agg(l.code, (
    select to_jsonb(x)
    from public.phrases_list x
    where x.language_code = l.code
    order by x.slug
    offset public.turn(v_day, (select count(*)::int from public.phrases_list c where c.language_code = l.code))
    limit 1
  ))
  into v_by_language
  from unnest(coalesce(v_languages, '{}')) as l(code);

  return jsonb_build_object(
    'story', v_story,
    'short', v_short,
    'proverb', v_proverb,
    'phrase', v_phrase,
    'phrases_by_language', coalesce(v_by_language, '{}'::jsonb),
    'person', v_person,
    'fact', v_fact
  );
end
$$;

-- The days a reader may ask for: yesterday to tomorrow by the server's clock, which
-- covers "today" in every time zone. The app reads the row for its own calendar day.
create view public.today_cards
with (security_invoker = true)
as
select d::date as date, public.daily_cards(d::date) as cards
from generate_series(
  (now() at time zone 'utc')::date - 1,
  (now() at time zone 'utc')::date + 1,
  interval '1 day'
) as d;

revoke all on public.today_cards from anon, authenticated;
grant select on public.today_cards to anon, authenticated;
grant all on public.today_cards to service_role;
grant execute on function public.daily_cards(date), public.turn(int, int) to anon, authenticated, service_role;
