create extension if not exists pgcrypto;

create type public.app_role as enum ('customer', 'support', 'admin');
create type public.account_status as enum ('active', 'restricted', 'closed');
create type public.transaction_status as enum ('pending', 'successful', 'failed', 'cancelled', 'reversed');
create type public.transaction_kind as enum ('transfer', 'card_payment', 'cash_withdrawal', 'cash_deposit', 'fee', 'refund');
create type public.card_status as enum ('active', 'frozen', 'lost', 'stolen', 'expired');
create type public.case_status as enum ('open', 'waiting_customer', 'under_review', 'resolved', 'rejected', 'closed');
create type public.case_priority as enum ('low', 'normal', 'high', 'urgent');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 100),
  email text not null,
  phone text,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  account_number text not null unique,
  currency char(3) not null default 'PKR',
  available_balance_minor bigint not null default 0 check (available_balance_minor >= 0),
  current_balance_minor bigint not null default 0 check (current_balance_minor >= 0),
  status public.account_status not null default 'active',
  created_at timestamptz not null default now()
);

create table public.beneficiaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  account_number text not null,
  bank_name text not null,
  created_at timestamptz not null default now(),
  unique(user_id, account_number)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  account_id uuid not null references public.accounts(id) on delete restrict,
  beneficiary_id uuid references public.beneficiaries(id) on delete set null,
  kind public.transaction_kind not null,
  status public.transaction_status not null default 'pending',
  direction text not null check (direction in ('debit', 'credit')),
  recipient_name text,
  recipient_account_masked text,
  amount_minor bigint not null check (amount_minor > 0),
  fee_minor bigint not null default 0 check (fee_minor >= 0),
  currency char(3) not null default 'PKR',
  reference text,
  idempotency_key text not null,
  failure_reason text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(user_id, idempotency_key)
);
create index transactions_user_created_idx on public.transactions(user_id, created_at desc);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  display_name text not null default 'Everyday debit',
  last_four char(4) not null,
  status public.card_status not null default 'active',
  online_enabled boolean not null default true,
  international_enabled boolean not null default false,
  daily_limit_minor bigint not null default 10000000,
  created_at timestamptz not null default now()
);

create table public.support_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  transaction_id uuid references public.transactions(id) on delete set null,
  card_id uuid references public.cards(id) on delete set null,
  category text not null,
  subject text not null,
  description text not null,
  status public.case_status not null default 'open',
  priority public.case_priority not null default 'normal',
  assigned_to uuid references public.profiles(id) on delete set null,
  escalation_reason text,
  agent_summary text,
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index support_cases_queue_idx on public.support_cases(status, priority, created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  case_id uuid references public.support_cases(id) on delete set null,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('customer', 'agent', 'support', 'system')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.case_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.support_cases(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null,
  internal boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, email)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name', 'New customer'), new.email);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.beneficiaries enable row level security;
alter table public.transactions enable row level security;
alter table public.cards enable row level security;
alter table public.support_cases enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.case_notes enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role in ('support','admin'));
$$;

create policy "customers read own profile" on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy "customers update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = 'customer');
create policy "customers read own accounts" on public.accounts for select using (user_id = auth.uid() or public.is_staff());
create policy "customers manage own beneficiaries" on public.beneficiaries for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "customers read own transactions" on public.transactions for select using (user_id = auth.uid() or public.is_staff());
create policy "customers read own cards" on public.cards for select using (user_id = auth.uid() or public.is_staff());
create policy "customers read own cases" on public.support_cases for select using (user_id = auth.uid() or public.is_staff());
create policy "staff update cases" on public.support_cases for update using (public.is_staff()) with check (public.is_staff());
create policy "customers read own conversations" on public.conversations for select using (user_id = auth.uid() or public.is_staff());
create policy "customers read own messages" on public.messages for select using (user_id = auth.uid() or public.is_staff());
create policy "staff read case notes" on public.case_notes for select using (public.is_staff());
create policy "staff write case notes" on public.case_notes for insert with check (public.is_staff() and author_id = auth.uid());
create policy "staff read audit logs" on public.audit_logs for select using (public.is_staff());
