import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let sharedClient: SupabaseClient | null = null
let sharedConfig = ''

export function getSupabaseClient(url: string, anonKey: string): SupabaseClient {
  const config = `${url}|${anonKey}`
  if (!sharedClient || sharedConfig !== config) {
    sharedClient = createClient(url, anonKey)
    sharedConfig = config
  }
  return sharedClient
}
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  throw new Error("Missing Supabase environment variables.");
}

export const supabaseClient = getSupabaseClient(url, anonKey);