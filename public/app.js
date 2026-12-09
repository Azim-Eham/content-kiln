import {
  renderAuthGate,
  renderIntegrationCenter,
  renderSettingsStage3,
  renderUsersSecurity
} from './stage3.js';
import { renderSalesDemoCenter } from './sales-demo.js';
import {
  computeAgencyKpisClient,
  computeQuotaClient,
  renderDeliveryOps,
  renderIntakeAndBriefs,
  renderPackages,
  renderProposals,
  renderProspects
} from './stage2.js';

const STAGES = ['Idea', 'Script', 'Design', 'Review', 'Approved', 'Scheduled', 'Published'];
const PLATFORMS = ['Instagram', 'LinkedIn', 'YouTube Shorts', 'TikTok', 'X / Twitter'];
const FORMATS = ['Short-Form Video', 'Carousel', 'Static Post', 'YouTube Thumbnail', 'Text Thread'];

let appState = null;
let authStatus = { needsSetup: true, authenticated: false, user: null, csrfToken: null };
let currentView = 'dashboard';
let lastGenerated = null;

// Carousel & Thumbnail Editor local state
let carouselSlides = [
  { heading: 'Stop Guessing Content', body: 'Use a repeatable 5-step agency pipeline.' },
  { heading: '1. Research Outliers', body: 'Score hooks by engagement and reach.' },
  { heading: '2. Ship Weekly', body: 'Batch scripts, designs, and client review.' }
];
let carouselUseBrandTheme = true;

let thumbState = {
  headline: '3-SECOND HOOK FIX',
  subtext: 'Agency Workflow Playbook',
  badge: 'NEW SYSTEM',
  layout: 'split',
  bgColor: '#18181b',
  accentColor: '#c2410c',
  textColor: '#ffffff'
};

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(msg, isError = false) {
  const el = document.getElementById('global-toast');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#b91c1c' : '#0f766e';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.textContent = ''; }, 3500);
}

async function api(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authStatus?.csrfToken && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    headers['X-CSRF-Token'] = authStatus.csrfToken;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function refreshAuthStatus() {
  authStatus = await api('/api/auth/status');
  const badge = document.getElementById('user-badge');
  const logoutBtn = document.getElementById('logout-btn');
  if (badge && logoutBtn) {
    if (authStatus.authenticated && authStatus.user) {
      badge.textContent = `${authStatus.user.name} (${authStatus.user.role})`;
      badge.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  }
  applyRoleNav();
}

function applyRoleNav() {
  const role = authStatus?.user?.role || '';
  const isClient = role === 'Client Approver' || role === 'Client Viewer';
  const isAdmin = role === 'Owner' || role === 'Admin';
  const clientAllowed = new Set(['review', 'schedule', 'media', 'analytics']);
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const v = btn.dataset.view;
    let visible = Boolean(authStatus?.authenticated);
    if (isClient) visible = clientAllowed.has(v);
    else if (!isAdmin && (v === 'users' || v === 'settings' || v === 'integrations' || v === 'sales-demo')) visible = false;
    btn.classList.toggle('hidden', !visible);
  });
}

async function loadState() {
  if (!authStatus?.authenticated) {
    appState = null;
    return;
  }
  appState = await api('/api/state');
  syncTopbar();
}

function getActiveClient() {
  if (!appState) return null;
  return appState.clients.find((c) => c.id === appState.activeClientId) || appState.clients.find((c) => !c.archived) || appState.clients[0];
}

function syncTopbar() {
  const select = document.getElementById('active-client-select');
  const demoBadge = document.getElementById('demo-badge');
  if (!select || !appState) return;
  const visibleClients = appState.clients.filter((c) => !c.archived);
  select.innerHTML = visibleClients
    .map((c) => `<option value="${esc(c.id)}" ${c.id === appState.activeClientId ? 'selected' : ''}>${esc(c.name)}</option>`)
    .join('');
  const active = getActiveClient();
  if (demoBadge) {
    demoBadge.classList.toggle('hidden', !(active && active.isDemo));
  }
}

function showLanding() {
  document.getElementById('landing-shell').classList.remove('hidden');
  document.getElementById('studio-shell').classList.add('hidden');
  window.location.hash = '#landing';
}

function showStudio(view = 'dashboard') {
  const role = authStatus?.user?.role || '';
  const isClient = role === 'Client Approver' || role === 'Client Viewer';
  if (isClient && !['review', 'schedule', 'media', 'analytics'].includes(view)) {
    view = 'review';
  }
  currentView = view;
  document.getElementById('landing-shell').classList.add('hidden');
  document.getElementById('studio-shell').classList.remove('hidden');
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  document.getElementById('sidebar').classList.remove('open');
  if (!window.location.hash.startsWith('#invite=') && !window.location.hash.startsWith('#reset=')) {
    window.location.hash = `#${view}`;
  }
  renderView();
}

