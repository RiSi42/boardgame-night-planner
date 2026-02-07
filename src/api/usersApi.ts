import { supabase } from "./supabaseClient";
import { getNormalizedUsername, hashPassword } from "./authApi";

type UserRow = {
  id: string;
  username: string;
  is_admin: boolean;
  is_active: boolean;
  created_at: string;
};

export async function listUsers() {
  const { data, error } = await supabase
    .from("app_users")
    .select("id, username, is_admin, is_active, created_at")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as UserRow[];
}

export async function createUser(
  username: string,
  password: string,
  is_admin = false
) {
  const normalized = getNormalizedUsername(username);
  const password_hash = await hashPassword(password);

  const { data, error } = await supabase
    .from("app_users")
    .insert({ username: normalized, password_hash, is_admin })
    .select("id, username, is_admin, is_active, created_at")
    .single();

  if (error) throw error;
  return data as UserRow;
}

export async function setUserActive(userId: string, is_active: boolean) {
  const { data, error } = await supabase
    .from("app_users")
    .update({ is_active })
    .eq("id", userId)
    .select("id, username, is_admin, is_active, created_at")
    .single();

  if (error) throw error;
  return data as UserRow;
}
