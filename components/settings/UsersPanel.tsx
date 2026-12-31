export default function UsersPanel() {
  return (
    <section id="users" className="settings-section">
      <div className="settings-section-head">
        <div>
          <h2>Users</h2>
          <p className="muted">Manage who can sign in and edit documentation.</p>
        </div>
      </div>
      <div className="settings-empty">
        <p>
          <strong>No user accounts yet.</strong>
        </p>
        <p className="muted">
          Access is currently controlled by the <code>ADMIN_PASSWORD</code> environment variable
          on the container. User management will be available here in a future update.
        </p>
      </div>
    </section>
  );
}