function renderView() {
  const main = document.getElementById('main-content');
  if (!main) return;
  const hash = window.location.hash.replace('#', '');
  if (!authStatus?.authenticated || hash.startsWith('invite=') || hash.startsWith('reset=')) {
    renderAuthGate(main, {
      authStatus,
      hash,
      esc,
      api,
      showLanding,
      onAuthenticated: async () => {
        await refreshAuthStatus();
        await loadState();
        const role = authStatus?.user?.role || '';
        const defaultView = (role === 'Client Approver' || role === 'Client Viewer') ? 'review' : 'dashboard';
        window.location.hash = `#${defaultView}`;
        showStudio(defaultView);
      }
    });
    return;
  }
  if (!appState) return;
  const client = getActiveClient();
  if (!client && currentView !== 'users' && currentView !== 'settings') {
    main.innerHTML = '<div class="card"><h2>No active client</h2><p>Create a client in Clients &amp; Brand Kit.</p></div>';
    return;
  }

  switch (currentView) {
    case 'dashboard': renderDashboard(main, client); break;
    case 'delivery': renderDeliveryOps(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    case 'clients': renderClients(main, client); break;
    case 'packages': renderPackages(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    case 'intake': renderIntakeAndBriefs(main, { appState, client, esc, api, loadState, toast, renderView, PLATFORMS, FORMATS }); break;
    case 'prospects': renderProspects(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    case 'proposals': renderProposals(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    case 'research': renderResearch(main, client); break;
    case 'studio': renderCreateStudio(main, client); break;
    case 'pipeline': renderPipeline(main, client); break;
    case 'schedule': renderSchedule(main, client); break;
    case 'media': renderMedia(main, client); break;
    case 'analytics': renderAnalytics(main, client); break;
    case 'review': renderReview(main, client); break;
    case 'sales-demo': renderSalesDemoCenter(main, { appState, esc, api, loadState, toast, renderView, showStudio, showLanding }); break;
    case 'integrations': renderIntegrationCenter(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    case 'users': renderUsersSecurity(main, {
      appState, authStatus, esc, api, loadState, toast, renderView,
      setCsrfToken: (t) => { authStatus.csrfToken = t; },
      refreshAuth: async () => { await refreshAuthStatus(); await loadState(); renderView(); }
    }); break;
    case 'settings': renderSettingsStage3(main, { appState, client, esc, api, loadState, toast, renderView }); break;
    default: renderDashboard(main, client);
  }
}

// 1. DASHBOARD
function renderDashboard(main, client) {
  const items = appState.contentItems.filter((i) => i.clientId === client.id);
  const research = appState.research.filter((r) => r.clientId === client.id);
  const analytics = appState.analytics.filter((a) => a.clientId === client.id);
  const totalViews = analytics.reduce((s, a) => s + a.views, 0);
  const scheduledCount = items.filter((i) => i.stage === 'Scheduled').length;
  const reviewCount = items.filter((i) => i.stage === 'Review').length;
  const agency = computeAgencyKpisClient(appState);

  main.innerHTML = `
    <div class="row-between">
      <div>
        <h1>Operator Dashboard</h1>
        <p class="section-lead">Workspace: <strong>${esc(client.name)}</strong> (${esc(client.status || 'Active')}) &mdash; ${esc(client.brandKit.industry)}</p>
      </div>
      <div class="row-gap">
        <button type="button" class="btn btn-outline" data-goto="delivery">Delivery Ops</button>
        <button type="button" class="btn btn-outline" data-goto="research">+ Add Research</button>
        <button type="button" class="btn btn-primary" data-goto="studio">Open Create Studio</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Active / Onboarding</div><div class="kpi-val">${agency.activeCount} / ${agency.onboardingCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Prospects / Due Week</div><div class="kpi-val">${agency.prospectsCount} / ${agency.dueThisWeek}</div></div>
      <div class="kpi-card"><div class="kpi-label">Overdue / Revisions</div><div class="kpi-val">${agency.overdue} / ${agency.revisionRequests}</div></div>
      <div class="kpi-card"><div class="kpi-label">Package Utilization</div><div class="kpi-val">${agency.packageUtilizationPct}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Client Pipeline Items</div><div class="kpi-val">${items.length}</div></div>
      <div class="kpi-card"><div class="kpi-label">In Review</div><div class="kpi-val">${reviewCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Scheduled</div><div class="kpi-val">${scheduledCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Tracked Views</div><div class="kpi-val">${totalViews.toLocaleString()}</div></div>
    </div>

    <div class="grid-2">
      <section class="card">
        <h2>Pipeline Stage Breakdown</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Stage</th><th>Count</th></tr></thead>
            <tbody>
              ${STAGES.map((s) => `<tr><td>${esc(s)}</td><td>${items.filter((i) => i.stage === s).length}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>
      <section class="card">
        <h2>Recent Audit Leads (${appState.leads.length})</h2>
        ${appState.leads.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Company</th><th>Channels</th></tr></thead>
              <tbody>
                ${appState.leads.slice(0, 6).map((l) => `<tr><td>${esc(l.name)}<br><small>${esc(l.email)}</small></td><td>${esc(l.company)}</td><td>${esc(l.channels)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p>No leads submitted yet. Test the public landing page audit form to see entries here.</p>'}
      </section>
    </div>

    <section class="card">
      <h2>Top Research Outliers (${research.length})</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Platform</th><th>Views</th><th>Outlier Score</th></tr></thead>
          <tbody>
            ${research.slice(0, 5).map((r) => `<tr><td>${esc(r.title)}</td><td>${esc(r.platform)}</td><td>${r.views.toLocaleString()}</td><td><strong>${r.outlierScore}</strong></td></tr>`).join('') || '<tr><td colspan="4">No research records yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  main.querySelectorAll('[data-goto]').forEach((b) => {
    b.addEventListener('click', () => showStudio(b.dataset.goto));
  });
}

// 2. CLIENTS & BRAND KIT
function renderClients(main, client) {
  const bk = client.brandKit;
  main.innerHTML = `
    <h1>Clients &amp; Brand Kit</h1>
    <div class="grid-2">
      <section class="card">
        <h2>Add New Client</h2>
        <form id="new-client-form" class="form-grid">
          <label class="full-span">Client / Business Name * <input type="text" name="name" required placeholder="Beacon Dental Group" /></label>
          <label>Industry <input type="text" name="industry" placeholder="Healthcare / Dental" /></label>
          <label>Primary CTA <input type="text" name="cta" placeholder="Book a new-patient consult" /></label>
          <label class="full-span">Target Audience <input type="text" name="audience" placeholder="Local families" /></label>
          <label class="full-span">Core Offer <input type="text" name="offer" placeholder="Preventive & cosmetic care" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Create Client Workspace</button></div>
        </form>
      </section>

      <section class="card">
        <h2>All Client Workspaces</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${appState.clients.map((c) => `
                <tr>
                  <td>${esc(c.name)} ${c.isDemo ? '<span class="pill pill-demo">Demo</span>' : ''}<br><small>Status: ${esc(c.status || 'Active')}</small></td>
                  <td>${c.archived ? '<span class="pill">Archived</span>' : (c.id === client.id ? '<span class="pill pill-ok">Active</span>' : 'Ready')}</td>
                  <td class="row-gap">
                    ${!c.archived && c.id !== client.id ? `<button type="button" class="btn btn-sm btn-outline" data-switch="${esc(c.id)}">Switch</button>` : ''}
                    <button type="button" class="btn btn-sm btn-outline" data-archive="${esc(c.id)}">${c.archived ? 'Restore' : 'Archive'}</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>

    ${(() => {
      const checklist = client.onboardingChecklist || [];
      const doneCount = checklist.filter((t) => t.done).length;
      const pct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;
      const intake = client.intake || {};
      const pkgs = (appState.packages || []).filter((p) => !p.archived);
      return `
        <div class="grid-2">
          <section class="card">
            <h2>Client Lifecycle &amp; Intake Profile</h2>
            <form id="client-intake-form" class="form-grid">
              <label>Client Status
                <select name="status">
                  ${['Prospect', 'Onboarding', 'Active', 'Paused', 'Completed'].map((s) => `<option ${client.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
              </label>
              <label>Assigned Package
                <select name="packageId">
                  <option value="">None</option>
                  ${pkgs.map((p) => `<option value="${esc(p.id)}" ${client.packageId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
              </label>
              <label>Approval Contact <input type="text" name="approvalContact" value="${esc(intake.approvalContact || '')}" placeholder="Name & email" /></label>
              <label>Posting Access (No Passwords Stored)
                <select name="postingAccessStatus">
                  ${['Not Started (No Passwords Stored)', 'Invite Sent (No Passwords Stored)', 'Confirmed (No Passwords Stored)'].map((p) => `<option ${intake.postingAccessStatus === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
              </label>
              <label>Start Date <input type="date" name="startDate" value="${esc(intake.startDate || '')}" /></label>
              <label>Renewal / Review Date <input type="date" name="renewalDate" value="${esc(intake.renewalDate || '')}" /></label>
              <label class="full-span">Goals <input type="text" name="goals" value="${esc(intake.goals || '')}" /></label>
              <label class="full-span">Competitors <input type="text" name="competitors" value="${esc(intake.competitors || '')}" /></label>
              <label class="full-span">Existing Content Links &amp; Asset Notes <input type="text" name="assetNotes" value="${esc(intake.assetNotes || '')}" /></label>
              <div class="full-span"><button type="submit" class="btn btn-primary">Save Lifecycle &amp; Intake</button></div>
            </form>
          </section>

          <section class="card">
            <div class="row-between">
              <h2>Onboarding Checklist</h2>
              <strong>${doneCount}/${checklist.length} (${pct}%)</strong>
            </div>
            <div class="progress-bar" style="margin:8px 0 12px;"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div id="onboarding-list" style="display:grid;gap:8px;">
              ${checklist.map((t, idx) => `
                <label class="checklist-item">
                  <input type="checkbox" data-ob-idx="${idx}" ${t.done ? 'checked' : ''} />
                  <span>${esc(t.title)} <small style="color:var(--muted);">(${esc(t.owner || 'Team')})</small></span>
                </label>
              `).join('')}
            </div>
          </section>
        </div>
      `;
    })()}

    <section class="card">
      <h2>Brand Kit: ${esc(client.name)}</h2>
      <form id="brandkit-form" class="form-grid">
        <label>Client Name * <input type="text" name="name" value="${esc(client.name)}" required /></label>
        <label>Industry <input type="text" name="industry" value="${esc(bk.industry)}" /></label>
        <label>Target Audience <input type="text" name="audience" value="${esc(bk.audience)}" /></label>
        <label>Core Offer <input type="text" name="offer" value="${esc(bk.offer)}" /></label>
        <label>Brand Voice <input type="text" name="voice" value="${esc(bk.voice)}" /></label>
        <label>Primary CTA <input type="text" name="cta" value="${esc(bk.cta)}" /></label>
        <label>Primary Color <input type="color" name="primaryColor" value="${esc(bk.primaryColor)}" /></label>
        <label>Secondary Color <input type="color" name="secondaryColor" value="${esc(bk.secondaryColor)}" /></label>
        <label>Accent Color <input type="color" name="accentColor" value="${esc(bk.accentColor)}" /></label>
        <label>Typography Choice
          <select name="fontChoice">
            ${['Editorial Serif + Sans', 'Geometric Sans', 'Modern Mono + Sans'].map((f) => `<option value="${esc(f)}" ${bk.fontChoice === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}
          </select>
        </label>
        <label class="full-span">Platforms (comma-separated) <input type="text" name="platforms" value="${esc((bk.platforms || []).join(', '))}" /></label>
        <div class="full-span"><button type="submit" class="btn btn-primary">Save Brand Kit</button></div>
      </form>
    </section>
  `;

  document.getElementById('new-client-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: fd.get('name'),
          isDemo: false,
          brandKit: {
            industry: fd.get('industry'),
            cta: fd.get('cta'),
            audience: fd.get('audience'),
            offer: fd.get('offer')
          }
        })
      });
      await loadState();
      toast('Client created and activated.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  main.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/clients/${encodeURIComponent(btn.dataset.switch)}`, {
        method: 'PATCH',
        body: JSON.stringify({ setActiveOnly: true })
      });
      await loadState();
      toast('Switched workspace.');
      renderView();
    });
  });

  main.querySelectorAll('[data-archive]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/clients/${encodeURIComponent(btn.dataset.archive)}/archive`, { method: 'POST' });
      await loadState();
      toast('Updated client archive status.');
      renderView();
    });
  });

  document.getElementById('brandkit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: fd.get('name'),
          brandKit: {
            industry: fd.get('industry'),
            audience: fd.get('audience'),
            offer: fd.get('offer'),
            voice: fd.get('voice'),
            cta: fd.get('cta'),
            primaryColor: fd.get('primaryColor'),
            secondaryColor: fd.get('secondaryColor'),
            accentColor: fd.get('accentColor'),
            fontChoice: fd.get('fontChoice'),
            platforms: String(fd.get('platforms') || '').split(',').map((s) => s.trim()).filter(Boolean)
          }
        })
      });
      await loadState();
      toast('Brand Kit saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('client-intake-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: fd.get('status'),
          packageId: fd.get('packageId'),
          intake: {
            ...(client.intake || {}),
            approvalContact: fd.get('approvalContact'),
            postingAccessStatus: fd.get('postingAccessStatus'),
            startDate: fd.get('startDate'),
            renewalDate: fd.get('renewalDate'),
            goals: fd.get('goals'),
            competitors: fd.get('competitors'),
            assetNotes: fd.get('assetNotes')
          }
        })
      });
      await loadState();
      toast('Lifecycle & intake saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  main.querySelectorAll('[data-ob-idx]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const idx = Number(cb.dataset.obIdx);
      const nextList = (client.onboardingChecklist || []).map((t, i) => (i === idx ? { ...t, done: cb.checked } : t));
      await api(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ onboardingChecklist: nextList })
      });
      await loadState();
      toast('Updated onboarding checklist.');
      renderView();
    });
  });
}

