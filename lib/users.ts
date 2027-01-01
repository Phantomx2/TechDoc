import crypto from "node:crypto";
import { getDb } from "@/lib/db";

export type UserRole = "viewer" | "editor";

export type UserRecord = {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

export type PublicUser = {
  id: number;
  username: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

export const MIN_PASSWORD_LENGTH = 6;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const PASSWORD_KEY_LENGTH = 64;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function normalizeRole(value: unknown): UserRole | null {
  return value === "viewer" || value === "editor" ? value : null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length || PASSWORD_KEY_LENGTH);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function toPublicUser(row: UserRecord): PublicUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listUsers(): PublicUser[] {
  const rows = getDb()
    .prepare(
      "SELECT id, username, role, created_at, updated_at FROM users ORDER BY username COLLATE NOCASE ASC"
    )
    .all() as PublicUser[];
  return rows;
}

export function getUserByUsername(username: string): UserRecord | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE")
    .get(username) as UserRecord | undefined;
}

export function getUserById(id: number): UserRecord | undefined {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRecord | undefined;
}

export function createUser(input: {
  username: string;
  password: string;
  role: UserRole;
}): PublicUser {
  const now = new Date().toISOString();
  const result = getDb()
    .prepare(
      "INSERT INTO users (username, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(input.username, hashPassword(input.password), input.role, now, now);
  const row = getUserById(Number(result.lastInsertRowid));
  if (!row) throw new Error("Could not load the created user.");
  return toPublicUser(row);
}

export function updateUser(
  id: number,
  input: { username: string; role: UserRole; password?: string }
): PublicUser | null {
  const existing = getUserById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  if (input.password) {
    getDb()
      .prepare(
        "UPDATE users SET username = ?, role = ?, password_hash = ?, updated_at = ? WHERE id = ?"
      )
      .run(input.username, input.role, hashPassword(input.password), now, id);
  } else {
    getDb()
      .prepare("UPDATE users SET username = ?, role = ?, updated_at = ? WHERE id = ?")
      .run(input.username, input.role, now, id);
  }
  const row = getUserById(id);
  return row ? toPublicUser(row) : null;
}

export function deleteUser(id: number): boolean {
  const result = getDb().prepare("DELETE FROM users WHERE id = ?").run(id);
  return result.changes > 0;
}
