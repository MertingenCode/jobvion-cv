begin;
create function public.delete_application(p_user uuid, p_job uuid)
returns text language plpgsql set search_path = '' as $$
begin
  perform 1 from public.job_matches where id = p_job and user_id = p_user for update;
  if not found then return 'notFound'; end if;
  if exists(select 1 from public.application_attempts where job_id = p_job and status = 'running') then return 'running'; end if;
  delete from public.job_matches where id = p_job and user_id = p_user;
  return 'deleted';
end $$;
revoke execute on function public.delete_application(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_application(uuid, uuid) to service_role;
commit;
