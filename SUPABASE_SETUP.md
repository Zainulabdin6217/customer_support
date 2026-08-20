# Supabase Setup

## 1. Create the hosted project

Create a Supabase project and keep email/password authentication enabled. This application is a
simulated bank and must not be connected to real payment credentials.

## 2. Apply migrations

Open the Supabase SQL editor and run these files in order:

1. `supabase/migrations/001_banking_foundation.sql`
2. `supabase/migrations/002_banking_operations.sql`
3. `supabase/migrations/003_agent_case_actions.sql`
4. `supabase/migrations/004_staff_case_operations.sql`
5. `supabase/migrations/005_persistent_support_workflow.sql`

Newly registered customers will receive one simulated PKR account, 250,000 PKR in demo funds,
an opening-balance ledger transaction, and one simulated debit card.

## 3. Configure the frontend

Copy `frontend/.env.example` to `frontend/.env` and set:

```text
VITE_API_URL=http://127.0.0.1:8010
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

## 4. Configure the backend

Copy `.env.example` to `.env` and set:

```text
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_ANON_KEY
OPENROUTER_API_KEY=YOUR_OPENROUTER_KEY
OPENROUTER_MODEL=openai/gpt-4o-mini
```

The backend validates each bearer token against Supabase Auth. It uses that same customer token
for database reads, so row-level security remains active. Do not put the OpenRouter key in the
frontend environment file.

## 5. Create a staff account

Register a normal account through the application. Then, in the Supabase SQL editor, promote that
specific account after verifying its email:

```sql
update public.profiles
set role = 'support'
where email = 'YOUR_STAFF_EMAIL';
```

Normal customers cannot promote themselves because the profile update policy prevents role
changes and the staff routes verify the stored role.

## 6. Restart both applications

```powershell
cd D:\customer_agent
py -m customer_agent
```

```powershell
cd D:\customer_agent\frontend
pnpm dev
```
