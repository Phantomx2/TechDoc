import { cookies } from "next/headers";
import { COOKIE_NAME, isAuthConfigured, verifySessionToken } from "@/lib/auth";
import { listAllPosts } from "@/lib/db";
import AdminLogin from "@/components/AdminLogin";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isAuthConfigured()) {
    return (
      <section className="panel narrow">
        <h1>Admin</h1>
        <p className="error">
          ADMIN_PASSWORD is not set on the server. Add it as an environment
          variable in the container settings and restart the container.
        </p>
      </section>
    );
  }

  const cookieStore = await cookies();
  const authed = verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);

  if (!authed) {
    return <AdminLogin />;
  }

  const posts = listAllPosts();
  return <AdminPanel initialPosts={posts} />;
}
