create table public.action_approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  thread_key text not null,
  action_type text not null,
  payload jsonb not null default '{}'::jsonb,
  customer_message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index action_approvals_status_idx on public.action_approvals(status, created_at);

alter table public.action_approvals enable row level security;
create policy "customers read own approvals" on public.action_approvals
for select using (user_id = auth.uid() or public.is_staff());

create or replace function public.agent_request_approval(
  p_thread_key text,
  p_action_type text,
  p_payload jsonb,
  p_customer_message text
) returns public.action_approvals
language plpgsql security definer set search_path = public as $$
declare result public.action_approvals;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.action_approvals(user_id, thread_key, action_type, payload, customer_message)
  values(auth.uid(), p_thread_key, p_action_type, p_payload, p_customer_message)
  returning * into result;
  return result;
end;
$$;

create or replace function public.staff_decide_approval(
  p_approval_id uuid,
  p_approve boolean,
  p_note text default null
) returns public.action_approvals
language plpgsql security definer set search_path = public as $$
declare
  request public.action_approvals;
  card public.cards;
begin
  if not public.is_staff() then raise exception 'Staff access required'; end if;
  select * into request from public.action_approvals where id = p_approval_id for update;
  if not found then raise exception 'Approval request not found'; end if;
  if request.status <> 'pending' then raise exception 'This request was already decided'; end if;

  if p_approve then
    if request.action_type = 'freeze_card' then
      update public.cards set
        status = case when (request.payload->>'frozen')::boolean
          then 'frozen'::public.card_status else 'active'::public.card_status end
      where id = (request.payload->>'card_id')::uuid and status in ('active', 'frozen')
      returning * into card;
      if not found then raise exception 'Eligible card not found'; end if;
      insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
      values(
        auth.uid(),
        case when (request.payload->>'frozen')::boolean then 'freeze_card' else 'unfreeze_card' end,
        'card', card.id, jsonb_build_object('approved_request', p_approval_id)
      );
    else
      raise exception 'Unsupported action type for approval: %', request.action_type;
    end if;
  end if;

  update public.action_approvals set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_note = p_note
  where id = p_approval_id
  returning * into request;
  return request;
end;
$$;

revoke all on function public.agent_request_approval(text, text, jsonb, text) from public;
revoke all on function public.staff_decide_approval(uuid, boolean, text) from public;
grant execute on function public.agent_request_approval(text, text, jsonb, text) to authenticated;
grant execute on function public.staff_decide_approval(uuid, boolean, text) to authenticated;
