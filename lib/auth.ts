import crypto from "node:crypto";
import {
  getUserByUsername,
  normalizeUsername,
  verifyPassword,
  type UserRole,
} from "@/lib/users";

export const COOKIE_NAME = "techdoc_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export type Role = "admin" | UserRole;

export type Session = {
  username: string;
  role: Role;
};

function secret(): string | null {
  const value = process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD;
  return value && value.length > 0 ? value : null;
}

function sign(payload: string, key: string): string {
  return crypto.createHmac("sha256", key).update(payload).digest("base64url");
}

function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/** Username of the built-in administrator configured through container env vars. */
export function adminUsername(): string {
  const value = normalizeUsername(process.env.ADMIN_USERNAME || "");
  return value || "admin";
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

/** Validates login credentials for either the container admin or a local user. */
export function authenticate(usernameInput: string, password: string): Session | null {
  if (!isAuthConfigured() || !password) return null;
  const username = normalizeUsername(usernameInput);
  if (!username) return null;

  if (username === adminUsername()) {
    const expected = process.env.ADMIN_PASSWORD || "";
    if (!timingSafeEqualString(password, expected)) return null;
    return { username, role: "admin" };
  }

  const user = getUserByUsername(username);
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  return { username: user.username, role: user.role };
}

export function createSessionToken(username: string, role: Role): string | null {
  const key = secret();
  if (!key) return null;
  const scope = role === "admin" ? "admin" : "user";
  const payload = `${normalizeUsername(username)}.${scope}.${Date.now() + SESSION_MAX_AGE * 1000}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifySessionToken(token: string | undefined): Session | null {
  const key = secret();
  if (!key || !token) return null;

  // Legacy tokens created before user accounts existed were always admin tokens.
  const legacy = /^(.+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(token);
  const current = /^(.+)\.(admin|user)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(token);

  let username: string;
  let scope: "admin" | "user";
  let expStr: string;
  let sig: string;
  if (current) {
    username = current[1];
    const rawScope = current[2];
    if (rawScope !== "admin" && rawScope !== "user") return null;
    scope = rawScope;
    expStr = current[3];
    sig = current[4];
  } else if (legacy) {
    username = legacy[1];
    expStr = legacy[2];
    sig = legacy[3];
    scope = "admin";
  } else {
    return null;
  }

  const payload = current ? `${username}.${scope}.${expStr}` : `${username}.${expStr}`;
  const expected = sign(payload, key);
  if (!timingSafeEqualString(sig, expected)) return null;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return null;

  const normalized = normalizeUsername(username);
  if (scope === "admin") {
    if (normalized !== adminUsername()) return null;
    return { username: normalized, role: "admin" };
  }

  // Look up local users on every request so edits, role changes and deletions
  // take effect immediately for existing sessions.
  const user = getUserByUsername(normalized);
  if (!user) return null;
  return { username: user.username, role: user.role };
}
