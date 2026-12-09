/**
 * Stage 3 frontend views: First-run Owner Setup, Login, Invite Acceptance,
 * Password Reset, Users & Security (RBAC, Invites, Audit Log, Retention),
 * and Checksum-Verified Backup/Restore + Per-Client Export/Delete.
 */

export function renderAuthGate(main, { authStatus, hash, esc, api, onAuthenticated, showLanding }) {
  const inviteMatch = hash.match(/^invite=([a-f0-9]+)$/i);
  const resetMatch = hash.match(/^reset=([a-f0-9]+)$/i);

  if (inviteMatch) {
    const token = inviteMatch[1];
    main.innerHTML = `
      <div class="container narrow" style="margin-top:40px;">
        <section class="card">
          <h1>Accept Workspace Invitation</h1>
          <p class="section-lead">Create your account to join ContentKiln Studio.</p>
          <form id="accept-invite-form" class="form-grid">
            <label class="full-span">Your Name * <input type="text" name="name" required placeholder="Alex Rivera" /></label>
            <label class="full-span">Email * <input type="email" name="email" required placeholder="alex@company.com" /></label>
            <label class="full-span">Password (min 10 chars, letter + number) * <input type="password" name="password" required minlength="10" /></label>
            <div class="full-span row-between">
              <button type="submit" class="btn btn-primary">Create Account &amp; Sign In</button>
              <span id="auth-err" class="status-msg" style="color:#b91c1c;"></span>
            </div>
          </form>
        </section>
      </div>
    `;
    document.getElementById('accept-invite-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('auth-err');
      try {
        await api('/api/auth/accept-invite', {
          method: 'POST',
          body: JSON.stringify({ token, name: fd.get('name'), email: fd.get('email'), password: fd.get('password') })
        });
        await onAuthenticated();
      } catch (err) { errEl.textContent = err.message; }
    });
    return;
  }

  if (resetMatch) {
    const token = resetMatch[1];
    main.innerHTML = `
      <div class="container narrow" style="margin-top:40px;">
        <section class="card">
          <h1>Set New Password</h1>
          <p class="section-lead">Enter a new password for your ContentKiln Studio account.</p>
          <form id="reset-pw-form" class="form-grid">
            <label class="full-span">New Password (min 10 chars, letter + number) * <input type="password" name="newPassword" required minlength="10" /></label>
            <div class="full-span row-between">
              <button type="submit" class="btn btn-primary">Reset Password</button>
              <span id="auth-err" class="status-msg" style="color:#b91c1c;"></span>
            </div>
          </form>
        </section>
      </div>
    `;
    document.getElementById('reset-pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('auth-err');
      try {
        await api('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, newPassword: fd.get('newPassword') })
        });
        window.location.hash = '#dashboard';
        await onAuthenticated();
      } catch (err) { errEl.textContent = err.message; }
    });
    return;
  }

  if (authStatus.needsSetup) {
    main.innerHTML = `
      <div class="container narrow" style="margin-top:40px;">
        <section class="card">
          <h1>First-Run Owner Setup</h1>
          <p class="section-lead">No owner account exists yet. Create the initial Owner account to secure ContentKiln Studio.</p>
          <form id="owner-setup-form" class="form-grid">
            <label class="full-span">Owner Name * <input type="text" name="name" required placeholder="Azim" /></label>
            <label class="full-span">Owner Email * <input type="email" name="email" required placeholder="owner@agency.local" /></label>
            <label class="full-span">Strong Password (min 10 chars, letter + number) * <input type="password" name="password" required minlength="10" /></label>
            <div class="full-span row-between">
              <button type="submit" class="btn btn-primary">Create Owner Account</button>
              <button type="button" class="btn btn-outline" id="auth-back-landing">Back to Public Page</button>
            </div>
            <div class="full-span"><span id="auth-err" class="status-msg" style="color:#b91c1c;"></span></div>
          </form>
        </section>
      </div>
    `;
    document.getElementById('auth-back-landing').addEventListener('click', showLanding);
    document.getElementById('owner-setup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('auth-err');
      try {
        await api('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify(Object.fromEntries(fd.entries()))
        });
        await onAuthenticated();
      } catch (err) { errEl.textContent = err.message; }
    });
    return;
  }

  main.innerHTML = `
    <div class="container narrow" style="margin-top:40px;">
      <section class="card">
        <h1>Sign In to ContentKiln Studio</h1>
        <p class="section-lead">Operator and client workspaces require authentication.</p>
        <form id="login-form" class="form-grid">
          <label class="full-span">Email * <input type="email" name="email" required /></label>
          <label class="full-span">Password * <input type="password" name="password" required /></label>
          <div class="full-span row-between">
            <button type="submit" class="btn btn-primary">Sign In</button>
            <button type="button" class="btn btn-outline" id="auth-back-landing">Back to Public Page</button>
          </div>
          <div class="full-span"><span id="auth-err" class="status-msg" style="color:#b91c1c;"></span></div>
        </form>
      </section>
    </div>
  `;
  document.getElementById('auth-back-landing').addEventListener('click', showLanding);
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = document.getElementById('auth-err');
    try {
      await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      await onAuthenticated();
    } catch (err) { errEl.textContent = err.message; }
  });
}

