create or replace function public.staff_update_case(
  p_case_id uuid,
  p_status public.case_status,
  p_resolution text default null,
  p_assign_to_self boolean default true
) returns public.support_cases
language plpgsql security definer set search_path = public as $$
declare result public.support_cases;
begin
  if not public.is_staff() then raise exception 'Staff access required'; end if;
  if p_status in ('resolved','rejected') and char_length(trim(coalesce(p_resolution,''))) < 5 then
    raise exception 'A resolution is required';
  end if;
  update public.support_cases set
    status=p_status,
    resolution=coalesce(nullif(trim(p_resolution),''),resolution),
    assigned_to=case when p_assign_to_self then auth.uid() else assigned_to end,
    updated_at=now(),
    resolved_at=case when p_status in ('resolved','rejected','closed') then now() else null end
  where id=p_case_id returning * into result;
  if not found then raise exception 'Case not found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'staff_update_case','support_case',result.id,jsonb_build_object('status',p_status));
  return result;
end;
$$;

create or replace function public.staff_add_case_note(
  p_case_id uuid,
  p_body text,
  p_internal boolean default true
) returns public.case_notes
language plpgsql security definer set search_path = public as $$
declare result public.case_notes;
begin
  if not public.is_staff() then raise exception 'Staff access required'; end if;
  if char_length(trim(p_body)) < 2 then raise exception 'Note cannot be empty'; end if;
  insert into public.case_notes(case_id,author_id,body,internal)
  values(p_case_id,auth.uid(),trim(p_body),p_internal) returning * into result;
  update public.support_cases set updated_at=now() where id=p_case_id;
  return result;
end;
$$;

revoke all on function public.staff_update_case(uuid,public.case_status,text,boolean) from public;
revoke all on function public.staff_add_case_note(uuid,text,boolean) from public;
grant execute on function public.staff_update_case(uuid,public.case_status,text,boolean) to authenticated;
grant execute on function public.staff_add_case_note(uuid,text,boolean) to authenticated;
