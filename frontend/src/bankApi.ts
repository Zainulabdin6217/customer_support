import { supabase } from "./supabase";

const API_URL=import.meta.env.VITE_API_URL??"http://127.0.0.1:8010";
export type AgentReply={thread_id:string;intent:string;reply:string;evidence:Array<{type:string;id:string}>;proposed_action:Record<string,unknown>|null;escalated:boolean};
export async function sendAgentMessage(threadId:string,message:string):Promise<AgentReply>{
  const {data}=await supabase!.auth.getSession();
  if(!data.session)throw new Error("Your session has expired. Please sign in again.");
  const response=await fetch(`${API_URL}/v1/agent/chat`,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${data.session.access_token}`},body:JSON.stringify({thread_id:threadId,message})});
  const body=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(body?.detail??`Support request failed (${response.status})`);
  return body;
}