// 3. RESEARCH / IDEA LAB
function renderResearch(main, client) {
  const all = appState.research.filter((r) => r.clientId === client.id);
  main.innerHTML = `
    <h1>Research &amp; Idea Lab</h1>
    <p class="stage-note">Outlier Score formula: <code>(reachMultiple * 25) + (engagementRate * 500)</code>, capped at 999. Uses follower baseline when provided, otherwise normalizes per 1,000 views.</p>

    <div class="grid-2">
      <section class="card">
        <h2>Add Competitor / Outlier Record</h2>
        <form id="research-form" class="form-grid">
          <label class="full-span">Hook / Title * <input type="text" name="title" required placeholder="3 mistakes killing retention" /></label>
          <label>Handle <input type="text" name="sourceHandle" placeholder="@competitor" /></label>
          <label>Platform <select name="platform">${PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
          <label>Format <select name="format">${FORMATS.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
          <label>Views <input type="number" name="views" min="0" value="12000" /></label>
          <label>Likes <input type="number" name="likes" min="0" value="540" /></label>
          <label>Comments <input type="number" name="comments" min="0" value="32" /></label>
          <label>Shares <input type="number" name="shares" min="0" value="65" /></label>
          <label>Followers (optional) <input type="number" name="followers" min="0" value="5000" /></label>
          <label class="full-span">Notes <input type="text" name="notes" placeholder="Why it worked" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save &amp; Score Record</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Import Research CSV</h2>
        <p class="section-lead">Columns: <code>title,source_handle,platform,format,views,likes,comments,shares,followers,notes</code></p>
        <form id="research-csv-form" class="form-grid">
          <label class="full-span">Upload CSV File <input type="file" id="research-csv-file" accept=".csv,text/csv" /></label>
          <label class="full-span">Or Paste CSV
            <textarea name="csv" id="research-csv-text" rows="5" placeholder="title,source_handle,platform,format,views,likes,comments,shares,followers&#10;Hook example,@brand,Instagram,Short-Form Video,45000,1900,85,210,12000"></textarea>
          </label>
          <div class="full-span"><button type="submit" class="btn btn-outline">Import CSV Rows</button></div>
        </form>
      </section>
    </div>

    <section class="card">
      <div class="row-between">
        <h2>Saved Research (${all.length})</h2>
        <div class="row-gap">
          <input type="search" id="research-search" placeholder="Search hooks or handles..." style="width:220px" />
          <select id="research-platform-filter" style="width:150px">
            <option value="">All Platforms</option>
            ${PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Hook / Title</th><th>Source</th><th>Metrics</th><th>Outlier Score</th><th>Action</th></tr></thead>
          <tbody id="research-tbody"></tbody>
        </table>
      </div>
    </section>
  `;

  function drawRows() {
    const q = (document.getElementById('research-search').value || '').toLowerCase();
    const plat = document.getElementById('research-platform-filter').value;
    const filtered = all.filter((r) => {
      const matchQ = !q || r.title.toLowerCase().includes(q) || r.sourceHandle.toLowerCase().includes(q);
      const matchP = !plat || r.platform === plat;
      return matchQ && matchP;
    });
    document.getElementById('research-tbody').innerHTML = filtered.map((r) => `
      <tr>
        <td><strong>${esc(r.title)}</strong><br><small>${esc(r.notes)}</small></td>
        <td>${esc(r.sourceHandle)}<br><small>${esc(r.platform)} &middot; ${esc(r.format)}</small></td>
        <td>${r.views.toLocaleString()} views<br><small>${r.likes} likes &middot; ${r.comments} cmt &middot; ${r.shares} sh</small></td>
        <td><strong>${r.outlierScore}</strong><br><small>${r.engagementRatePct}% eng &middot; ${r.reachMultiple}x ${r.hasFollowerBaseline ? 'followers' : '1k'}</small></td>
        <td>
          ${r.convertedToItemId
            ? '<span class="pill pill-ok">Converted</span>'
            : `<button type="button" class="btn btn-sm btn-primary" data-convert="${esc(r.id)}">Convert to Idea</button>`}
        </td>
      </tr>
    `).join('') || '<tr><td colspan="5">No matching research records.</td></tr>';

    document.querySelectorAll('[data-convert]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/research/${encodeURIComponent(btn.dataset.convert)}/convert`, { method: 'POST' });
          await loadState();
          toast('Converted to Pipeline Idea.');
          renderView();
        } catch (err) { toast(err.message, true); }
      });
    });
  }

  drawRows();
  document.getElementById('research-search').addEventListener('input', drawRows);
  document.getElementById('research-platform-filter').addEventListener('change', drawRows);

  document.getElementById('research-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/research', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      await loadState();
      toast('Research record scored and saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('research-csv-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) document.getElementById('research-csv-text').value = await f.text();
  });

  document.getElementById('research-csv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const csv = document.getElementById('research-csv-text').value;
      const res = await api('/api/research/import-csv', { method: 'POST', body: JSON.stringify({ csv }) });
      await loadState();
      toast(`Imported ${res.importedCount} research row(s).`);
      renderView();
    } catch (err) { toast(err.message, true); }
  });
}

