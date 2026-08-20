import { FormEvent, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Bot,
  Check,
  CheckCircle2,
  CreditCard,
  Headphones,
  LayoutDashboard,
  Landmark,
  LockKeyhole,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Send,
  Settings,
  ShieldAlert,
  Snowflake,
  Users,
  X,
} from "lucide-react";
import { supabase } from "./supabase";
import { sendAgentMessage } from "./bankApi";

type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: "customer" | "support" | "admin";
};
type Account = {
  id: string;
  account_number: string;
  currency: string;
  available_balance_minor: number;
  current_balance_minor: number;
  status: string;
};
type Tx = {
  id: string;
  recipient_name: string | null;
  amount_minor: number;
  currency: string;
  status: string;
  kind: string;
  created_at: string;
};
type Case = {
  id: string;
  user_id: string;
  subject: string;
  description: string;
  category: string;
  status: string;
  priority: string;
  agent_summary: string | null;
  resolution: string | null;
  created_at: string;
};
type Beneficiary = {
  id: string;
  name: string;
  account_number: string;
  bank_name: string;
};
type Card = {
  id: string;
  display_name: string;
  last_four: string;
  status: string;
  online_enabled: boolean;
  international_enabled: boolean;
  daily_limit_minor: number;
};
type Note = {
  id: string;
  case_id: string;
  body: string;
  internal: boolean;
  created_at: string;
};
type Approval = {
  id: string;
  user_id: string;
  action_type: string;
  payload: Record<string, unknown>;
  customer_message: string | null;
  status: string;
  created_at: string;
};

