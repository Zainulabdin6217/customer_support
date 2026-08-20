# Northstar AI Banking Support

Northstar is a simulated digital bank with Supabase authentication,
customer-isolated banking data, LangGraph support, and human escalation.

## Current build phase

- Modern registration, login, password-recovery, customer and staff application shells
- Official Supabase browser authentication integration
- PostgreSQL migration covering profiles, accounts, beneficiaries, transactions, cards,
  conversations, messages, support cases, staff notes and audit logs
- Row-level security policies separating customers from staff
- Honest empty states: no fabricated balances, cards, transactions or cases
- Safe simulated transfers, beneficiaries and card controls
- Multi-domain LangGraph investigations with confirmation and human escalation
- Persistent conversations, agent actions, staff notes and customer-visible resolutions

Copy `frontend/.env.example` to `frontend/.env` and add your Supabase project URL and anon key.
Apply all migrations in `supabase/migrations` in numeric order. See `SUPABASE_SETUP.md` for the
complete configuration and `BANKING_TEST_CASES.md` for the new end-to-end scenarios.

## What is real in this project

- Supabase Auth verifies every signed-in customer.
- Row Level Security limits customers to their own banking records.
- The LangGraph agent investigates accounts, transactions, cards, and cases through controlled tools.
- Conversation state and confirmations are stored in Supabase.
- Confirmed risky requests create support cases for the employee queue.
- Customer, employee, and admin roles are enforced in the database.

## Start the backend

```powershell
cd D:\customer_agent
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m uvicorn customer_agent.api:app --host 127.0.0.1 --port 8011
```

API documentation: `http://127.0.0.1:8011/docs`

## Start the frontend

In a second PowerShell window:

```powershell
cd D:\customer_agent\frontend
pnpm install
pnpm dev
```

Frontend: `http://127.0.0.1:5173`

The interface supports Supabase registration/login, simulated transfers, agent support,
customer cases, and the separate employee case queue.

## Test the backend

```powershell
python -m pytest
python -m ruff check .
```

## End-to-end use cases

See `TEST_CASES.md` for exact UI and API test steps and expected results.

### 1. New user with no transactions

1. `POST /users` with a real test name and email.
2. `POST /chat` with the returned user ID, a new thread ID, and `Show my transactions`.
3. Expected: the agent says there are no transactions.

### 2. Normal transaction history

1. Create a user.
2. Create one transaction with `POST /users/{user_id}/transactions`.
3. Ask `Show my transaction history` through `POST /chat`.
4. Expected: the answer contains the exact generated transaction ID and stored values.

### 3. Detect an accidental duplicate

1. Create two successful transactions for the same user.
2. Use the same recipient, amount, and currency, with timestamps two minutes apart.
3. Ask `I think I paid twice`.
4. Expected: both transaction IDs are returned and `proposed_action` identifies the later record.

### 4. Confirm a duplicate-payment case

1. Complete use case 3.
2. Send `confirm` using the same `thread_id`.
3. Expected: one support case is created with `under_review` status.
4. Check it through `GET /users/{user_id}/support-cases`.

### 5. Cancel a proposed action

1. Complete use case 3 with a new thread.
2. Send `cancel` using the same thread ID.
3. Expected: no support case is created.

### 6. No false duplicate

Create transactions that differ by recipient, amount, currency, status, or more than ten minutes.
Ask about duplicates. Expected: no duplicate is reported.

### 7. Thread isolation

Use a thread ID with one user, then reuse it with another user. Expected: HTTP 403.

### 8. Idempotent confirmation

Repeat the duplicate flow for a transaction that already has an open case. Expected: the existing
case is returned instead of creating another open case.

## Current capabilities

- Create and list users for local development.
- Create and list transactions.
- Ask the agent for transaction history.
- Detect likely duplicate successful payments.
- Confirm or cancel a proposed duplicate-payment case.
- List support cases.
- Persist LangGraph conversation checkpoints.
- Prevent conversation state from crossing user accounts.
- Record support-case actions in an audit log.

## Production work still required

- OAuth/OIDC authentication and authorization.
- PostgreSQL plus migrations instead of SQLite.
- Payment-provider webhooks and signed event verification.
- Encryption, redaction, retention policies, rate limits, and monitoring.
- Human case-management integration and case-status updates.
- LLM structured intent extraction for broader language, with deterministic authorization retained.
