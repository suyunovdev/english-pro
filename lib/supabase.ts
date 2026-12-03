import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** .env to‘ldirilmagan bo‘lsa, ilova sozlash ko‘rsatmasini chiqaradi. */
export const configured = Boolean(url && key);

export const supabase: SupabaseClient = configured
  ? createClient(url as string, key as string)
  : (null as unknown as SupabaseClient);
