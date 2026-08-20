/* Legacy customer agent retained while the new banking application is built. */
import { ReactNode, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bot, Database, LoaderCircle, MessageSquare, RefreshCw, Send, Settings, UserRound, WalletCards } from "lucide-react";
import { api, API_URL, ChatResponse, SupportCase, Transaction, User } from "./api";

type Message = { role:"user"|"agent"; text:string };
const newThread = () => crypto.randomUUID();

export default function App() {
  const [online,setOnline]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState("");
  const [users,setUsers]=useState<User[]>([]), [userId,setUserId]=useState(localStorage.getItem("transaction-user")??"");
  const [transactions,setTransactions]=useState<Transaction[]>([]), [cases,setCases]=useState<SupportCase[]>([]);
  const [messages,setMessages]=useState<Message[]>([]), [message,setMessage]=useState("");
  const [threadId,setThreadId]=useState(localStorage.getItem("transaction-thread")??newThread());
  const [proposed,setProposed]=useState<ChatResponse["proposed_action"]>(null);
  const selectedUser=useMemo(()=>users.find(user=>user.id===userId)??null,[users,userId]);

  async function loadUsers(){ const data=await api.users(); setUsers(data); if(userId&&!data.some(u=>u.id===userId)) setUserId(""); }
  async function loadUserData(id:string){ const [tx,sc]=await Promise.all([api.transactions(id),api.cases(id)]); setTransactions(tx); setCases(sc); }
  useEffect(()=>{ api.health().then(()=>{setOnline(true);return loadUsers()}).catch(e=>setError(e.message)); },[]);
  useEffect(()=>{ if(!userId){setTransactions([]);setCases([]);return;} localStorage.setItem("transaction-user",userId); localStorage.setItem("transaction-thread",threadId); setMessages([]);setProposed(null);loadUserData(userId).catch(e=>setError(e.message)); },[userId]);

  async function send(text=message){ if(!userId||!text.trim()||busy)return;const clean=text.trim();setMessage("");setMessages(v=>[...v,{role:"user",text:clean}]);setBusy(true);setError("");try{const result=await api.chat(userId,threadId,clean);setMessages(v=>[...v,{role:"agent",text:result.reply}]);setProposed(result.proposed_action);await loadUserData(userId);}catch(e){setError((e as Error).message)}finally{setBusy(false)} }
  function changeUser(id:string){setUserId(id);const thread=newThread();setThreadId(thread);localStorage.setItem("transaction-thread",thread);}

  return <div className="app-shell">
    <header><div className="brand"><span className="brand-icon"><WalletCards/></span><div><strong>Transaction Assistant</strong><small>Database-grounded support</small></div></div><nav className="top-nav"><a className="active" href="/">Customer Agent</a><a href="/setup"><Settings size={15}/> Test Setup</a><span className={`connection ${online?"online":""}`}><i/> {online?"API connected":"API unavailable"}</span></nav></header>
    {error&&<div className="error"><AlertTriangle size={18}/><span>{error}</span><button onClick={()=>location.reload()}>Retry</button></div>}
    <main>
      <section className="chat panel">
        <div className="panel-head"><div><h1>Support conversation</h1><p>Answers use only stored transaction records.</p></div>{selectedUser&&<button className="ghost" onClick={()=>{setThreadId(newThread());setMessages([]);setProposed(null)}}>New conversation</button>}</div>
        {!selectedUser?<Empty icon={<UserRound/>} title="Choose a customer" text="Select an existing local user, or use Test Setup to create one."/>:<>
          <div className="messages">{messages.length===0?<Empty icon={<MessageSquare/>} title={`Hello, ${selectedUser.name}`} text="Ask for transaction history, duplicate-payment checks, or support-case status."/>:messages.map((item,i)=><div className={`message ${item.role}`} key={i}>{item.role==="agent"&&<Bot size={18}/>}<p>{item.text}</p></div>)}{busy&&<div className="thinking"><LoaderCircle className="spin" size={16}/> Agent is checking the database…</div>}</div>
          {proposed&&<div className="approval"><AlertTriangle/><div><strong>Confirmation required</strong><p>Open a duplicate-payment case for <code>{proposed.transaction_id}</code>. This creates a case under review; it does not issue a refund.</p><div className="actions"><button onClick={()=>send("confirm")}>Confirm case</button><button className="secondary" onClick={()=>send("cancel")}>Cancel</button></div></div></div>}
          <div className="suggestions"><button onClick={()=>send("Show my transaction history")}>Transaction history</button><button onClick={()=>send("Check whether I paid twice")}>Check duplicates</button><button onClick={()=>send("Show my support cases")}>Support cases</button></div>
          <form className="composer" onSubmit={e=>{e.preventDefault();send()}}><input aria-label="Message" value={message} onChange={e=>setMessage(e.target.value)} placeholder="Ask about your transactions…"/><button disabled={!message.trim()||busy} aria-label="Send"><Send size={18}/></button></form>
        </>}
      </section>
      <aside>
        <section className="panel compact"><div className="panel-head"><div><h2>Customer profile</h2><p>Choose an identity created in Test Setup</p></div><Database size={20}/></div><select value={userId} onChange={e=>changeUser(e.target.value)}><option value="">Select a user</option>{users.map(u=><option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}</select><a className="wide link-button secondary" href="/setup"><Settings size={17}/> Open Test Setup</a></section>
        <section className="panel"><div className="panel-head"><div><h2>Transactions</h2><p>{selectedUser?`${transactions.length} stored record${transactions.length===1?"":"s"}`:"Select a customer"}</p></div>{selectedUser&&<button className="icon-button" title="Refresh" onClick={()=>loadUserData(userId)}><RefreshCw size={17}/></button>}</div>{!selectedUser?<Empty icon={<Database/>} title="No customer selected" text="Choose a customer to load records."/>:transactions.length===0?<Empty icon={<Database/>} title="No transactions" text="Create transactions from Test Setup."/>:<div className="records">{transactions.map(tx=><article key={tx.id}><div><strong>{tx.recipient_name}</strong><small>{tx.id} · {new Date(tx.created_at).toLocaleString()}</small></div><div className="amount">{(tx.amount_minor/100).toLocaleString(undefined,{minimumFractionDigits:2})} {tx.currency}<span className={`status ${tx.status}`}>{tx.status}</span></div></article>)}</div>}</section>
        <section className="panel"><div className="panel-head"><div><h2>Support cases</h2><p>Created only after confirmation</p></div></div>{!selectedUser||cases.length===0?<Empty icon={<MessageSquare/>} title="No support cases" text="Confirmed duplicate-payment cases appear here."/>:<div className="records">{cases.map(item=><article key={item.id}><div><strong>{item.case_type.replaceAll("_"," ")}</strong><small>{item.id}<br/>Transaction {item.transaction_id}</small></div><span className="status under_review">{item.status.replaceAll("_"," ")}</span></article>)}</div>}</section>
      </aside>
    </main><footer>Backend: <a href={`${API_URL}/docs`} target="_blank">{API_URL}/docs</a></footer>
  </div>;
}

function Empty({icon,title,text}:{icon:ReactNode;title:string;text:string}){return <div className="empty"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>}