export async function renderUsersSecurity(main, ctx) {
  const { appState, authStatus, esc, api, loadState, toast, renderView } = ctx;
  const data = await api('/api/users');
  const users = data.users || [];
  const invites = data.invites || [];
  const clients = appState.clients || [];
  const audit = appState.auditLog || [];
  const retention = appState.retention || { auditLogDays: 90, leadsDays: 180 };

  main.innerHTML = `
    <h1>Users, Invites &amp; Security</h1>

    <div class="grid-2">
      <section class="card">
        <h2>Create Single-Use Invite Link</h2>
        <p class="stage-note">Links expire in 72 hours and are shown once for manual delivery (no email sent).</p>
        <form id="create-invite-form" class="form-grid">
          <label>Role
            <select name="role" id="invite-role-select">
              <option value="Editor">Editor</option>
              <option value="Admin">Admin</option>
              <option value="Client Approver">Client Approver</option>
              <option value="Client Viewer">Client Viewer</option>
            </select>
          </label>
          <label>Client Assignment (required for Client roles)
            <select name="clientId">
              <option value="">All Agency (None)</option>
              ${clients.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
            </select>
          </label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Generate Invite Link</button></div>
        </form>
        <div id="once-invite-box" class="card hidden" style="margin-top:10px;background:#fef3c7;"></div>
      </section>

      <section class="card">
        <h2>My Account Security (${esc(authStatus.user.email)})</h2>
        <form id="change-pw-form" class="form-grid">
          <label>Current Password <input type="password" name="currentPassword" required /></label>
          <label>New Password (10+ chars) <input type="password" name="newPassword" required minlength="10" /></label>
          <div class="full-span row-gap">
            <button type="submit" class="btn btn-primary">Change Password</button>
            <button type="button" class="btn btn-danger" id="logout-all-btn">Logout All Sessions</button>
          </div>
        </form>
      </section>
    </div>

    <section class="card">
      <h2>Users (${users.length})</h2>
      <div id="once-reset-box" class="card hidden" style="margin-bottom:10px;background:#fef3c7;"></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>User</th><th>Role</th><th>Client</th><th>Status / Last Login</th><th>Actions</th></tr></thead>
          <tbody>
            ${users.map((u) => `
              <tr>
                <td><strong>${esc(u.name)}</strong><br><small>${esc(u.email)}</small></td>
                <td>${esc(u.role)}</td>
                <td>${esc(clients.find((c) => c.id === u.clientId)?.name || 'Agency-wide')}</td>
                <td>${u.disabled ? '<span class="pill pill-demo">Disabled</span>' : '<span class="pill pill-ok">Active</span>'}<br><small>${esc(u.lastLoginAt || 'Never')}</small></td>
                <td class="row-gap">
                  <button type="button" class="btn btn-sm btn-outline" data-toggle-user="${esc(u.id)}" data-disabled="${u.disabled}">${u.disabled ? 'Enable' : 'Disable'}</button>
                  <button type="button" class="btn btn-sm btn-outline" data-revoke-ses="${esc(u.id)}">Revoke Sessions</button>
                  <button type="button" class="btn btn-sm btn-outline" data-reset-link="${esc(u.id)}">Reset Link</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>Invites (${invites.length})</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Role</th><th>Client</th><th>Expires</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${invites.map((i) => `
              <tr>
                <td>${esc(i.role)}</td>
                <td>${esc(clients.find((c) => c.id === i.clientId)?.name || 'Agency-wide')}</td>
                <td>${esc(i.expiresAt.slice(0, 16))}</td>
                <td>${i.usedAt ? 'Used' : (i.revoked ? 'Revoked' : 'Active')}</td>
                <td>${!i.usedAt && !i.revoked ? `<button type="button" class="btn btn-sm btn-danger" data-revoke-inv="${esc(i.id)}">Revoke</button>` : ''}</td>
              </tr>
            `).join('') || '<tr><td colspan="5">No invites yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="row-between">
        <h2>Audit Log (Recent ${audit.length})</h2>
        <form id="retention-form" class="row-gap">
          <label style="flex-direction:row;align-items:center;">Audit Days: <input type="number" name="auditLogDays" value="${retention.auditLogDays}" min="0" style="width:70px;" /></label>
          <label style="flex-direction:row;align-items:center;">Lead Days: <input type="number" name="leadsDays" value="${retention.leadsDays}" min="0" style="width:70px;" /></label>
          <button type="submit" class="btn btn-sm btn-outline">Save &amp; Purge Old</button>
        </form>
      </div>
      <div class="table-wrap" style="margin-top:10px;">
        <table>
          <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            ${audit.slice(0, 30).map((a) => `
              <tr>
                <td><small>${esc(a.ts)}</small></td>
                <td>${esc(a.actor)}</td>
                <td><code>${esc(a.action)}</code></td>
                <td>${esc(a.entity)} ${esc(a.entityId)}</td>
                <td><small>${esc(a.details)}</small></td>
              </tr>
            `).join('') || '<tr><td colspan="5">No audit entries.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('create-invite-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/invites', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      const box = document.getElementById('once-invite-box');
      box.classList.remove('hidden');
      box.innerHTML = `<strong>Single-Use Invite URL (shown once):</strong><br><input type="text" readonly value="${esc(res.inviteUrl)}" id="generated-invite-url" />`;
      toast('Invite created.');
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('change-pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/auth/change-password', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      ctx.setCsrfToken(res.csrfToken);
      e.target.reset();
      toast('Password changed and session rotated.');
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('logout-all-btn').addEventListener('click', async () => {
    await api('/api/auth/logout-all', { method: 'POST' });
    await ctx.refreshAuth();
  });

  main.querySelectorAll('[data-toggle-user]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/users/${encodeURIComponent(btn.dataset.toggleUser)}`, {
          method: 'PATCH',
          body: JSON.stringify({ disabled: btn.dataset.disabled !== 'true' })
        });
        toast('Updated user status.');
        renderView();
      } catch (err) { toast(err.message, true); }
    });
  });

  main.querySelectorAll('[data-revoke-ses]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/users/${encodeURIComponent(btn.dataset.revokeSes)}/revoke-sessions`, { method: 'POST' });
      toast('Revoked user sessions.');
    });
  });

  main.querySelectorAll('[data-reset-link]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await api(`/api/users/${encodeURIComponent(btn.dataset.resetLink)}/reset-link`, { method: 'POST' });
      const box = document.getElementById('once-reset-box');
      box.classList.remove('hidden');
      box.innerHTML = `<strong>One-Time Password Reset URL (expires in 60m, shown once):</strong><br><input type="text" readonly value="${esc(res.resetUrl)}" />`;
      toast('Generated one-time reset link.');
    });
  });

  main.querySelectorAll('[data-revoke-inv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/invites/${encodeURIComponent(btn.dataset.revokeInv)}/revoke`, { method: 'POST' });
      toast('Invite revoked.');
      renderView();
    });
  });

  document.getElementById('retention-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await api('/api/retention/purge', {
      method: 'POST',
      body: JSON.stringify({ auditLogDays: Number(fd.get('auditLogDays')), leadsDays: Number(fd.get('leadsDays')) })
    });
    await loadState();
    toast(`Purged ${res.purgedAudit} audit & ${res.purgedLeads} lead record(s).`);
    renderView();
  });
}

