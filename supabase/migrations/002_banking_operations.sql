create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_account_id uuid;
  generated_account_number text;
  opening_balance bigint := 25000000;
begin
  insert into public.profiles(id, full_name, email)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name', 'New customer'), new.email);

  generated_account_number := '1002' || lpad((abs(hashtext(new.id::text)) % 100000000)::text, 8, '0');
  insert into public.accounts(user_id, account_number, available_balance_minor, current_balance_minor)
  values(new.id, generated_account_number, opening_balance, opening_balance)
  returning id into new_account_id;

  insert into public.cards(user_id, account_id, last_four)
  values(new.id, new_account_id, right(generated_account_number, 4));

  insert into public.transactions(
    user_id, account_id, kind, status, direction, recipient_name, amount_minor,
    currency, reference, idempotency_key, completed_at
  ) values(
    new.id, new_account_id, 'cash_deposit', 'successful', 'credit', 'Demo opening balance',
    opening_balance, 'PKR', 'Simulated funds for the banking demo', 'opening-' || new.id, now()
  );
  return new;
end;
$$;

drop policy if exists "customers read own beneficiaries or staff" on public.beneficiaries;
create policy "customers read own beneficiaries or staff" on public.beneficiaries
for select using (user_id = auth.uid() or public.is_staff());

create or replace function public.add_beneficiary(
  p_name text,
  p_account_number text,
  p_bank_name text
) returns public.beneficiaries
language plpgsql security definer set search_path = public as $$
declare result public.beneficiaries;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(p_name)) < 2 or char_length(trim(p_account_number)) < 6 then
    raise exception 'Enter valid beneficiary details';
  end if;
  insert into public.beneficiaries(user_id,name,account_number,bank_name)
  values(auth.uid(),trim(p_name),trim(p_account_number),trim(p_bank_name)) returning * into result;
  return result;
end;
$$;

create or replace function public.create_transfer(
  p_beneficiary_id uuid,
  p_amount_minor bigint,
  p_reference text,
  p_idempotency_key text
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  source_account public.accounts;
  beneficiary public.beneficiaries;
  result public.transactions;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_amount_minor <= 0 then raise exception 'Amount must be greater than zero'; end if;
  if p_amount_minor > 10000000 then raise exception 'Transfer exceeds the 100,000 PKR demo limit'; end if;

  select * into source_account from public.accounts
  where user_id = auth.uid() and status = 'active' order by created_at limit 1 for update;
  if not found then raise exception 'No active account found'; end if;

  select * into beneficiary from public.beneficiaries
  where id = p_beneficiary_id and user_id = auth.uid();
  if not found then raise exception 'Beneficiary not found'; end if;

  select * into result from public.transactions
  where user_id = auth.uid() and idempotency_key = p_idempotency_key;
  if found then return result; end if;

  if source_account.available_balance_minor < p_amount_minor then
    raise exception 'Insufficient available balance';
  end if;

  update public.accounts set
    available_balance_minor = available_balance_minor - p_amount_minor,
    current_balance_minor = current_balance_minor - p_amount_minor
  where id = source_account.id;

  insert into public.transactions(
    user_id,account_id,beneficiary_id,kind,status,direction,recipient_name,
    recipient_account_masked,amount_minor,currency,reference,idempotency_key,completed_at
  ) values(
    auth.uid(),source_account.id,beneficiary.id,'transfer','successful','debit',beneficiary.name,
    '••••' || right(beneficiary.account_number,4),p_amount_minor,source_account.currency,
    nullif(trim(p_reference),''),p_idempotency_key,now()
  ) returning * into result;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'create_transfer','transaction',result.id,jsonb_build_object('amount_minor',p_amount_minor,'beneficiary_id',beneficiary.id));
  return result;
end;
$$;

create or replace function public.set_card_frozen(p_card_id uuid,p_frozen boolean)
returns public.cards language plpgsql security definer set search_path = public as $$
declare result public.cards;
begin
  update public.cards set status = case when p_frozen then 'frozen'::public.card_status else 'active'::public.card_status end
  where id = p_card_id and user_id = auth.uid() and status in ('active','frozen') returning * into result;
  if not found then raise exception 'Eligible card not found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_frozen then 'freeze_card' else 'unfreeze_card' end,'card',result.id,'{}');
  return result;
end;
$$;

revoke all on function public.add_beneficiary(text,text,text) from public;
revoke all on function public.create_transfer(uuid,bigint,text,text) from public;
revoke all on function public.set_card_frozen(uuid,boolean) from public;
grant execute on function public.add_beneficiary(text,text,text) to authenticated;
grant execute on function public.create_transfer(uuid,bigint,text,text) to authenticated;
grant execute on function public.set_card_frozen(uuid,boolean) to authenticated;
