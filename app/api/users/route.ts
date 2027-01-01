import { NextResponse } from "next/server";
import { adminUsername } from "@/lib/auth";
import { getSession, isAdmin } from "@/lib/session";
import {
  MIN_PASSWORD_LENGTH,
  createUser,
  deleteUser,
  getUserById,
  getUserByUsername,
  isValidUsername,
  listUsers,
  normalizeRole,
  normalizeUsername,
  updateUser,
} from "@/lib/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const USERNAME_ERROR =
  "Username must be 2-40 characters using letters, numbers, underscores or hyphens, and start with a letter or number.";

async function authorizeAdmin(): Promise<NextResponse | null> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!isAdmin(session.role)) {
    return NextResponse.json(
      { error: "Administrator access is required to manage users." },
      { status: 403 }
    );
  }
  return null;
}

export async function GET() {
  const denied = await authorizeAdmin();
  if (denied) return denied;
  return NextResponse.json({ users: listUsers() });
}

export async function POST(req: Request) {
  const denied = await authorizeAdmin();
  if (denied) return denied;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const data = (raw ?? {}) as Record<string, unknown>;

  const username = normalizeUsername(String(data.username ?? ""));
  const password = typeof data.password === "string" ? data.password : "";
  const role = normalizeRole(data.role);

  if (!isValidUsername(username)) {
    return NextResponse.json({ error: USERNAME_ERROR }, { status: 400 });
  }
  if (username === adminUsername()) {
    return NextResponse.json(
      { error: "That username is reserved for the administrator." },
      { status: 409 }
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }
  if (!role) {
    return NextResponse.json({ error: "Role must be viewer or editor." }, { status: 400 });
  }
  if (getUserByUsername(username)) {
    return NextResponse.json(
      { error: "A user with that username already exists." },
      { status: 409 }
    );
  }

  try {
    const user = createUser({ username, password, role });
    return NextResponse.json({ ok: true, user, users: listUsers() });
  } catch (err) {
    console.error("Failed to create user:", err);
    return NextResponse.json({ error: "Could not create the user." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const denied = await authorizeAdmin();
  if (denied) return denied;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const data = (raw ?? {}) as Record<string, unknown>;

  const id = Number(data.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }
  const existing = getUserById(id);
  if (!existing) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const username = normalizeUsername(String(data.username ?? ""));
  const role = normalizeRole(data.role);
  const password = typeof data.password === "string" ? data.password : "";

  if (!isValidUsername(username)) {
    return NextResponse.json({ error: USERNAME_ERROR }, { status: 400 });
  }
  if (username === adminUsername()) {
    return NextResponse.json(
      { error: "That username is reserved for the administrator." },
      { status: 409 }
    );
  }
  if (!role) {
    return NextResponse.json({ error: "Role must be viewer or editor." }, { status: 400 });
  }
  if (password && password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }
  const clash = getUserByUsername(username);
  if (clash && clash.id !== id) {
    return NextResponse.json(
      { error: "A user with that username already exists." },
      { status: 409 }
    );
  }

  try {
    const user = updateUser(id, { username, role, password: password || undefined });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, user, users: listUsers() });
  } catch (err) {
    console.error("Failed to update user:", err);
    return NextResponse.json({ error: "Could not update the user." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const denied = await authorizeAdmin();
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }

  try {
    if (!deleteUser(id)) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, users: listUsers() });
  } catch (err) {
    console.error("Failed to delete user:", err);
    return NextResponse.json({ error: "Could not delete the user." }, { status: 500 });
  }
}