// 4. CREATE STUDIO (Local Templates + Carousel Editor + 1280x720 Thumbnail Editor)
function renderCreateStudio(main, client) {
  const bk = client.brandKit;
  main.innerHTML = `
    <div class="row-between">
      <div>
        <h1>Create Studio</h1>
        <p class="stage-note">Local Template Engine (Stage 1 &mdash; deterministic templates using <strong>${esc(client.name)}</strong> Brand Kit, no external AI API).</p>
      </div>
    </div>

    <section class="card">
      <h2>Local Brand-Kit Content Generator</h2>
      <form id="generate-form" class="form-grid">
        <label class="full-span">Topic / Working Idea * <input type="text" name="topic" required placeholder="Why weekly maintenance saves 40% on repairs" /></label>
        <label>Platform <select name="platform">${PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
        <label>Format <select name="format">${FORMATS.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
        <label>Angle <input type="text" name="angle" value="Contrarian Breakdown" /></label>
        <div class="full-span row-gap">
          <button type="submit" class="btn btn-primary">Generate Local Drafts</button>
          ${lastGenerated ? '<button type="button" class="btn btn-outline" id="save-generated-btn">Save Draft to Pipeline</button>' : ''}
        </div>
      </form>
      <div id="generated-output" style="margin-top:14px;">
        ${lastGenerated ? `
          <div class="grid-2">
            <div class="card">
              <h3>Hooks</h3>
              <ul>${lastGenerated.hooks.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
              <h3>Caption &amp; Hashtags</h3>
              <pre style="white-space:pre-wrap;font-family:inherit;font-size:0.86rem;">${esc(lastGenerated.caption)}</pre>
            </div>
            <div class="card">
              <h3>Short-Form Script</h3>
              <pre style="white-space:pre-wrap;font-family:inherit;font-size:0.86rem;">${esc(lastGenerated.script)}</pre>
              <div class="row-gap" style="margin-top:10px;">
                <button type="button" class="btn btn-sm btn-outline" id="load-into-carousel">Load Outline into Carousel</button>
                <button type="button" class="btn btn-sm btn-outline" id="load-into-thumb">Load Concept into Thumbnail</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    </section>

    <div class="grid-2">
      <!-- CAROUSEL EDITOR -->
      <section class="card">
        <div class="row-between">
          <h2>Carousel Editor</h2>
          <label class="row-gap" style="flex-direction:row;align-items:center;">
            <input type="checkbox" id="carousel-theme-toggle" ${carouselUseBrandTheme ? 'checked' : ''} style="width:auto;" />
            Use Brand Kit Colors
          </label>
        </div>
        <div id="carousel-slides-list" style="display:grid;gap:8px;margin:10px 0;"></div>
        <div class="row-gap" style="margin-bottom:12px;">
          <button type="button" class="btn btn-sm btn-outline" id="add-slide-btn">+ Add Slide</button>
          <button type="button" class="btn btn-sm btn-primary" id="export-carousel-btn">Export Carousel PNG</button>
        </div>
        <canvas id="carousel-canvas" class="canvas-preview" width="540" height="675" aria-label="Carousel slide preview"></canvas>
      </section>

      <!-- THUMBNAIL EDITOR 1280x720 -->
      <section class="card">
        <h2>Thumbnail Editor (1280&times;720)</h2>
        <div class="form-grid" style="margin-bottom:12px;">
          <label class="full-span">Headline <input type="text" id="thumb-headline" value="${esc(thumbState.headline)}" /></label>
          <label>Subtext <input type="text" id="thumb-subtext" value="${esc(thumbState.subtext)}" /></label>
          <label>Badge <input type="text" id="thumb-badge" value="${esc(thumbState.badge)}" /></label>
          <label>Layout
            <select id="thumb-layout">
              <option value="split" ${thumbState.layout === 'split' ? 'selected' : ''}>Split Accent</option>
              <option value="bold-center" ${thumbState.layout === 'bold-center' ? 'selected' : ''}>Bold Center</option>
              <option value="corner-tag" ${thumbState.layout === 'corner-tag' ? 'selected' : ''}>Corner Tag</option>
            </select>
          </label>
          <label>Background <input type="color" id="thumb-bg" value="${esc(thumbState.bgColor)}" /></label>
          <label>Accent <input type="color" id="thumb-accent" value="${esc(thumbState.accentColor)}" /></label>
          <label>Text <input type="color" id="thumb-text" value="${esc(thumbState.textColor)}" /></label>
        </div>
        <div class="row-gap" style="margin-bottom:12px;">
          <button type="button" class="btn btn-sm btn-outline" id="thumb-brand-sync">Apply Brand Colors</button>
          <button type="button" class="btn btn-sm btn-primary" id="export-thumb-btn">Export 1280&times;720 PNG</button>
        </div>
        <canvas id="thumb-canvas" class="canvas-preview" width="1280" height="720" aria-label="1280 by 720 thumbnail preview"></canvas>
      </section>
    </div>
  `;

  document.getElementById('generate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      lastGenerated = await api('/api/generate', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      toast('Generated local Brand-Kit drafts.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('save-generated-btn')?.addEventListener('click', async () => {
    if (!lastGenerated) return;
    try {
      await api('/api/content', {
        method: 'POST',
        body: JSON.stringify({
          title: lastGenerated.topic,
          stage: 'Script',
          platform: lastGenerated.platform,
          format: lastGenerated.format,
          caption: lastGenerated.caption,
          script: lastGenerated.script
        })
      });
      await loadState();
      toast('Saved draft to Pipeline (Script stage).');
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('load-into-carousel')?.addEventListener('click', () => {
    if (!lastGenerated) return;
    carouselSlides = lastGenerated.carouselSlides.map((s) => ({ ...s }));
    renderSlidesList();
    drawCarouselPreview(0);
    toast('Loaded outline into Carousel Editor.');
  });

  document.getElementById('load-into-thumb')?.addEventListener('click', () => {
    if (!lastGenerated?.thumbnailConcepts?.[0]) return;
    const c = lastGenerated.thumbnailConcepts[0];
    thumbState.headline = c.headline;
    thumbState.subtext = c.subtext;
    thumbState.badge = c.badge;
    renderView();
    toast('Loaded concept into Thumbnail Editor.');
  });

  // Carousel Editor logic
  let activeSlideIdx = 0;
  function drawCarouselPreview(idx = activeSlideIdx) {
    activeSlideIdx = Math.max(0, Math.min(idx, carouselSlides.length - 1));
    const canvas = document.getElementById('carousel-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const slide = carouselSlides[activeSlideIdx] || { heading: '', body: '' };
    const bg = carouselUseBrandTheme ? bk.secondaryColor : '#18181b';
    const accent = carouselUseBrandTheme ? bk.primaryColor : '#c2410c';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, canvas.width, 18);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`${client.name.toUpperCase()}  •  SLIDE ${activeSlideIdx + 1}/${carouselSlides.length}`, 36, 70);

    ctx.font = 'bold 38px Georgia, serif';
    wrapCanvasText(ctx, slide.heading, 36, 170, canvas.width - 72, 46);

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '24px sans-serif';
    wrapCanvasText(ctx, slide.body, 36, 360, canvas.width - 72, 34);

    ctx.fillStyle = accent;
    ctx.fillRect(36, 610, 140, 6);
  }

  function renderSlidesList() {
    const list = document.getElementById('carousel-slides-list');
    if (!list) return;
    list.innerHTML = carouselSlides.map((s, i) => `
      <div class="slide-item">
        <div class="row-between">
          <strong>Slide ${i + 1}</strong>
          <div class="row-gap">
            <button type="button" class="btn btn-sm btn-outline" data-preview-slide="${i}">Preview</button>
            <button type="button" class="btn btn-sm btn-outline" data-up="${i}" ${i === 0 ? 'disabled' : ''}>&uarr;</button>
            <button type="button" class="btn btn-sm btn-outline" data-down="${i}" ${i === carouselSlides.length - 1 ? 'disabled' : ''}>&darr;</button>
            <button type="button" class="btn btn-sm btn-danger" data-del="${i}" ${carouselSlides.length <= 1 ? 'disabled' : ''}>&times;</button>
          </div>
        </div>
        <input type="text" data-slide-head="${i}" value="${esc(s.heading)}" aria-label="Slide ${i + 1} heading" />
        <input type="text" data-slide-body="${i}" value="${esc(s.body)}" aria-label="Slide ${i + 1} body" />
      </div>
    `).join('');

    list.querySelectorAll('[data-preview-slide]').forEach((b) => b.addEventListener('click', () => drawCarouselPreview(Number(b.dataset.previewSlide))));
    list.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.up);
      [carouselSlides[i - 1], carouselSlides[i]] = [carouselSlides[i], carouselSlides[i - 1]];
      renderSlidesList();
      drawCarouselPreview(i - 1);
    }));
    list.querySelectorAll('[data-down]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.down);
      [carouselSlides[i + 1], carouselSlides[i]] = [carouselSlides[i], carouselSlides[i + 1]];
      renderSlidesList();
      drawCarouselPreview(i + 1);
    }));
    list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      carouselSlides.splice(Number(b.dataset.del), 1);
      renderSlidesList();
      drawCarouselPreview(0);
    }));
    list.querySelectorAll('[data-slide-head]').forEach((inp) => inp.addEventListener('input', () => {
      const i = Number(inp.dataset.slideHead);
      carouselSlides[i].heading = inp.value;
      drawCarouselPreview(i);
    }));
    list.querySelectorAll('[data-slide-body]').forEach((inp) => inp.addEventListener('input', () => {
      const i = Number(inp.dataset.slideBody);
      carouselSlides[i].body = inp.value;
      drawCarouselPreview(i);
    }));
  }

  renderSlidesList();
  drawCarouselPreview(0);

  document.getElementById('carousel-theme-toggle').addEventListener('change', (e) => {
    carouselUseBrandTheme = e.target.checked;
    drawCarouselPreview(activeSlideIdx);
  });

  document.getElementById('add-slide-btn').addEventListener('click', () => {
    carouselSlides.push({ heading: 'New Slide', body: 'Add supporting point here.' });
    renderSlidesList();
    drawCarouselPreview(carouselSlides.length - 1);
  });

  document.getElementById('export-carousel-btn').addEventListener('click', () => {
    drawCarouselPreview(activeSlideIdx);
    const canvas = document.getElementById('carousel-canvas');
    downloadCanvasPng(canvas, `carousel-slide-${activeSlideIdx + 1}.png`);
    toast(`Exported slide ${activeSlideIdx + 1} as PNG.`);
  });

  // Thumbnail Editor logic
  function drawThumbnail() {
    const canvas = document.getElementById('thumb-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = 1280;
    const H = 720;

    ctx.fillStyle = thumbState.bgColor;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = thumbState.accentColor;
    if (thumbState.layout === 'split') {
      ctx.fillRect(0, 0, 420, H);
      ctx.fillStyle = thumbState.textColor;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(thumbState.badge, 48, 96);
      ctx.font = 'bold 82px sans-serif';
      wrapCanvasText(ctx, thumbState.headline, 470, 250, 740, 94);
      ctx.font = '40px sans-serif';
      wrapCanvasText(ctx, thumbState.subtext, 470, 520, 740, 48);
    } else if (thumbState.layout === 'bold-center') {
      ctx.fillRect(0, H - 24, W, 24);
      ctx.fillStyle = thumbState.accentColor;
      ctx.fillRect(80, 90, 320, 56);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(thumbState.badge, 104, 128);
      ctx.fillStyle = thumbState.textColor;
      ctx.font = 'bold 96px sans-serif';
      wrapCanvasText(ctx, thumbState.headline, 80, 290, 1120, 108);
      ctx.font = '42px sans-serif';
      wrapCanvasText(ctx, thumbState.subtext, 80, 560, 1120, 50);
    } else {
      ctx.fillRect(W - 360, 0, 360, 120);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(thumbState.badge, W - 330, 72);
      ctx.fillStyle = thumbState.textColor;
      ctx.font = 'bold 88px sans-serif';
      wrapCanvasText(ctx, thumbState.headline, 72, 240, 1100, 98);
      ctx.font = '42px sans-serif';
      wrapCanvasText(ctx, thumbState.subtext, 72, 540, 1100, 50);
    }
  }

  drawThumbnail();

  ['thumb-headline', 'thumb-subtext', 'thumb-badge', 'thumb-layout', 'thumb-bg', 'thumb-accent', 'thumb-text'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      thumbState.headline = document.getElementById('thumb-headline').value;
      thumbState.subtext = document.getElementById('thumb-subtext').value;
      thumbState.badge = document.getElementById('thumb-badge').value;
      thumbState.layout = document.getElementById('thumb-layout').value;
      thumbState.bgColor = document.getElementById('thumb-bg').value;
      thumbState.accentColor = document.getElementById('thumb-accent').value;
      thumbState.textColor = document.getElementById('thumb-text').value;
      drawThumbnail();
    });
  });

  document.getElementById('thumb-brand-sync').addEventListener('click', () => {
    thumbState.bgColor = bk.secondaryColor;
    thumbState.accentColor = bk.primaryColor;
    document.getElementById('thumb-bg').value = bk.secondaryColor;
    document.getElementById('thumb-accent').value = bk.primaryColor;
    drawThumbnail();
  });

  document.getElementById('export-thumb-btn').addEventListener('click', () => {
    const canvas = document.getElementById('thumb-canvas');
    downloadCanvasPng(canvas, 'thumbnail-1280x720.png');
    toast('Exported 1280x720 thumbnail PNG.');
  });
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function downloadCanvasPng(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// 5. PIPELINE KANBAN
function renderPipeline(main, client) {
  const items = appState.contentItems.filter((i) => i.clientId === client.id);
  main.innerHTML = `
    <div class="row-between">
      <h1>Content Pipeline Kanban</h1>
      <button type="button" class="btn btn-primary" id="new-content-btn">+ New Content Item</button>
    </div>

    <div class="kanban-board">
      ${STAGES.map((stage) => {
        const colItems = items.filter((i) => i.stage === stage);
        return `
          <section class="kanban-col" data-stage="${esc(stage)}" aria-label="${esc(stage)} stage">
            <div class="kanban-col-head">
              <span>${esc(stage)}</span>
              <span class="pill">${colItems.length}</span>
            </div>
            ${colItems.map((item) => {
              const sIdx = STAGES.indexOf(item.stage);
              return `
                <article class="kanban-card" draggable="true" data-id="${esc(item.id)}">
                  <h4>${esc(item.title)}</h4>
                  <div class="kanban-meta">
                    <span class="pill">${esc(item.platform)}</span>
                    <span class="pill">${esc(item.format)}</span>
                    ${item.dueDate ? `<span>${esc(item.dueDate)}</span>` : ''}
                  </div>
                  <div class="kanban-meta">
                    <span>Owner: ${esc(item.owner)}</span>
                    <span>Status: ${esc(item.approvalStatus)}</span>
                    <span>Rev: ${item.revisionsUsed || 0}</span>
                  </div>
                  <div class="kanban-move-row">
                    <button type="button" class="btn btn-sm btn-outline" data-move="${esc(item.id)}" data-dir="-1" ${sIdx === 0 ? 'disabled' : ''} aria-label="Move left">&larr;</button>
                    <button type="button" class="btn btn-sm btn-outline" data-move="${esc(item.id)}" data-dir="1" ${sIdx === STAGES.length - 1 ? 'disabled' : ''} aria-label="Move right">&rarr;</button>
                    <button type="button" class="btn btn-sm btn-outline" data-edit="${esc(item.id)}">Edit</button>
                  </div>
                </article>
              `;
            }).join('')}
          </section>
        `;
      }).join('')}
    </div>
  `;

  document.getElementById('new-content-btn').addEventListener('click', () => openContentModal(null));
  main.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = appState.contentItems.find((c) => c.id === btn.dataset.edit);
      if (item) openContentModal(item);
    });
  });

  main.querySelectorAll('[data-move]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = appState.contentItems.find((c) => c.id === btn.dataset.move);
      if (!item) return;
      const nextStage = STAGES[STAGES.indexOf(item.stage) + Number(btn.dataset.dir)];
      if (!nextStage) return;
      await api(`/api/content/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage })
      });
      await loadState();
      toast(`Moved to ${nextStage}.`);
      renderView();
    });
  });

  // HTML5 Drag & Drop
  let draggedId = null;
  main.querySelectorAll('.kanban-card').forEach((card) => {
    card.addEventListener('dragstart', () => { draggedId = card.dataset.id; });
  });
  main.querySelectorAll('.kanban-col').forEach((col) => {
    col.addEventListener('dragover', (e) => e.preventDefault());
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      if (!draggedId) return;
      const stage = col.dataset.stage;
      await api(`/api/content/${encodeURIComponent(draggedId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage })
      });
      draggedId = null;
      await loadState();
      toast(`Moved card to ${stage}.`);
      renderView();
    });
  });
}

function openContentModal(item) {
  const modal = document.getElementById('content-modal');
  const form = document.getElementById('content-modal-form');
  const client = getActiveClient();
  const clientMedia = appState.media.filter((m) => m.clientId === client.id);

  document.getElementById('modal-stage-select').innerHTML = STAGES.map((s) => `<option>${esc(s)}</option>`).join('');
  document.getElementById('modal-platform-select').innerHTML = PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('');
  document.getElementById('modal-format-select').innerHTML = FORMATS.map((f) => `<option>${esc(f)}</option>`).join('');
  document.getElementById('modal-asset-select').innerHTML =
    `<option value="">None</option>` +
    clientMedia.map((m) => `<option value="${esc(m.id)}">${esc(m.filename)}</option>`).join('');

  document.getElementById('content-modal-title').textContent = item ? 'Edit Content Item' : 'New Content Item';
  form.id.value = item?.id || '';
  form.title.value = item?.title || '';
  form.stage.value = item?.stage || 'Idea';
  form.platform.value = item?.platform || 'Instagram';
  form.format.value = item?.format || 'Short-Form Video';
  form.dueDate.value = item?.dueDate || '';
  form.owner.value = item?.owner || 'Agency Producer';
  form.approvalStatus.value = item?.approvalStatus || 'Pending';
  form.assetId.value = item?.assetId || '';
  form.assetLink.value = item?.assetLink || '';
  form.caption.value = item?.caption || '';
  form.script.value = item?.script || '';

  const delBtn = document.getElementById('modal-delete-btn');
  const cmtBox = document.getElementById('modal-comments-section');
  delBtn.classList.toggle('hidden', !item);
  cmtBox.classList.toggle('hidden', !item);

  const cmtList = document.getElementById('modal-comments-list');
  cmtList.innerHTML = (item?.comments || []).map((c) => `<li><strong>${esc(c.author)}:</strong> ${esc(c.text)}</li>`).join('') || '<li>No comments yet.</li>';

  const chkWrap = document.getElementById('modal-production-checklist');
  const steps = item?.productionChecklist || [
    { key: 'research', label: 'Research', done: false },
    { key: 'script', label: 'Script', done: false },
    { key: 'design_edit', label: 'Design / Edit', done: false },
    { key: 'caption', label: 'Caption', done: false },
    { key: 'internal_review', label: 'Internal Review', done: false },
    { key: 'client_approval', label: 'Client Approval', done: false },
    { key: 'schedule', label: 'Schedule', done: false },
    { key: 'publish_manual', label: 'Publish Manually', done: false },
    { key: 'report', label: 'Report', done: false }
  ];
  chkWrap.innerHTML = steps.map((s, idx) => `
    <label class="checklist-item">
      <input type="checkbox" name="prod_chk_${idx}" data-label="${esc(s.label)}" data-key="${esc(s.key)}" ${s.done ? 'checked' : ''} />
      <span>${esc(s.label)}</span>
    </label>
  `).join('');

  modal.showModal();
}

// 6. SCHEDULE & DISABLED INTEGRATIONS
function renderSchedule(main, client) {
  const items = appState.contentItems
    .filter((i) => i.clientId === client.id)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  main.innerHTML = `
    <div class="row-between">
      <h1>Schedule &amp; Publishing</h1>
      <div class="row-gap">
        <a class="btn btn-outline" href="/api/export/schedule.csv?clientId=${encodeURIComponent(client.id)}">Export CSV</a>
        <a class="btn btn-outline" href="/api/export/schedule.ics?clientId=${encodeURIComponent(client.id)}">Export ICS Calendar</a>
      </div>
    </div>

    <section class="card">
      <h2>Scheduled &amp; Upcoming Content</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Due Date</th><th>Title</th><th>Platform</th><th>Stage</th><th>Approval</th><th>Action</th></tr></thead>
          <tbody>
            ${items.map((i) => `
              <tr>
                <td>${esc(i.dueDate || 'Unscheduled')}</td>
                <td><strong>${esc(i.title)}</strong></td>
                <td>${esc(i.platform)}</td>
                <td>${esc(i.stage)}</td>
                <td>${esc(i.approvalStatus)}</td>
                <td>
                  ${i.stage !== 'Published'
                    ? `<button type="button" class="btn btn-sm btn-primary" data-publish="${esc(i.id)}">Mark Published</button>`
                    : '<span class="pill pill-ok">Published</span>'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6">No content items yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>Future Integrations (Disabled in Stage 1)</h2>
      <p class="stage-note">No OAuth tokens, API keys, or automated publishing run in Stage 1. These checklists show planned Stage 2+ connections.</p>
      <div class="grid-3" style="margin-top:10px;">
        <div class="card"><strong>YouTube Read-Only OAuth</strong><br><span class="pill pill-warn">Disabled (Stage 2)</span><p>Channel analytics &amp; video metadata sync.</p></div>
        <div class="card"><strong>Social Publishing (IG / LI / TikTok)</strong><br><span class="pill pill-warn">Disabled (Stage 2)</span><p>Direct scheduled publishing &amp; webhooks.</p></div>
        <div class="card"><strong>Gemini BYOK &amp; Billing</strong><br><span class="pill pill-warn">Disabled (Stage 2)</span><p>Bring-your-own-key AI drafting &amp; Stripe retainers.</p></div>
      </div>
    </section>
  `;

  main.querySelectorAll('[data-publish]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/content/${encodeURIComponent(btn.dataset.publish)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: 'Published' })
      });
      await loadState();
      toast('Marked as Published manually.');
      renderView();
    });
  });
}

