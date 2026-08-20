create or replace function public.create_support_case(
  p_category text,
  p_subject text,
  p_description text,
  p_transaction_id uuid default null,
  p_card_id uuid default null,
  p_priority public.case_priority default 'normal'
) returns public.support_cases
language plpgsql security definer set search_path = public as $$
declare result public.support_cases;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_transaction_id is not null and not exists(
    select 1 from public.transactions where id=p_transaction_id and user_id=auth.uid()
  ) then raise exception 'Transaction not found'; end if;
  if p_card_id is not null and not exists(
    select 1 from public.cards where id=p_card_id and user_id=auth.uid()
  ) then raise exception 'Card not found'; end if;
  insert into public.support_cases(
    user_id,transaction_id,card_id,category,subject,description,priority
  ) values(
    auth.uid(),p_transaction_id,p_card_id,trim(p_category),trim(p_subject),trim(p_description),p_priority
  ) returning * into result;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'create_support_case','support_case',result.id,jsonb_build_object('category',p_category));
  return result;
end;
$$;

revoke all on function public.create_support_case(text,text,text,uuid,uuid,public.case_priority) from public;
grant execute on function public.create_support_case(text,text,text,uuid,uuid,public.case_priority) to authenticated;