export function renderSettingsStage3(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView } = ctx;
  let pendingBackup = null;

  main.innerHTML = `
    <h1>Settings, Backups &amp; Data Governance</h1>
    <div class="grid-2">
      <section class="card">
        <h2>Full Backup &amp; Checksum-Verified Restore</h2>
        <p>Exports include a manifest, schema version, and SHA-256 checksum (active sessions excluded).</p>
        <div class="row-gap" style="margin-bottom:14px;">
          <a class="btn btn-primary" href="/api/export/state.json">Export Backup Bundle (JSON)</a>
          <button type="button" class="btn btn-danger" id="reset-demo-btn">Reset Business Data to Demo</button>
        </div>
        <form id="preview-json-form" class="form-grid">
          <label class="full-span">Select Backup JSON File <input type="file" id="import-json-file" accept=".json,application/json" required /></label>
          <div class="full-span"><button type="submit" class="btn btn-outline">Preview &amp; Verify Checksum</button></div>
        </form>
        <div id="backup-preview-box" class="card hidden" style="margin-top:12px;background:#f1f5f9;"></div>
      </section>

      <section class="card">
        <h2>Per-Client Data Export &amp; Deletion</h2>
        <p>Active Client: <strong>${esc(client?.name || 'None')}</strong></p>
        ${client ? `
          <div class="row-gap" style="margin-bottom:12px;">
            <a class="btn btn-outline" href="/api/clients/${encodeURIComponent(client.id)}/export.json">Export Client JSON</a>
          </div>
          <label>Type client name to confirm permanent deletion:
            <input type="text" id="confirm-del-client-input" placeholder="${esc(client.name)}" />
          </label>
          <button type="button" class="btn btn-danger" id="delete-client-btn" style="margin-top:8px;">Delete Client &amp; All Related Data</button>
        ` : '<p>No client selected.</p>'}
      </section>
    </div>
  `;

  document.getElementById('reset-demo-btn').addEventListener('click', async () => {
    await api('/api/reset-demo', { method: 'POST', body: JSON.stringify({ preserveAuth: true }) });
    await loadState();
    toast('Reset business data to labeled demo data (accounts preserved).');
    renderView();
  });

  document.getElementById('preview-json-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = document.getElementById('import-json-file').files?.[0];
    if (!f) return;
    try {
      pendingBackup = JSON.parse(await f.text());
      const res = await api('/api/import/preview', { method: 'POST', body: JSON.stringify(pendingBackup) });
      const box = document.getElementById('backup-preview-box');
      box.classList.remove('hidden');
      box.innerHTML = `
        <strong>Backup Verified</strong><br>
        Schema v${res.summary.schemaVersion} &middot; Clients: ${res.summary.clients} &middot; Content: ${res.summary.contentItems} &middot; Checksum: ${res.summary.checksumVerified ? 'SHA-256 OK' : 'Legacy'}
        <div style="margin-top:8px;"><button type="button" class="btn btn-sm btn-primary" id="confirm-restore-btn">Confirm Restore</button></div>
      `;
      document.getElementById('confirm-restore-btn').addEventListener('click', async () => {
        await api('/api/import/state.json', { method: 'POST', body: JSON.stringify(pendingBackup) });
        await loadState();
        toast('Restored workspace from verified backup.');
        renderView();
      });
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('delete-client-btn')?.addEventListener('click', async () => {
    const typed = document.getElementById('confirm-del-client-input').value.trim();
    if (typed !== client.name) {
      return toast('Client name confirmation does not match.', true);
    }
    await api(`/api/clients/${encodeURIComponent(client.id)}`, { method: 'DELETE' });
    await loadState();
    toast('Deleted client and all related records.');
    renderView();
  });
}

const INTEGRATION_STATUSES = [
  'Not started',
  'Researching',
  'Account created',
  'App created',
  'Waiting review',
  'Ready to implement',
  'Connected later',
  'Blocked'
];
const CLIENT_CONN_STATUSES = ['not connected', 'access requested', 'client approved', 'ready', 'blocked'];
const CLIENT_PLATFORMS = ['Instagram', 'Facebook', 'YouTube', 'TikTok', 'LinkedIn', 'X'];

export async function renderIntegrationCenter(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView } = ctx;
  const res = await api('/api/integrations');
  const integrations = res.integrations || [];
  const envPresence = res.envPresence || {};
  const conns = (appState.clientConnections || []).filter((c) => c.clientId === client?.id);

  main.innerHTML = `
    <div class="row-between">
      <div>
        <h1>Integration Center (Owner / Admin)</h1>
        <p class="stage-note">Track provider readiness, required environment variable names (no secret values stored), and per-client connection status.</p>
      </div>
      <a class="btn btn-outline" href="/docs/integrations/README.md" target="_blank">Master Integration Index</a>
    </div>

    <section class="card">
      <h2>Per-Client Platform Connection Tracker: ${esc(client?.name || 'None')}</h2>
      <p class="stage-note">Never collect or store client social passwords. Use official OAuth / partner invite workflows only.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Platform</th><th>Status</th><th>Handle / Label</th><th>Last Checked</th><th>Notes</th><th>Save</th></tr></thead>
          <tbody>
            ${CLIENT_PLATFORMS.map((plat) => {
              const cur = conns.find((c) => c.platform === plat) || { status: 'not connected', handleLabel: '', lastChecked: '', notes: '' };
              return `
                <tr data-conn-row="${esc(plat)}">
                  <td><strong>${esc(plat)}</strong></td>
                  <td>
                    <select class="conn-status">
                      ${CLIENT_CONN_STATUSES.map((s) => `<option value="${esc(s)}" ${cur.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                    </select>
                  </td>
                  <td><input type="text" class="conn-handle" value="${esc(cur.handleLabel)}" placeholder="@handle" /></td>
                  <td><input type="date" class="conn-date" value="${esc(cur.lastChecked)}" /></td>
                  <td><input type="text" class="conn-notes" value="${esc(cur.notes)}" placeholder="Access notes" /></td>
                  <td><button type="button" class="btn btn-sm btn-primary" data-save-conn="${esc(plat)}">Save</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <div class="grid-2">
      ${integrations.map((item) => `
        <article class="card" data-int-card="${esc(item.id)}">
          <div class="row-between">
            <div>
              <span class="pill">Priority #${item.priority}</span>
              <h2 style="margin-top:6px;">${esc(item.name)}</h2>
            </div>
            <select class="int-status" style="width:auto;">
              ${INTEGRATION_STATUSES.map((s) => `<option value="${esc(s)}" ${item.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </div>
          <p>${esc(item.purpose)}</p>
          <p class="stage-note"><strong>Manual Fallback:</strong> ${esc(item.manualFallback)}</p>
          <div style="margin:8px 0;">
            <strong>Required Env Vars (presence only):</strong>
            ${(item.requiredEnvVars || []).length
              ? item.requiredEnvVars.map((v) => `<span class="pill ${envPresence[v] ? 'pill-ok' : ''}">${esc(v)}: ${envPresence[v] ? 'Set' : 'Not set'}</span>`).join(' ')
              : '<span class="pill">None</span>'}
          </div>
          <div style="display:grid;gap:6px;margin:10px 0;">
            ${(item.readinessChecklist || []).map((step) => `
              <label class="checklist-item">
                <input type="checkbox" class="int-chk" data-key="${esc(step.key)}" ${step.done ? 'checked' : ''} />
                <span>${esc(step.label)}</span>
              </label>
            `).join('')}
          </div>
          <div class="form-grid">
            <label>Last Checked <input type="date" class="int-date" value="${esc(item.lastChecked || '')}" /></label>
            <label>Blockers / Notes <input type="text" class="int-notes" value="${esc(item.blockersNotes || '')}" placeholder="Notes..." /></label>
          </div>
          <div class="row-between" style="margin-top:10px;">
            <div class="row-gap">
              <a class="btn btn-sm btn-outline" href="${esc(item.guidePath)}" target="_blank">Setup Guide</a>
              ${item.officialUrl ? `<a class="btn btn-sm btn-outline" href="${esc(item.officialUrl)}" target="_blank" rel="noopener noreferrer">Official Docs</a>` : ''}
            </div>
            <button type="button" class="btn btn-sm btn-primary" data-save-int="${esc(item.id)}">Save Provider</button>
          </div>
        </article>
      `).join('')}
    </div>
  `;

  main.querySelectorAll('[data-save-int]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveInt;
      const card = main.querySelector(`[data-int-card="${CSS.escape(id)}"]`);
      const status = card.querySelector('.int-status').value;
      const lastChecked = card.querySelector('.int-date').value;
      const blockersNotes = card.querySelector('.int-notes').value;
      const readinessChecklist = [...card.querySelectorAll('.int-chk')].map((cb) => ({
        key: cb.dataset.key,
        done: cb.checked
      }));
      await api(`/api/integrations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, lastChecked, blockersNotes, readinessChecklist })
      });
      await loadState();
      toast(`Saved ${id} readiness.`);
      renderView();
    });
  });

  main.querySelectorAll('[data-save-conn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!client) return;
      const plat = btn.dataset.saveConn;
      const row = main.querySelector(`[data-conn-row="${CSS.escape(plat)}"]`);
      await api('/api/client-connections', {
        method: 'PUT',
        body: JSON.stringify({
          clientId: client.id,
          platform: plat,
          status: row.querySelector('.conn-status').value,
          handleLabel: row.querySelector('.conn-handle').value,
          lastChecked: row.querySelector('.conn-date').value,
          notes: row.querySelector('.conn-notes').value
        })
      });
      await loadState();
      toast(`Saved ${plat} connection status.`);
    });
  });
}
