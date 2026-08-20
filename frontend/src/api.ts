export const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8010";
export type User = { id:string; name:string; email:string; account_status:string };
export type Transaction = { id:string; user_id:string; recipient_name:string; amount_minor:number; currency:string; status:string; reference:string|null; created_at:string };
export type SupportCase = { id:string; transaction_id:string; case_type:string; status:string; created_at:string };
export type ChatResponse = { thread_id:string; intent:string; reply:string; proposed_action:{type:string;transaction_id:string}|null };

async function request<T>(path:string, init?:RequestInit):Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {...init, headers:{"Content-Type":"application/json",...init?.headers}});
  if (!response.ok) { const problem = await response.json().catch(()=>null); throw new Error(problem?.detail ?? `Request failed (${response.status})`); }
  return response.json() as Promise<T>;
}
export const api = {
  health:()=>request<{status:string}>("/health"), users:()=>request<User[]>("/users"),
  createUser:(name:string,email:string)=>request<User>("/users",{method:"POST",body:JSON.stringify({name,email})}),
  transactions:(id:string)=>request<Transaction[]>(`/users/${id}/transactions`),
  createTransaction:(id:string,input:{recipient_name:string;amount_minor:number;currency:string;status:string})=>request<Transaction>(`/users/${id}/transactions`,{method:"POST",body:JSON.stringify(input)}),
  cases:(id:string)=>request<SupportCase[]>(`/users/${id}/support-cases`),
  chat:(user_id:string,thread_id:string,message:string)=>request<ChatResponse>("/chat",{method:"POST",body:JSON.stringify({user_id,thread_id,message})}),
};