// 7. MEDIA LIBRARY
function renderMedia(main, client) {
  const assets = appState.media.filter((m) => m.clientId === client.id);
  const contentItems = appState.contentItems.filter((c) => c.clientId === client.id);

  main.innerHTML = `
    <h1>Media &amp; Creative Library</h1>
    <section class="card">
      <h2>Upload Local Asset (PNG, JPEG, WEBP, GIF, MP4, WEBM &mdash; max 8 MB)</h2>
      <form id="media-upload-form" class="form-grid">
        <label>Select File * <input type="file" id="media-file-input" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" required /></label>
        <label>Tags (comma-separated) <input type="text" id="media-tags-input" placeholder="carousel, hook, b-roll" /></label>
        <div class="full-span"><button type="submit" class="btn btn-primary">Upload to Local Library</button></div>
      </form>
    </section>

    <section class="card">
      <div class="row-between">
        <h2>Assets (${assets.length})</h2>
        <input type="search" id="media-search" placeholder="Search filename or tag..." style="width:240px;" />
      </div>
      <div id="media-grid" class="media-grid" style="margin-top:14px;"></div>
    </section>
  `;

  function drawAssets() {
    const q = (document.getElementById('media-search').value || '').toLowerCase();
    const list = assets.filter((a) => !q || a.filename.toLowerCase().includes(q) || (a.tags || []).some((t) => t.toLowerCase().includes(q)));
    document.getElementById('media-grid').innerHTML = list.map((a) => {
      const url = `/api/media/${encodeURIComponent(a.id)}/file`;
      const isVideo = a.mimeType.startsWith('video/');
      return `
        <article class="card">
          ${isVideo
            ? `<video class="media-thumb" controls src="${url}"></video>`
            : `<img class="media-thumb" src="${url}" alt="${esc(a.filename)}" />`}
          <h3 style="font-size:0.92rem;margin:8px 0 4px;">${esc(a.filename)}</h3>
          <p style="font-size:0.78rem;color:var(--muted);margin:0 0 8px;">${Math.round(a.sizeBytes / 1024)} KB &middot; ${(a.tags || []).map((t) => `#${esc(t)}`).join(' ')}</p>
          <label style="margin-bottom:8px;">Link to Content Item
            <select data-link-asset="${esc(a.id)}">
              <option value="">Select item...</option>
              ${contentItems.map((c) => `<option value="${esc(c.id)}" ${c.assetId === a.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="btn btn-sm btn-danger" data-del-media="${esc(a.id)}">Delete</button>
        </article>
      `;
    }).join('') || '<p>No media assets uploaded for this client yet.</p>';

    document.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api(`/api/media/${encodeURIComponent(btn.dataset.delMedia)}`, { method: 'DELETE' });
        await loadState();
        toast('Deleted media asset.');
        renderView();
      });
    });

    document.querySelectorAll('[data-link-asset]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        if (!sel.value) return;
        await api(`/api/content/${encodeURIComponent(sel.value)}`, {
          method: 'PATCH',
          body: JSON.stringify({ assetId: sel.dataset.linkAsset })
        });
        await loadState();
        toast('Linked asset to content item.');
      });
    });
  }

  drawAssets();
  document.getElementById('media-search').addEventListener('input', drawAssets);

  document.getElementById('media-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('media-file-input').files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      return toast('File exceeds 8 MB limit.', true);
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api('/api/media', {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type,
            tags: document.getElementById('media-tags-input').value,
            dataBase64: reader.result
          })
        });
        await loadState();
        toast('Uploaded media asset.');
        renderView();
      } catch (err) { toast(err.message, true); }
    };
    reader.readAsDataURL(file);
  });
}

