import { supabase } from "./supabaseClient";

export type AppUser = {
  id: string;
  username: string;
  is_admin: boolean;
  is_active: boolean;
};

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export async function hashPassword(password: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function login(username: string, password: string) {
  const normalized = normalizeUsername(username);
  const passwordHash = await hashPassword(password);

  const { data, error } = await supabase
    .from("app_users")
    .select("id, username, password_hash, is_admin, is_active")
    .eq("username", normalized)
    .limit(1)
    .single();

  if (error || !data) {
    throw new Error("Credenziali non valide.");
  }

  if (!data.is_active) {
    throw new Error("Utente disattivato. Contatta un amministratore.");
  }

  if (data.password_hash !== passwordHash) {
    throw new Error("Credenziali non valide.");
  }

  const user: AppUser = {
    id: String(data.id),
    username: data.username,
    is_admin: Boolean(data.is_admin),
    is_active: Boolean(data.is_active),
  };

  return user;
}

export function getNormalizedUsername(username: string) {
  return normalizeUsername(username);
}
