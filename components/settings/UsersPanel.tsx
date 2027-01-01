"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type UserRole = "viewer" | "editor";

type PublicUser = {
  id: number;
  username: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

type UsersResponse = {
  ok?: boolean;
  users?: PublicUser[];
  error?: string;
};

function roleLabel(role: UserRole): string {
  return role === "editor" ? "Editor" : "Viewer";
}

export default function UsersPanel({
  initialUsers,
  adminUsername,
}: {
  initialUsers: PublicUser[];
  adminUsername: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("viewer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function resetForm() {
    setEditingId(null);
    setUsername("");
    setPassword("");
    setRole("viewer");
  }

  function startEdit(user: PublicUser) {
    setEditingId(user.id);
    setUsername(user.username);
    setPassword("");
    setRole(user.role);
    setError("");
    setNotice("");
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const isEdit = editingId !== null;
    const payload = isEdit
      ? { id: editingId, username, role, ...(password ? { password } : {}) }
      : { username, password, role };
    try {
      const res = await fetch("/api/users", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as UsersResponse;
      if (!res.ok) {
        setError(data.error || (isEdit ? "Could not update the user." : "Could not create the user."));
        return;
      }
      if (data.users) setUsers(data.users);
      setNotice(
        isEdit
          ? `User "${username.trim().toLowerCase()}" updated.`
          : `User "${username.trim().toLowerCase()}" created.`
      );
      resetForm();
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(user: PublicUser) {
    if (
      !window.confirm(
        `Delete user "${user.username}"? They will no longer be able to sign in.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/users?id=${user.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as UsersResponse;
      if (!res.ok) {
        setError(data.error || "Could not delete the user.");
        return;
      }
      if (data.users) setUsers(data.users);
      if (editingId === user.id) resetForm();
      setNotice(`User "${user.username}" deleted.`);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="users" className="settings-section">
      <div className="settings-section-head">
        <div>
          <h2>Users</h2>
          <p className="muted">
            Create viewer and editor accounts. The administrator account has full access and is
            configured in the container settings.
          </p>
        </div>
      </div>

      <p className="muted users-admin-note">
        Administrator account: <code>{adminUsername}</code> (configured with{" "}
        <code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code>).
      </p>

      <form className="settings-group" onSubmit={submit}>
        <h3>{editingId !== null ? "Edit user" : "Add user"}</h3>
        <div className="users-form-grid">
          <label className="settings-field">
            <span>Username</span>
            <input
              type="text"
              className="settings-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e.g. jsmith"
              disabled={busy}
              required
            />
          </label>
          <label className="settings-field">
            <span>{editingId !== null ? "New password (optional)" : "Password"}</span>
            <input
              type="password"
              className="settings-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              placeholder={
                editingId !== null ? "Leave blank to keep the current password" : "At least 6 characters"
              }
              disabled={busy}
              required={editingId === null}
            />
          </label>
          <label className="settings-field">
            <span>Role</span>
            <select
              className="settings-input"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              disabled={busy}
            >
              <option value="viewer">Viewer — can read pages</option>
              <option value="editor">Editor — can create and edit pages</option>
            </select>
          </label>
        </div>
        <div className="settings-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "Saving…" : editingId !== null ? "Save changes" : "Create user"}
          </button>
          {editingId !== null ? (
            <button type="button" className="btn" onClick={resetForm} disabled={busy}>
              Cancel
            </button>
          ) : null}
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="notice" role="status">
            {notice}
          </p>
        ) : null}
      </form>

      <div className="settings-divider" />

      <div className="settings-group">
        <h3>User accounts</h3>
        {users.length === 0 ? (
          <div className="settings-empty">
            <p>
              <strong>No user accounts yet.</strong>
            </p>
            <p className="muted">Create a viewer or editor account above.</p>
          </div>
        ) : (
          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Role</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.username}</td>
                    <td>
                      <span className={`user-role ${user.role}`}>{roleLabel(user.role)}</span>
                    </td>
                    <td>
                      <div className="users-actions">
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => startEdit(user)}
                          disabled={busy}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn small danger"
                          onClick={() => remove(user)}
                          disabled={busy}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