// 8. ANALYTICS
function renderAnalytics(main, client) {
  const rows = appState.analytics.filter((a) => a.clientId === client.id);
  const maxViews = Math.max(1, ...rows.map((r) => r.views));
  const topRows = [...rows].sort((a, b) => b.views - a.views);

  // Compute simple pattern insights client-side matching domain logic
  const byFmt = new Map();
  for (const r of rows) {
    const cur = byFmt.get(r.format) || { views: 0, count: 0 };
    cur.views += r.views;
    cur.count += 1;
    byFmt.set(r.format, cur);
  }
  const topFmt = [...byFmt.entries()].sort((a, b) => (b[1].views / b[1].count) - (a[1].views / a[1].count))[0];

  main.innerHTML = `
    <h1>Analytics &amp; Pattern Insights</h1>
    <div class="grid-2">
      <section class="card">
        <h2>Log Manual Metrics</h2>
        <form id="analytics-form" class="form-grid">
          <label class="full-span">Content Title * <input type="text" name="title" required placeholder="Weekly Tip #4" /></label>
          <label>Platform <select name="platform">${PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
          <label>Format <select name="format">${FORMATS.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
          <label>Date <input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}" /></label>
          <label>Views <input type="number" name="views" min="0" value="5000" /></label>
          <label>Likes <input type="number" name="likes" min="0" value="220" /></label>
          <label>Comments <input type="number" name="comments" min="0" value="18" /></label>
          <label>Shares <input type="number" name="shares" min="0" value="35" /></label>
          <label>Saves <input type="number" name="saves" min="0" value="60" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save Metric Entry</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Import Analytics CSV</h2>
        <p class="section-lead">Columns: <code>title,platform,format,date,views,likes,comments,shares,saves,clicks</code></p>
        <form id="analytics-csv-form" class="form-grid">
          <label class="full-span">CSV Text
            <textarea id="analytics-csv-text" rows="5" placeholder="title,platform,format,date,views,likes,comments,shares,saves,clicks&#10;Launch Reel,Instagram,Short-Form Video,2026-12-07,11200,480,25,60,130,30"></textarea>
          </label>
          <div class="full-span"><button type="submit" class="btn btn-outline">Import Analytics CSV</button></div>
        </form>
      </section>
    </div>

    <section class="card">
      <h2>Views by Content Item (SVG Chart)</h2>
      ${rows.length ? `
        <svg viewBox="0 0 700 ${Math.max(120, rows.length * 42 + 20)}" width="100%" role="img" aria-label="Views per content item bar chart">
          ${rows.slice(0, 10).map((r, i) => {
            const w = Math.max(4, Math.round((r.views / maxViews) * 420));
            const y = i * 40 + 16;
            return `
              <text x="8" y="${y + 16}" font-size="12" fill="#18181b">${esc(r.title.slice(0, 26))}</text>
              <rect x="210" y="${y}" width="${w}" height="22" rx="4" fill="#c2410c"></rect>
              <text x="${218 + w}" y="${y + 16}" font-size="12" fill="#52525b">${r.views.toLocaleString()}</text>
            `;
          }).join('')}
        </svg>
      ` : '<p>No analytics entries yet.</p>'}
    </section>

    <div class="grid-2">
      <section class="card">
        <h2>Pattern Insights (From Entered Data Only)</h2>
        <ul>
          <li>Total tracked items: <strong>${rows.length}</strong></li>
          <li>Total views: <strong>${rows.reduce((s, r) => s + r.views, 0).toLocaleString()}</strong></li>
          ${topFmt ? `<li>Top format by average views: <strong>${esc(topFmt[0])}</strong> (${Math.round(topFmt[1].views / topFmt[1].count).toLocaleString()} avg views)</li>` : ''}
        </ul>
      </section>
      <section class="card">
        <h2>Top Performing Content</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Platform</th><th>Views</th><th>Likes</th></tr></thead>
            <tbody>
              ${topRows.slice(0, 5).map((r) => `<tr><td>${esc(r.title)}</td><td>${esc(r.platform)}</td><td>${r.views.toLocaleString()}</td><td>${r.likes.toLocaleString()}</td></tr>`).join('') || '<tr><td colspan="4">No rows.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  document.getElementById('analytics-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/analytics', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      await loadState();
      toast('Analytics entry saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('analytics-csv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const csv = document.getElementById('analytics-csv-text').value;
      const res = await api('/api/analytics/import-csv', { method: 'POST', body: JSON.stringify({ csv }) });
      await loadState();
      toast(`Imported ${res.importedCount} analytics row(s).`);
      renderView();
    } catch (err) { toast(err.message, true); }
  });
}

// 9. CLIENT REVIEW & PRINTABLE MONTHLY REPORT
function renderReview(main, client) {
  const reviewable = appState.contentItems.filter(
    (c) => c.clientId === client.id && ['Review', 'Approved', 'Scheduled', 'Published'].includes(c.stage)
  );
  const analytics = appState.analytics.filter((a) => a.clientId === client.id);
  const totalViews = analytics.reduce((s, a) => s + a.views, 0);
  const month = new Date().toISOString().slice(0, 7);
  const pkg = (appState.packages || []).find((p) => p.id === client.packageId);
  const quota = computeQuotaClient(client, pkg, appState.contentItems, month);
  const ob = client.onboardingChecklist || [];
  const obDone = ob.filter((t) => t.done).length;
  const revLimit = pkg ? pkg.revisionRounds : 2;

  const role = authStatus?.user?.role || '';
  const canApprove = role !== 'Client Viewer';
  main.innerHTML = `
    <div class="row-between no-print">
      <h1>Client Review &amp; Monthly Report</h1>
      <div class="row-gap">
        <a class="btn btn-outline" href="/api/reports/monthly.md?clientId=${encodeURIComponent(client.id)}&month=${encodeURIComponent(month)}">Export Report (MD)</a>
        <button type="button" class="btn btn-primary" id="print-report-btn">Print / Save PDF</button>
      </div>
    </div>

    <section class="card">
      <h2>${esc(client.name)} &mdash; Monthly Summary (${esc(month)})</h2>
      <p>Status: <strong>${esc(client.status || 'Active')}</strong> &middot; Package: <strong>${pkg ? esc(pkg.name) : 'None'}</strong> &middot; Onboarding: <strong>${obDone}/${ob.length}</strong> &middot; Tracked Views: <strong>${totalViews.toLocaleString()}</strong></p>
      <div class="kpi-grid" style="margin-top:10px;">
        <div class="kpi-card"><div class="kpi-label">Promised</div><div class="kpi-val">${quota.promisedTotal}</div></div>
        <div class="kpi-card"><div class="kpi-label">Created</div><div class="kpi-val">${quota.created}</div></div>
        <div class="kpi-card"><div class="kpi-label">Approved</div><div class="kpi-val">${quota.approved}</div></div>
        <div class="kpi-card"><div class="kpi-label">Scheduled / Pub</div><div class="kpi-val">${quota.scheduled} / ${quota.published}</div></div>
      </div>
    </section>

    <div style="display:grid;gap:14px;">
      ${reviewable.map((item) => `
        <article class="card">
          <div class="row-between">
            <h3>${esc(item.title)}</h3>
            <span class="pill ${item.approvalStatus === 'Approved' ? 'pill-ok' : 'pill-warn'}">${esc(item.approvalStatus)}</span>
          </div>
          <p class="kanban-meta">${esc(item.platform)} &middot; ${esc(item.format)} &middot; Stage: ${esc(item.stage)} &middot; Revisions: ${item.revisionsUsed || 0}/${revLimit} ${(item.revisionsUsed || 0) >= revLimit ? '(Limit Reached)' : ''} ${item.dueDate ? `&middot; Due ${esc(item.dueDate)}` : ''}</p>
          <p><strong>Caption:</strong> ${esc(item.caption || 'None')}</p>
          ${canApprove ? `
            <div class="row-gap no-print" style="margin-top:8px;">
              <button type="button" class="btn btn-sm btn-primary" data-approve="${esc(item.id)}">Approve</button>
              <button type="button" class="btn btn-sm btn-outline" data-changes="${esc(item.id)}">Request Changes</button>
              <input type="text" placeholder="Client comment..." data-comment-input="${esc(item.id)}" style="width:220px;" />
              <button type="button" class="btn btn-sm btn-outline" data-comment-btn="${esc(item.id)}">Post Comment</button>
            </div>
          ` : '<p class="stage-note">Read-only Client Viewer access.</p>'}
          ${(item.comments || []).length ? `<ul class="comment-list" style="margin-top:8px;">${item.comments.map((c) => `<li><strong>${esc(c.author)}:</strong> ${esc(c.text)}</li>`).join('')}</ul>` : ''}
        </article>
      `).join('') || '<div class="card"><p>No items in Review, Approved, Scheduled, or Published yet.</p></div>'}
    </div>
  `;

  document.getElementById('print-report-btn')?.addEventListener('click', () => window.print());

  main.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/content/${encodeURIComponent(btn.dataset.approve)}`, {
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus: 'Approved', stage: 'Approved' })
      });
      await loadState();
      toast('Approved for scheduling.');
      renderView();
    });
  });

  main.querySelectorAll('[data-changes]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/content/${encodeURIComponent(btn.dataset.changes)}`, {
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus: 'Changes Requested', stage: 'Review' })
      });
      await loadState();
      toast('Requested changes.');
      renderView();
    });
  });

  main.querySelectorAll('[data-comment-btn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.commentBtn;
      const input = main.querySelector(`[data-comment-input="${CSS.escape(id)}"]`);
      if (!input?.value.trim()) return;
      await api(`/api/content/${encodeURIComponent(id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ author: 'Client Reviewer', text: input.value })
      });
      await loadState();
      toast('Comment added.');
      renderView();
    });
  });
}

// 10. SETTINGS & DATA TOOLS
function renderSettings(main) {
  main.innerHTML = `
    <h1>Settings &amp; Data Tools</h1>
    <div class="grid-2">
      <section class="card">
        <h2>Backup &amp; Restore</h2>
        <p>Export your entire local workspace (clients, research, pipeline, analytics, leads) as JSON or restore from a backup.</p>
        <div class="row-gap" style="margin-bottom:14px;">
          <a class="btn btn-primary" href="/api/export/state.json">Export All Data (JSON)</a>
          <button type="button" class="btn btn-danger" id="reset-demo-btn">Reset to Demo Data</button>
        </div>
        <form id="import-json-form" class="form-grid">
          <label class="full-span">Import Backup JSON File <input type="file" id="import-json-file" accept=".json,application/json" required /></label>
          <div class="full-span"><button type="submit" class="btn btn-outline">Restore JSON Backup</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Stage 2 Integration Readiness (No Secrets Stored)</h2>
        <ul>
          <li><strong>Authentication &amp; RBAC:</strong> Not active in Stage 1; local single-operator mode.</li>
          <li><strong>Database &amp; Object Storage:</strong> Local JSON + <code>data/uploads/</code> in Stage 1; ready for Postgres + S3/GCS in Stage 2.</li>
          <li><strong>YouTube Read-Only OAuth &amp; Social Publishing:</strong> Disabled in Stage 1.</li>
          <li><strong>Gemini BYOK &amp; Billing:</strong> Disabled in Stage 1; no API keys accepted or stored.</li>
        </ul>
      </section>
    </div>
  `;

  document.getElementById('reset-demo-btn').addEventListener('click', async () => {
    await api('/api/reset-demo', { method: 'POST' });
    await loadState();
    toast('Reset to labeled demo data.');
    renderView();
  });

  document.getElementById('import-json-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = document.getElementById('import-json-file').files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      await api('/api/import/state.json', { method: 'POST', body: JSON.stringify(parsed) });
      await loadState();
      toast('Restored workspace from JSON.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });
}

// BOOTSTRAP & GLOBAL EVENTS
async function init() {
  await refreshAuthStatus();
  await loadState();

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    await refreshAuthStatus();
    appState = null;
    showStudio('dashboard');
  });

  document.getElementById('enter-studio-btn').addEventListener('click', () => showStudio('dashboard'));
  document.getElementById('hero-open-studio').addEventListener('click', () => showStudio('dashboard'));
  document.getElementById('footer-open-studio').addEventListener('click', () => showStudio('dashboard'));
  document.getElementById('back-to-landing').addEventListener('click', (e) => { e.preventDefault(); showLanding(); });
  document.getElementById('topbar-landing-link').addEventListener('click', (e) => { e.preventDefault(); showLanding(); });

  document.getElementById('open-sidebar-btn').addEventListener('click', () => document.getElementById('sidebar').classList.add('open'));
  document.getElementById('close-sidebar-btn').addEventListener('click', () => document.getElementById('sidebar').classList.remove('open'));

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => showStudio(btn.dataset.view));
  });

  document.getElementById('active-client-select').addEventListener('change', async (e) => {
    await api(`/api/clients/${encodeURIComponent(e.target.value)}`, {
      method: 'PATCH',
      body: JSON.stringify({ setActiveOnly: true })
    });
    await loadState();
    renderView();
  });

  // Public Lead Form
  document.getElementById('lead-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById('lead-form-status');
    const fd = new FormData(e.target);
    try {
      await api('/api/leads', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      await loadState();
      e.target.reset();
      statusEl.textContent = 'Saved! View your submission in Operator Dashboard.';
    } catch (err) {
      statusEl.textContent = err.message;
      statusEl.style.color = '#b91c1c';
    }
  });

  // Content Modal Events
  const modal = document.getElementById('content-modal');
  document.getElementById('close-content-modal').addEventListener('click', () => modal.close());
  document.getElementById('modal-cancel-btn').addEventListener('click', () => modal.close());

  document.getElementById('content-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const id = fd.get('id');
    const payload = Object.fromEntries(fd.entries());
    delete payload.id;
    const chkInputs = [...document.querySelectorAll('#modal-production-checklist input[type="checkbox"]')];
    payload.productionChecklist = chkInputs.map((inp) => ({
      key: inp.dataset.key,
      label: inp.dataset.label,
      done: inp.checked
    }));
    for (const k of Object.keys(payload)) {
      if (k.startsWith('prod_chk_')) delete payload[k];
    }
    try {
      if (id) {
        await api(`/api/content/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast('Updated content item.');
      } else {
        await api('/api/content', { method: 'POST', body: JSON.stringify(payload) });
        toast('Created content item.');
      }
      await loadState();
      modal.close();
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('modal-delete-btn').addEventListener('click', async () => {
    const id = document.getElementById('content-modal-form').id.value;
    if (!id) return;
    await api(`/api/content/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadState();
    modal.close();
    toast('Deleted content item.');
    renderView();
  });

  document.getElementById('modal-add-comment-btn').addEventListener('click', async () => {
    const id = document.getElementById('content-modal-form').id.value;
    const inp = document.getElementById('modal-new-comment');
    if (!id || !inp.value.trim()) return;
    const res = await api(`/api/content/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ author: 'Operator', text: inp.value })
    });
    inp.value = '';
    await loadState();
    document.getElementById('modal-comments-list').innerHTML =
      res.item.comments.map((c) => `<li><strong>${esc(c.author)}:</strong> ${esc(c.text)}</li>`).join('');
  });

  // Route based on hash
  const hash = window.location.hash.replace('#', '');
  const validViews = ['dashboard', 'delivery', 'clients', 'packages', 'intake', 'prospects', 'proposals', 'research', 'studio', 'pipeline', 'schedule', 'media', 'analytics', 'review', 'sales-demo', 'integrations', 'users', 'settings'];
  if (hash.startsWith('invite=') || hash.startsWith('reset=') || validViews.includes(hash)) {
    showStudio(validViews.includes(hash) ? hash : 'dashboard');
  } else {
    showLanding();
  }
}

init();