export default function BankApp() {
  const [profile, setProfile] = useState<Profile | null>(null),
    [accounts, setAccounts] = useState<Account[]>([]),
    [transactions, setTransactions] = useState<Tx[]>([]),
    [cases, setCases] = useState<Case[]>([]),
    [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]),
    [cards, setCards] = useState<Card[]>([]),
    [notes, setNotes] = useState<Note[]>([]),
    [approvals, setApprovals] = useState<Approval[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const route = location.pathname;
  const staff = route.startsWith("/staff");
  useEffect(() => {
    (async () => {
      if (!supabase) {
        location.replace("/login");
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        location.replace("/login");
        return;
      }
      const [p, a, t, c, b, cardRows, noteRows, approvalRows] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,full_name,email,role")
          .eq("id", user.id)
          .single(),
        supabase.from("accounts").select("*").order("created_at"),
        supabase
          .from("transactions")
          .select(
            "id,recipient_name,amount_minor,currency,status,kind,created_at",
          )
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("support_cases")
          .select(
            "id,user_id,subject,description,category,status,priority,agent_summary,resolution,created_at",
          )
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("beneficiaries")
          .select("id,name,account_number,bank_name")
          .order("created_at"),
        supabase
          .from("cards")
          .select(
            "id,display_name,last_four,status,online_enabled,international_enabled,daily_limit_minor",
          )
          .order("created_at"),
        supabase
          .from("case_notes")
          .select("id,case_id,body,internal,created_at")
          .order("created_at"),
        supabase
          .from("action_approvals")
          .select("id,user_id,action_type,payload,customer_message,status,created_at")
          .eq("status", "pending")
          .order("created_at"),
      ]);
      if (p.error) setError(p.error.message);
      else {
        setProfile(p.data);
        if (p.data.role !== "customer" && !route.startsWith("/staff")) {
          location.replace("/staff/cases");
          return;
        }
      }
      setAccounts(a.data ?? []);
      setTransactions(t.data ?? []);
      setCases(c.data ?? []);
      setBeneficiaries(b.data ?? []);
      setCards(cardRows.data ?? []);
      setNotes(noteRows.data ?? []);
      setApprovals(approvalRows.data ?? []);
      setLoading(false);
    })();
  }, []);
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("action-approvals-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "action_approvals" },
        (change) => {
          const row = change.new as Approval | undefined;
          const removedId = (change.old as { id?: string } | undefined)?.id;
          setApprovals((rows) => {
            if (change.eventType === "DELETE" || !row) {
              return rows.filter((item) => item.id !== removedId);
            }
            if (row.status !== "pending") {
              return rows.filter((item) => item.id !== row.id);
            }
            return rows.some((item) => item.id === row.id)
              ? rows.map((item) => (item.id === row.id ? row : item))
              : [row, ...rows];
          });
        },
      )
      .subscribe();
    return () => {
      void supabase?.removeChannel(channel);
    };
  }, []);
  async function logout() {
    await supabase?.auth.signOut();
    location.replace("/login");
  }
  if (loading)
    return (
      <div className="app-loading">
        <Landmark />
        <span>Opening your secure workspace…</span>
      </div>
    );
  if (staff && profile?.role === "customer")
    return (
      <div className="access-denied">
        <ShieldAlert />
        <h1>Staff access required</h1>
        <p>This area is restricted to bank support employees.</p>
        <a href="/dashboard">Return to banking</a>
      </div>
    );
  if (profile && profile.role !== "customer")
    return (
      <div className="bank-shell staff-shell">
        <aside className="bank-sidebar staff-sidebar">
          <a className="bank-brand" href="/staff/cases">
            <span>
              <Landmark />
            </span>
            <b>Northstar Ops</b>
          </a>
          <nav>
            <Nav href="/staff/cases" icon={<Users />} label="Case queue" />
            <Nav
              href="/staff/approvals"
              icon={<Bell />}
              label="Approvals"
              badge={approvals.length}
            />
          </nav>
          <div className="sidebar-foot">
            <button onClick={logout}>
              <LogOut /> Sign out
            </button>
          </div>
        </aside>
        <main className="bank-main">
          <header className="bank-top">
            <button className="menu">
              <Menu />
            </button>
            <div>
              <span>Bank support operations</span>
              <strong>{profile.full_name}</strong>
            </div>
          </header>
          {error && <div className="form-error">{error}</div>}
          {route === "/staff/approvals" ? (
            <ApprovalsQueue approvals={approvals} />
          ) : (
            <StaffCases cases={cases} notes={notes} />
          )}
        </main>
      </div>
    );
  const customerPage =
    route === "/support" ? (
      <Support cases={cases} notes={notes} />
    ) : route === "/transfer" ? (
      <Transfer account={accounts[0]} beneficiaries={beneficiaries} />
    ) : route === "/transactions" ? (
      <Transactions transactions={transactions} />
    ) : route === "/cards" ? (
      <Cards cards={cards} />
    ) : route === "/settings" ? (
      <ProfileSettings profile={profile} />
    ) : (
      <Dashboard
        profile={profile}
        accounts={accounts}
        transactions={transactions}
        cases={cases}
      />
    );
  return (
    <div className="bank-shell">
      <aside className="bank-sidebar">
        <a className="bank-brand" href="/dashboard">
          <span>
            <Landmark />
          </span>
          <b>Northstar</b>
        </a>
        <nav>
          <Nav href="/dashboard" icon={<LayoutDashboard />} label="Overview" />
          <Nav href="/transfer" icon={<ArrowUpRight />} label="Send money" />
          <Nav
            href="/transactions"
            icon={<ReceiptText />}
            label="Transactions"
          />
          <Nav href="/cards" icon={<CreditCard />} label="Cards" />
          <Nav href="/support" icon={<Headphones />} label="Support" />
          {profile?.role !== "customer" && (
            <Nav href="/staff/cases" icon={<Users />} label="Staff cases" />
          )}
        </nav>
        <div className="sidebar-foot">
          <Nav href="/settings" icon={<Settings />} label="Settings" />
          <button onClick={logout}>
            <LogOut /> Sign out
          </button>
        </div>
      </aside>
      <main className="bank-main">
        <header className="bank-top">
          <button className="menu">
            <Menu />
          </button>
          <div>
            <span>Secure banking</span>
            <strong>{profile?.full_name || "Customer"}</strong>
          </div>
        </header>
        {error && <div className="form-error">{error}</div>}
        {staff ? <StaffCases cases={cases} notes={notes} /> : customerPage}
      </main>
    </div>
  );
}
function Nav({
  href,
  icon,
  label,
  badge,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  return (
    <a className={location.pathname === href ? "active" : ""} href={href}>
      {icon}
      <span>{label}</span>
      {!!badge && <b className="nav-badge">{badge}</b>}
    </a>
  );
}
function Dashboard({
  profile,
  accounts,
  transactions,
  cases,
}: {
  profile: Profile | null;
  accounts: Account[];
  transactions: Tx[];
  cases: Case[];
}) {
  const account = accounts[0];
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">CUSTOMER OVERVIEW</p>
          <h1>Good day, {profile?.full_name?.split(" ")[0] || "there"}</h1>
          <p>Your real banking records will appear here as they are created.</p>
        </div>
        <a className="primary-button small" href="/transfer">
          <ArrowUpRight /> Send money
        </a>
      </div>
      <div className="summary-grid">
        <section className="balance-card">
          <span>Available balance</span>
          <strong>
            {account
              ? `${(account.available_balance_minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} ${account.currency}`
              : "—"}
          </strong>
          <small>
            {account
              ? `Account • ${account.account_number.slice(-4)}`
              : "No bank account has been provisioned yet"}
          </small>
        </section>
        <section className="metric-card">
          <ReceiptText />
          <span>Recent transactions</span>
          <strong>{transactions.length}</strong>
        </section>
        <section className="metric-card">
          <Headphones />
          <span>Open support cases</span>
          <strong>
            {
              cases.filter(
                (item) =>
                  !["resolved", "closed", "rejected"].includes(item.status),
              ).length
            }
          </strong>
        </section>
      </div>
      <section className="data-card">
        <div className="card-heading">
          <div>
            <h2>Recent activity</h2>
            <p>Transactions belonging only to your authenticated account.</p>
          </div>
          <a href="/transactions">View all</a>
        </div>
        {transactions.length ? (
          <div className="transaction-list">
            {transactions.map((tx) => (
              <article key={tx.id}>
                <span className="transaction-icon">
                  <ReceiptText />
                </span>
                <div>
                  <strong>
                    {tx.recipient_name || tx.kind.replaceAll("_", " ")}
                  </strong>
                  <small>
                    {new Date(tx.created_at).toLocaleString()} · {tx.status}
                  </small>
                </div>
                <b>
                  -
                  {(tx.amount_minor / 100).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                  })}{" "}
                  {tx.currency}
                </b>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="No transactions yet"
            text="Completed banking activity will appear here; the interface never invents records."
          />
        )}
      </section>
    </div>
  );
}
function Transfer({
  account,
  beneficiaries,
}: {
  account?: Account;
  beneficiaries: Beneficiary[];
}) {
  const [adding, setAdding] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [review, setReview] = useState<{
      beneficiaryId: string;
      beneficiaryName: string;
      amountMinor: number;
      reference: string;
      idempotencyKey: string;
    } | null>(null);
  async function addBeneficiary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.rpc("add_beneficiary", {
      p_name: String(form.get("name")),
      p_account_number: String(form.get("account_number")),
      p_bank_name: String(form.get("bank_name")),
    });
    if (error) setError(error.message);
    else location.reload();
    setBusy(false);
  }
  function prepareTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const beneficiaryId = String(form.get("beneficiary"));
    const beneficiary = beneficiaries.find((item) => item.id === beneficiaryId);
    if (!beneficiary) {
      setError("Select a valid beneficiary.");
      return;
    }
    setReview({
      beneficiaryId,
      beneficiaryName: beneficiary.name,
      amountMinor: Math.round(Number(form.get("amount")) * 100),
      reference: String(form.get("reference") || ""),
      idempotencyKey: crypto.randomUUID(),
    });
  }
  async function confirmTransfer() {
    if (!supabase || !review) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("create_transfer", {
      p_beneficiary_id: review.beneficiaryId,
      p_amount_minor: review.amountMinor,
      p_reference: review.reference,
      p_idempotency_key: review.idempotencyKey,
    });
    if (error) setError(error.message);
    else {
      setNotice(`Transfer completed. Reference: ${data.id}`);
      setReview(null);
    }
    setBusy(false);
  }
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">PAYMENTS</p>
          <h1>Send money</h1>
          <p>
            Transfers are processed atomically and protected against repeated
            requests.
          </p>
        </div>
      </div>
      <div className="operation-grid">
        <section className="data-card form-card">
          <div className="card-heading">
            <div>
              <h2>New transfer</h2>
              <p>
                Available:{" "}
                {account
                  ? `${(account.available_balance_minor / 100).toLocaleString()} ${account.currency}`
                  : "No account"}
              </p>
            </div>
          </div>
          {error && <div className="form-error">{error}</div>}
          {notice && <div className="form-notice">{notice}</div>}
          <form className="bank-form" onSubmit={prepareTransfer}>
            <label>
              Beneficiary
              <select name="beneficiary" required defaultValue="">
                <option value="" disabled>
                  Select a beneficiary
                </option>
                {beneficiaries.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name} · {item.bank_name} ·{" "}
                    {item.account_number.slice(-4)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amount (PKR)
              <input
                name="amount"
                type="number"
                min="1"
                max="100000"
                step="0.01"
                required
                placeholder="0.00"
              />
            </label>
            <label>
              Reference (optional)
              <input
                name="reference"
                maxLength={120}
                placeholder="What is this payment for?"
              />
            </label>
            <div className="confirmation-note">
              <LockKeyhole /> Transfers use your authenticated account
              automatically. Customer IDs and balances cannot be supplied by
              this form.
            </div>
            <button
              className="primary-button"
              disabled={busy || !account || beneficiaries.length === 0}
            >
              {busy ? "Processing…" : "Review and send"}
              <ArrowUpRight />
            </button>
          </form>
          {review && (
            <div className="transfer-review">
              <p className="eyebrow">CONFIRM TRANSFER</p>
              <h3>{review.beneficiaryName}</h3>
              <strong>
                {(review.amountMinor / 100).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}{" "}
                PKR
              </strong>
              <small>{review.reference || "No payment reference"}</small>
              <div>
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={confirmTransfer}
                >
                  {busy ? "Processing…" : "Confirm and send"}
                </button>
                <button
                  className="cancel-review"
                  disabled={busy}
                  onClick={() => setReview(null)}
                >
                  Go back
                </button>
              </div>
            </div>
          )}
        </section>
        <section className="data-card">
          <div className="card-heading">
            <div>
              <h2>Beneficiaries</h2>
              <p>People and accounts you can pay.</p>
            </div>
            <button
              className="mini-button"
              onClick={() => setAdding((v) => !v)}
            >
              <Plus /> Add
            </button>
          </div>
          {adding && (
            <form className="bank-form compact-form" onSubmit={addBeneficiary}>
              <label>
                Name
                <input name="name" required minLength={2} />
              </label>
              <label>
                Account number
                <input name="account_number" required minLength={6} />
              </label>
              <label>
                Bank name
                <input name="bank_name" required minLength={2} />
              </label>
              <button className="primary-button" disabled={busy}>
                Save beneficiary
              </button>
            </form>
          )}
          {beneficiaries.length ? (
            <div className="beneficiary-list">
              {beneficiaries.map((item) => (
                <article key={item.id}>
                  <span>{item.name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      {item.bank_name} · ••••{item.account_number.slice(-4)}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="No beneficiaries"
              text="Add a beneficiary before making your first transfer."
            />
          )}
        </section>
      </div>
    </div>
  );
}
function Transactions({ transactions }: { transactions: Tx[] }) {
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">ACTIVITY</p>
          <h1>Transactions</h1>
          <p>Complete, authenticated banking activity for your account.</p>
        </div>
      </div>
      <section className="data-card">
        {transactions.length ? (
          <div className="transaction-list detailed">
            {transactions.map((tx) => (
              <article key={tx.id}>
                <span
                  className={`transaction-icon ${tx.kind === "cash_deposit" ? "credit" : ""}`}
                >
                  {tx.kind === "cash_deposit" ? (
                    <ArrowDownLeft />
                  ) : (
                    <ArrowUpRight />
                  )}
                </span>
                <div>
                  <strong>
                    {tx.recipient_name || tx.kind.replaceAll("_", " ")}
                  </strong>
                  <small>
                    {tx.id} · {new Date(tx.created_at).toLocaleString()} ·{" "}
                    {tx.status}
                  </small>
                </div>
                <b
                  className={tx.kind === "cash_deposit" ? "credit-amount" : ""}
                >
                  {tx.kind === "cash_deposit" ? "+" : "-"}
                  {(tx.amount_minor / 100).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                  })}{" "}
                  {tx.currency}
                </b>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="No transactions"
            text="Your transaction history will appear after account activity."
          />
        )}
      </section>
    </div>
  );
}
function Cards({ cards }: { cards: Card[] }) {
  const [busy, setBusy] = useState("");
  async function toggle(card: Card) {
    if (!supabase) return;
    setBusy(card.id);
    const { error } = await supabase.rpc("set_card_frozen", {
      p_card_id: card.id,
      p_frozen: card.status === "active",
    });
    if (error) alert(error.message);
    else location.reload();
  }
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">CARD CONTROLS</p>
          <h1>Your cards</h1>
          <p>
            Freeze an active simulated card immediately if something looks
            wrong.
          </p>
        </div>
      </div>
      {cards.length ? (
        <div className="cards-grid">
          {cards.map((card) => (
            <section className="payment-card" key={card.id}>
              <div className="card-brand">
                <Landmark />
                <span>DEBIT</span>
              </div>
              <strong>•••• •••• •••• {card.last_four}</strong>
              <div>
                <span>{card.display_name}</span>
                <span className={`card-state ${card.status}`}>
                  {card.status}
                </span>
              </div>
              <button
                onClick={() => toggle(card)}
                disabled={
                  busy === card.id ||
                  !["active", "frozen"].includes(card.status)
                }
              >
                <Snowflake />
                {card.status === "active" ? "Freeze card" : "Unfreeze card"}
              </button>
            </section>
          ))}
        </div>
      ) : (
        <section className="data-card">
          <Empty
            title="No cards"
            text="A simulated debit card is provisioned with a new banking account."
          />
        </section>
      )}
    </div>
  );
}
function ProfileSettings({ profile }: { profile: Profile | null }) {
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">ACCOUNT</p>
          <h1>Profile and security</h1>
          <p>
            Sensitive identity and authentication operations remain controlled
            by Supabase.
          </p>
        </div>
      </div>
      <section className="data-card profile-card">
        <div>
          <span>Full name</span>
          <strong>{profile?.full_name || "—"}</strong>
        </div>
        <div>
          <span>Email</span>
          <strong>{profile?.email || "—"}</strong>
        </div>
        <div>
          <span>Access role</span>
          <strong>{profile?.role || "—"}</strong>
        </div>
        <div className="security-state">
          <CheckCircle2 />
          <span>
            <strong>Protected session</strong>
            <small>
              Your current session was verified before this page loaded.
            </small>
          </span>
        </div>
      </section>
    </div>
  );
}
function Support({ cases, notes }: { cases: Case[]; notes: Note[] }) {
  const [threadId, setThreadId] = useState(() => {
      const existing = localStorage.getItem("northstar-support-thread");
      if (existing) return existing;
      const created = crypto.randomUUID();
      localStorage.setItem("northstar-support-thread", created);
      return created;
    }),
    [messages, setMessages] = useState<
      Array<{ role: "customer" | "agent"; text: string }>
    >([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    void (async () => {
      const { data: conversation } = await supabase
        .from("conversations")
        .select("id")
        .eq("thread_key", threadId)
        .maybeSingle();
      if (!conversation) return;
      const { data } = await supabase
        .from("messages")
        .select("role,content")
        .eq("conversation_id", conversation.id)
        .order("created_at");
      setMessages(
        (data ?? [])
          .filter((item) => item.role !== "system")
          .map((item) => ({
            role: item.role === "customer" ? "customer" : "agent",
            text: item.content,
          })),
      );
    })();
  }, [threadId]);
  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!message.trim() || busy) return;
    const text = message.trim();
    setMessage("");
    setMessages((rows) => [...rows, { role: "customer", text }]);
    setBusy(true);
    setError("");
    try {
      const reply = await sendAgentMessage(threadId, text);
      setMessages((rows) => [...rows, { role: "agent", text: reply.reply }]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function startNewChat() {
    const created = crypto.randomUUID();
    localStorage.setItem("northstar-support-thread", created);
    setThreadId(created);
    setMessages([]);
    setMessage("");
    setError("");
  }
  return (
    <div className="workspace support-workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">INTELLIGENT SUPPORT</p>
          <h1>How can we help?</h1>
          <p>
            The agent investigates your authenticated banking records before
            answering.
          </p>
        </div>
      </div>
      <div className="support-grid">
        <section className="assistant-card">
          <div className="assistant-heading">
            <span>
              <Bot />
            </span>
            <div>
              <h2>Northstar Assistant</h2>
              <p>Database-grounded support · Human escalation</p>
            </div>
            <button
              type="button"
              className="mini-button new-chat-button"
              onClick={startNewChat}
              disabled={busy}
            >
              <Plus /> New chat
            </button>
          </div>
          {error && <div className="form-error agent-error">{error}</div>}
          <div className={`agent-messages ${messages.length ? "" : "empty"}`}>
            {messages.length ? (
              messages.map((item, index) => (
                <div className={`agent-bubble ${item.role}`} key={index}>
                  {item.role === "agent" && <Bot />}
                  <p>{item.text}</p>
                </div>
              ))
            ) : (
              <div className="assistant-empty">
                <Bot />
                <h3>Start a secure conversation</h3>
                <p>
                  Ask about transfers, duplicates, balances, cards, ATM
                  withdrawals, fees, security concerns or existing cases.
                </p>
              </div>
            )}
            {busy && (
              <div className="agent-thinking">
                Checking your banking records…
              </div>
            )}
          </div>
          <div className="agent-suggestions">
            <button onClick={() => setMessage("Show my recent transactions")}>
              Recent transactions
            </button>
            <button onClick={() => setMessage("I think I paid twice")}>
              Duplicate payment
            </button>
            <button onClick={() => setMessage("I lost my card")}>
              Lost card
            </button>
          </div>
          <form className="support-composer" onSubmit={send}>
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Describe what happened…"
            />
            <button disabled={!message.trim() || busy}>
              <Send />
            </button>
          </form>
        </section>
        <section className="data-card">
          <div className="card-heading">
            <div>
              <h2>Your cases</h2>
              <p>AI and human resolutions in one place.</p>
            </div>
          </div>
          {cases.length ? (
            cases.map((item) => (
              <article className="case-row" key={item.id}>
                <div>
                  <strong>{item.subject}</strong>
                  <small>
                    {item.category} ·{" "}
                    {new Date(item.created_at).toLocaleDateString()}
                  </small>
                  {item.resolution && (
                    <p className="case-response">Resolution: {item.resolution}</p>
                  )}
                  {notes
                    .filter((note) => note.case_id === item.id && !note.internal)
                    .map((note) => (
                      <p className="case-response" key={note.id}>
                        Human support: {note.body}
                      </p>
                    ))}
                </div>
                <span>{item.status.replaceAll("_", " ")}</span>
              </article>
            ))
          ) : (
            <Empty
              title="No support cases"
              text="Cases created by the agent or staff will appear here."
            />
          )}
        </section>
      </div>
    </div>
  );
}
function ApprovalsQueue({ approvals }: { approvals: Approval[] }) {
  const [busyId, setBusyId] = useState<string | null>(null),
    [error, setError] = useState("");
  async function decide(id: string, approve: boolean) {
    if (!supabase) return;
    setBusyId(id);
    setError("");
    const { error } = await supabase.rpc("staff_decide_approval", {
      p_approval_id: id,
      p_approve: approve,
      p_note: null,
    });
    if (error) setError(error.message);
    setBusyId(null);
  }
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">HUMAN APPROVAL</p>
          <h1>Pending approvals</h1>
          <p>Sensitive actions the agent cannot complete without your sign-off.</p>
        </div>
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="data-card approvals-card">
        {approvals.length ? (
          approvals.map((item) => (
            <div className="approval-row" key={item.id}>
              <div>
                <strong>{item.action_type.replaceAll("_", " ")}</strong>
                <small>{new Date(item.created_at).toLocaleString()}</small>
                {item.customer_message && <p>&ldquo;{item.customer_message}&rdquo;</p>}
                <code>{JSON.stringify(item.payload)}</code>
              </div>
              <div className="approval-actions">
                <button
                  className="mini-button"
                  disabled={busyId === item.id}
                  onClick={() => decide(item.id, true)}
                >
                  <Check /> Approve
                </button>
                <button
                  className="mini-button danger"
                  disabled={busyId === item.id}
                  onClick={() => decide(item.id, false)}
                >
                  <X /> Reject
                </button>
              </div>
            </div>
          ))
        ) : (
          <Empty
            title="Nothing waiting"
            text="Approval requests from the agent will appear here the moment a customer confirms one."
          />
        )}
      </div>
    </div>
  );
}
function StaffCases({ cases, notes }: { cases: Case[]; notes: Note[] }) {
  const [selected, setSelected] = useState<Case | null>(cases[0] ?? null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !selected) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.rpc("staff_update_case", {
      p_case_id: selected.id,
      p_status: String(form.get("status")),
      p_resolution: String(form.get("resolution") || ""),
      p_assign_to_self: true,
    });
    if (error) setError(error.message);
    else location.reload();
    setBusy(false);
  }
  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !selected) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.rpc("staff_add_case_note", {
      p_case_id: selected.id,
      p_body: String(form.get("note")),
      p_internal: form.get("visible_to_customer") !== "on",
    });
    if (error) setError(error.message);
    else {
      event.currentTarget.reset();
      setBusy(false);
    }
  }
  return (
    <div className="workspace">
      <div className="page-title">
        <div>
          <p className="eyebrow">HUMAN SUPPORT</p>
          <h1>Case operations</h1>
          <p>
            Review evidence and resolve problems escalated by the banking agent.
          </p>
        </div>
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="staff-grid">
        <section className="data-card staff-queue">
          <div className="card-heading">
            <div>
              <h2>Case queue</h2>
              <p>
                {cases.length} visible case{cases.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          {cases.length ? (
            cases.map((item) => (
              <button
                className={selected?.id === item.id ? "selected" : ""}
                key={item.id}
                onClick={() => setSelected(item)}
              >
                <span className={`priority ${item.priority}`} />
                <div>
                  <strong>{item.subject}</strong>
                  <small>
                    {item.category} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </small>
                </div>
                <em>{item.status.replaceAll("_", " ")}</em>
              </button>
            ))
          ) : (
            <Empty
              title="The queue is clear"
              text="Escalated customer cases will appear here."
            />
          )}
        </section>
        <section className="data-card case-detail">
          {selected ? (
            <>
              <div className="card-heading">
                <div>
                  <h2>{selected.subject}</h2>
                  <p>{selected.id}</p>
                </div>
                <span className="case-badge">{selected.priority}</span>
              </div>
              <div className="case-content">
                <label>
                  Customer report<p>{selected.description}</p>
                </label>
                <label>
                  Agent investigation
                  <p>
                    {selected.agent_summary ||
                      "No agent summary was stored for this case."}
                  </p>
                </label>
                <label>
                  Customer identity<code>{selected.user_id}</code>
                </label>
                <label>
                  Case notes
                  <div className="saved-notes">
                    {notes.filter((note) => note.case_id === selected.id).length ? (
                      notes
                        .filter((note) => note.case_id === selected.id)
                        .map((note) => (
                          <p key={note.id}>
                            {note.body}
                            <small>
                              {note.internal ? "Internal" : "Visible to customer"} ·{" "}
                              {new Date(note.created_at).toLocaleString()}
                            </small>
                          </p>
                        ))
                    ) : (
                      <p>No staff notes yet.</p>
                    )}
                  </div>
                </label>
              </div>
              <form className="bank-form staff-action" onSubmit={update}>
                <label>
                  Status
                  <select name="status" defaultValue={selected.status}>
                    <option value="open">Open</option>
                    <option value="under_review">Under review</option>
                    <option value="waiting_customer">
                      Waiting for customer
                    </option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label>
                  Resolution
                  <textarea
                    name="resolution"
                    defaultValue={selected.resolution ?? ""}
                    placeholder="Required when resolving or rejecting"
                  />
                </label>
                <button className="primary-button" disabled={busy}>
                  Save case decision
                </button>
              </form>
              <form className="staff-note" onSubmit={addNote}>
                <input
                  name="note"
                  required
                  minLength={2}
                  placeholder="Add a staff note or customer response"
                />
                <label className="customer-visible-note">
                  <input name="visible_to_customer" type="checkbox" />
                  Visible to customer
                </label>
                <button disabled={busy}>Add note</button>
              </form>
            </>
          ) : (
            <Empty
              title="Select a case"
              text="Choose a case from the queue to review it."
            />
          )}
        </section>
      </div>
    </div>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="bank-empty">
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
