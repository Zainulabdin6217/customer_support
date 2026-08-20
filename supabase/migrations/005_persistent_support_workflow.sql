alter table public.conversations add column if not exists thread_key text;
alter table public.conversations add column if not exists pending_action jsonb;
create unique index if not exists conversations_thread_key_idx
on public.conversations(thread_key) where thread_key is not null;

drop policy if exists "customers read public case responses" on public.case_notes;
create policy "customers read public case responses" on public.case_notes
for select using (
  internal = false and exists(
    select 1 from public.support_cases
    where support_cases.id = case_notes.case_id
      and support_cases.user_id = auth.uid()
  )
);

create or replace function public.agent_open_conversation(p_thread_key text)
returns public.conversations
language plpgsql security definer set search_path = public as $$
declare result public.conversations;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into result from public.conversations
  where thread_key=p_thread_key and user_id=auth.uid();
  if found then return result; end if;
  if exists(select 1 from public.conversations where thread_key=p_thread_key) then
    raise exception 'Conversation belongs to another customer';
  end if;
  insert into public.conversations(user_id,thread_key,title)
  values(auth.uid(),p_thread_key,'Banking support') returning * into result;
  return result;
end;
$$;

create or replace function public.agent_store_exchange(
  p_thread_key text,
  p_customer_message text,
  p_agent_message text,
  p_pending_action jsonb default null,
  p_case_id uuid default null
) returns public.conversations
language plpgsql security definer set search_path = public as $$
declare conversation public.conversations;
begin
  conversation := public.agent_open_conversation(p_thread_key);
  if p_case_id is not null and not exists(
    select 1 from public.support_cases where id=p_case_id and user_id=auth.uid()
  ) then raise exception 'Case not found'; end if;
  insert into public.messages(conversation_id,user_id,role,content)
  values(conversation.id,auth.uid(),'customer',p_customer_message);
  insert into public.messages(conversation_id,user_id,role,content)
  values(conversation.id,auth.uid(),'agent',p_agent_message);
  update public.conversations set
    pending_action=p_pending_action,
    case_id=coalesce(p_case_id,case_id),
    updated_at=now()
  where id=conversation.id returning * into conversation;
  return conversation;
end;
$$;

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
    user_id,transaction_id,card_id,category,subject,description,priority,agent_summary
  ) values(
    auth.uid(),p_transaction_id,p_card_id,trim(p_category),trim(p_subject),
    trim(p_description),p_priority,'Created after authenticated agent investigation.'
  ) returning * into result;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'create_support_case','support_case',result.id,jsonb_build_object('category',p_category));
  return result;
end;
$$;

revoke all on function public.agent_open_conversation(text) from public;
revoke all on function public.agent_store_exchange(text,text,text,jsonb,uuid) from public;
grant execute on function public.agent_open_conversation(text) to authenticated;
grant execute on function public.agent_store_exchange(text,text,text,jsonb,uuid) to authenticated;
