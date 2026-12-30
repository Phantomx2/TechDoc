import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

/** Server-side guard for pages: sends visitors to the login screen first. */
export async function requireAuth(nextPath: string): Promise<void> {
  if (!(await isAuthenticated())) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
}
