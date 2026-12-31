-- New views pick up the project's default privileges. Keep only what is granted on purpose: read access.
-- Every later migration that creates a view or table must do the same.
revoke all on public.proverbs_list, public.phrases_list, public.facts_list, public.people_list, public.person_page from anon, authenticated;
grant select on public.proverbs_list, public.phrases_list, public.facts_list, public.people_list, public.person_page to anon, authenticated;
