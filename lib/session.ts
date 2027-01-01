import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, verifySessionToken, type Role, type Session } from "@/lib/auth";

export type { Role, Session };

export async function getSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getSession()) !== null;
}

/** Server-side guard for pages: sends visitors to the login screen first. */
export async function requireAuth(nextPath: string): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

/** Admins and editors can create, edit and delete pages and media. */
export function canEdit(role: Role): boolean {
  return role === "admin" || role === "editor";
}

export function isAdmin(role: Role): boolean {
  return role === "admin";
}
