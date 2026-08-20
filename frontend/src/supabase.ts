import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url=import.meta.env.VITE_SUPABASE_URL?.trim();
const key=import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const supabaseConfigured=Boolean(url&&key&&!url.includes("YOUR_PROJECT")&&!key.includes("YOUR_SUPABASE"));
export const supabase:SupabaseClient|null=supabaseConfigured?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
