/**
 * Stage 2 frontend views: Delivery Ops, Packages & Quotas, Intake & Briefs,
 * Prospects & Sample Packs, and Proposals & Agreement Checklist.
 */

const CLIENT_STATUSES = ['Prospect', 'Onboarding', 'Active', 'Paused', 'Completed'];
const AGREEMENT_ITEMS = [
  { key: 'scope', label: 'Scope of services & included channels clearly defined' },
  { key: 'deliverables', label: 'Monthly deliverable counts by format documented' },
  { key: 'revisions', label: 'Included revision rounds & extra-round handling stated' },
  { key: 'approvals', label: 'Client approval contact and review turnaround window agreed' },
  { key: 'ownership', label: 'Content ownership & portfolio usage rights specified' },
  { key: 'responsibilities', label: 'Client raw-footage / asset delivery responsibilities noted' },
  { key: 'payment_terms', label: 'Optional payment schedule & invoicing terms confirmed' },
  { key: 'cancellation', label: 'Notice period & cancellation terms documented' },
  { key: 'account_access', label: 'Account access method confirmed (partner invite; no password sharing)' }
];

export function computeQuotaClient(client, pkg, contentItems, month) {
  const targetMonth = /^\d{4}-\d{2}$/.test(month || '') ? month : new Date().toISOString().slice(0, 7);
  const d = pkg?.deliverables || { shortVideos: 0, carousels: 0, thumbnails: 0, scripts: 0, captions: 0, staticPosts: 0 };
  const promisedPrimary = (d.shortVideos || 0) + (d.carousels || 0) + (d.thumbnails || 0) + (d.staticPosts || 0);
  const promisedTotal = promisedPrimary || (d.scripts || 0) + (d.captions || 0);
  const items = contentItems.filter((i) => i.clientId === client.id && (!i.dueDate || i.dueDate.startsWith(targetMonth)));
  const created = items.length;
  const approved = items.filter((i) => ['Approved', 'Scheduled', 'Published'].includes(i.stage) || i.approvalStatus === 'Approved').length;
  const scheduled = items.filter((i) => ['Scheduled', 'Published'].includes(i.stage)).length;
  const published = items.filter((i) => i.stage === 'Published').length;
  return {
    month: targetMonth,
    promisedTotal,
    created,
    approved,
    scheduled,
    published,
    remaining: Math.max(0, promisedTotal - created),
    overQuota: promisedTotal > 0 && created > promisedTotal,
    utilizationPct: promisedTotal > 0 ? Math.round((created / promisedTotal) * 100) : 0
  };
}

export function computeAgencyKpisClient(appState) {
  const today = new Date().toISOString().slice(0, 10);
  const refMs = Date.parse(today);
  const weekMs = refMs + 7 * 86400000;
  const month = today.slice(0, 7);
  const clients = (appState.clients || []).filter((c) => !c.archived);
  const prospects = (appState.prospects || []).filter((p) => p.status !== 'Converted');
  const items = appState.contentItems || [];
  let dueThisWeek = 0;
  let overdue = 0;
  for (const item of items) {
    if (item.stage === 'Published' || !item.dueDate) continue;
    const dMs = Date.parse(item.dueDate);
    if (dMs < refMs) overdue++;
    else if (dMs <= weekMs) dueThisWeek++;
  }
  const awaitingApproval = items.filter((i) => i.stage === 'Review' || i.approvalStatus === 'Pending').length;
  const revisionRequests = items.filter((i) => i.approvalStatus === 'Changes Requested' || (i.revisionsUsed || 0) > 0).length;
  let promisedSum = 0;
  let createdSum = 0;
  for (const c of clients) {
    const pkg = (appState.packages || []).find((p) => p.id === c.packageId);
    if (pkg) {
      const q = computeQuotaClient(c, pkg, items, month);
      promisedSum += q.promisedTotal;
      createdSum += q.created;
    }
  }
  return {
    prospectsCount: prospects.length,
    onboardingCount: clients.filter((c) => c.status === 'Onboarding').length,
    activeCount: clients.filter((c) => (c.status || 'Active') === 'Active').length,
    dueThisWeek,
    overdue,
    awaitingApproval,
    revisionRequests,
    packageUtilizationPct: promisedSum > 0 ? Math.round((createdSum / promisedSum) * 100) : 0
  };
}

// 1. DELIVERY OPS
export function renderDeliveryOps(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView } = ctx;
  const kpis = computeAgencyKpisClient(appState);
  const month = new Date().toISOString().slice(0, 7);
  const today = new Date().toISOString().slice(0, 10);
  const activeClients = appState.clients.filter((c) => !c.archived);

  main.innerHTML = `
    <h1>Agency Delivery Operations</h1>
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Prospects</div><div class="kpi-val">${kpis.prospectsCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Onboarding</div><div class="kpi-val">${kpis.onboardingCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Clients</div><div class="kpi-val">${kpis.activeCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">Package Utilization</div><div class="kpi-val">${kpis.packageUtilizationPct}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Due This Week</div><div class="kpi-val">${kpis.dueThisWeek}</div></div>
      <div class="kpi-card"><div class="kpi-label">Overdue Items</div><div class="kpi-val">${kpis.overdue}</div></div>
      <div class="kpi-card"><div class="kpi-label">Awaiting Approval</div><div class="kpi-val">${kpis.awaitingApproval}</div></div>
      <div class="kpi-card"><div class="kpi-label">Revision Requests</div><div class="kpi-val">${kpis.revisionRequests}</div></div>
    </div>

    <section class="card">
      <h2>Generate Monthly Content Plan (${esc(client.name)})</h2>
      <p class="stage-note">Distributes draft items across the selected month from the assigned package without overwriting existing items.</p>
      <div class="row-gap">
        <label style="flex-direction:row;align-items:center;">Month:
          <input type="month" id="plan-month-input" value="${esc(month)}" style="width:auto;" />
        </label>
        <button type="button" class="btn btn-outline" id="preview-plan-btn">Preview Plan Count</button>
        <button type="button" class="btn btn-primary hidden" id="confirm-plan-btn">Confirm &amp; Generate Drafts</button>
        <span id="plan-preview-msg" class="status-msg"></span>
      </div>
    </section>

    <section class="card">
      <h2>Monthly Delivery Board by Client</h2>
      ${activeClients.map((c) => {
        const pkg = (appState.packages || []).find((p) => p.id === c.packageId);
        const revLimit = pkg ? pkg.revisionRounds : 2;
        const cItems = appState.contentItems.filter((i) => i.clientId === c.id);
        return `
          <div style="margin-bottom:16px;">
            <h3>${esc(c.name)} <span class="pill">${esc(c.status || 'Active')}</span> <small>${pkg ? esc(pkg.name) : 'No package'}</small></h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Title</th><th>Due Date</th><th>Stage</th><th>Approval</th><th>Revisions</th><th>Owner</th></tr></thead>
                <tbody>
                  ${cItems.map((i) => {
                    const isOverdue = i.dueDate && i.dueDate < today && i.stage !== 'Published';
                    const isRisk = i.approvalStatus === 'Changes Requested' || (i.revisionsUsed || 0) >= revLimit;
                    return `
                      <tr class="${isOverdue ? 'row-overdue' : (isRisk ? 'row-at-risk' : '')}">
                        <td><strong>${esc(i.title)}</strong> ${isOverdue ? '<span class="pill pill-demo">Overdue</span>' : ''}</td>
                        <td>${esc(i.dueDate || 'Unscheduled')}</td>
                        <td>${esc(i.stage)}</td>
                        <td>${esc(i.approvalStatus)}</td>
                        <td>${i.revisionsUsed || 0} / ${revLimit} ${(i.revisionsUsed || 0) >= revLimit ? '<span class="pill pill-warn">Limit</span>' : ''}</td>
                        <td>${esc(i.owner)}</td>
                      </tr>
                    `;
                  }).join('') || '<tr><td colspan="6">No items yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }).join('')}
    </section>
  `;

  document.getElementById('preview-plan-btn').addEventListener('click', async () => {
    const m = document.getElementById('plan-month-input').value;
    try {
      const res = await api('/api/delivery/plan-preview', { method: 'POST', body: JSON.stringify({ clientId: client.id, month: m }) });
      const msg = document.getElementById('plan-preview-msg');
      const confirmBtn = document.getElementById('confirm-plan-btn');
      if (res.skippedReason) {
        msg.textContent = res.skippedReason;
        confirmBtn.classList.add('hidden');
      } else {
        msg.textContent = `Ready to create ${res.count} draft item(s) for ${res.month} (${res.existingCount} existing preserved).`;
        confirmBtn.classList.toggle('hidden', res.count === 0);
      }
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('confirm-plan-btn').addEventListener('click', async () => {
    const m = document.getElementById('plan-month-input').value;
    try {
      const res = await api('/api/delivery/plan-generate', { method: 'POST', body: JSON.stringify({ clientId: client.id, month: m }) });
      await loadState();
      toast(`Generated ${res.createdCount} monthly plan items.`);
      renderView();
    } catch (err) { toast(err.message, true); }
  });
}

// 2. PACKAGES & QUOTAS
export function renderPackages(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView } = ctx;
  const pkgs = appState.packages || [];
  const month = new Date().toISOString().slice(0, 7);
  const assignedPkg = pkgs.find((p) => p.id === client.packageId);
  const quota = computeQuotaClient(client, assignedPkg, appState.contentItems, month);

  main.innerHTML = `
    <h1>Service Packages &amp; Monthly Quotas</h1>
    <section class="card">
      <h2>Quota Tracker: ${esc(client.name)} (${esc(month)})</h2>
      <p>Assigned Package: <strong>${assignedPkg ? esc(assignedPkg.name) : 'None assigned'}</strong></p>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Promised</div><div class="kpi-val">${quota.promisedTotal}</div></div>
        <div class="kpi-card"><div class="kpi-label">Created</div><div class="kpi-val">${quota.created}</div></div>
        <div class="kpi-card"><div class="kpi-label">Approved</div><div class="kpi-val">${quota.approved}</div></div>
        <div class="kpi-card"><div class="kpi-label">Remaining</div><div class="kpi-val">${quota.remaining}</div></div>
      </div>
      ${quota.overQuota ? '<p class="pill pill-demo" style="margin-top:10px;">Over-quota warning: created items exceed monthly package total.</p>' : ''}
    </section>

    <div class="grid-2">
      <section class="card">
        <h2>Create Package Template</h2>
        <form id="new-package-form" class="form-grid">
          <label class="full-span">Package Name * <input type="text" name="name" required placeholder="Custom Retainer" /></label>
          <label>Short Videos <input type="number" name="shortVideos" min="0" value="6" /></label>
          <label>Carousels <input type="number" name="carousels" min="0" value="4" /></label>
          <label>Thumbnails <input type="number" name="thumbnails" min="0" value="4" /></label>
          <label>Scripts <input type="number" name="scripts" min="0" value="6" /></label>
          <label>Captions <input type="number" name="captions" min="0" value="10" /></label>
          <label>Static Posts <input type="number" name="staticPosts" min="0" value="2" /></label>
          <label>Revision Rounds <input type="number" name="revisionRounds" min="0" value="2" /></label>
          <label>Turnaround Days <input type="number" name="turnaroundDays" min="1" value="3" /></label>
          <label>Reporting Cadence <input type="text" name="reportingCadence" value="Monthly" /></label>
          <label>Platforms (comma-separated) <input type="text" name="platforms" value="Instagram, LinkedIn" /></label>
          <label>Optional Price (leave blank if custom) <input type="text" name="price" placeholder="" /></label>
          <label>Optional Currency <input type="text" name="currency" placeholder="" /></label>
          <label class="full-span">Notes <input type="text" name="notes" placeholder="Editable package notes" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save Package</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Package Templates (${pkgs.length})</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Package</th><th>Monthly Mix</th><th>Revisions</th><th>Actions</th></tr></thead>
            <tbody>
              ${pkgs.map((p) => `
                <tr>
                  <td><strong>${esc(p.name)}</strong> ${p.archived ? '<span class="pill">Archived</span>' : ''}<br><small>${esc(p.reportingCadence)} &middot; ${p.turnaroundDays}d turnaround</small></td>
                  <td>${p.deliverables.shortVideos}v / ${p.deliverables.carousels}c / ${p.deliverables.thumbnails}t / ${p.deliverables.staticPosts}s</td>
                  <td>${p.revisionRounds}</td>
                  <td class="row-gap">
                    ${!p.archived ? `<button type="button" class="btn btn-sm btn-outline" data-assign-pkg="${esc(p.id)}">Assign to Active Client</button>` : ''}
                    <button type="button" class="btn btn-sm btn-outline" data-arch-pkg="${esc(p.id)}">${p.archived ? 'Restore' : 'Archive'}</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  document.getElementById('new-package-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/packages', {
        method: 'POST',
        body: JSON.stringify({
          name: fd.get('name'),
          deliverables: {
            shortVideos: fd.get('shortVideos'),
            carousels: fd.get('carousels'),
            thumbnails: fd.get('thumbnails'),
            scripts: fd.get('scripts'),
            captions: fd.get('captions'),
            staticPosts: fd.get('staticPosts')
          },
          revisionRounds: fd.get('revisionRounds'),
          turnaroundDays: fd.get('turnaroundDays'),
          reportingCadence: fd.get('reportingCadence'),
          platforms: fd.get('platforms'),
          price: fd.get('price'),
          currency: fd.get('currency'),
          notes: fd.get('notes')
        })
      });
      await loadState();
      toast('Package created.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  main.querySelectorAll('[data-assign-pkg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ packageId: btn.dataset.assignPkg })
      });
      await loadState();
      toast('Assigned package to active client.');
      renderView();
    });
  });

  main.querySelectorAll('[data-arch-pkg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/packages/${encodeURIComponent(btn.dataset.archPkg)}/archive`, { method: 'POST' });
      await loadState();
      toast('Updated package archive state.');
      renderView();
    });
  });
}

// 3. RAW CONTENT INTAKE & CLIP BRIEFS
export function renderIntakeAndBriefs(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView, PLATFORMS, FORMATS } = ctx;
  const intakes = (appState.intakes || []).filter((i) => i.clientId === client.id);
  const briefs = (appState.briefs || []).filter((b) => b.clientId === client.id);

  main.innerHTML = `
    <h1>Raw Content Intake &amp; Clip Briefs</h1>
    <p class="stage-note">Local transcript-to-brief helper splits pasted paragraphs into manual clip briefs. No AI or video editing runs in Stage 2.</p>

    <div class="grid-2">
      <section class="card">
        <h2>Log Raw Content Intake</h2>
        <form id="intake-form" class="form-grid">
          <label class="full-span">Intake Title * <input type="text" name="title" required placeholder="Founder Podcast Ep 12" /></label>
          <label>Source Type
            <select name="sourceType">
              <option>Long-Form Video</option><option>Podcast / Audio</option><option>Webinar</option><option>Client Voice Note</option><option>External Link</option>
            </select>
          </label>
          <label>Priority
            <select name="priority"><option>Normal</option><option>High</option><option>Urgent</option><option>Low</option></select>
          </label>
          <label>Target Platforms <input type="text" name="platforms" value="Instagram, YouTube Shorts" /></label>
          <label>Due Date <input type="date" name="dueDate" /></label>
          <label class="full-span">External Source Link <input type="text" name="sourceUrl" placeholder="Optional reference link" /></label>
          <label class="full-span">Transcript / Raw Notes (paste paragraphs)
            <textarea name="transcript" rows="4" placeholder="Paste transcript paragraphs here..."></textarea>
          </label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save Intake</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Create Clip / Content Brief Manually</h2>
        <form id="brief-form" class="form-grid">
          <label class="full-span">Brief Title * <input type="text" name="title" required placeholder="Opening Hook Clip" /></label>
          <label>Linked Intake
            <select name="intakeId">
              <option value="">Standalone Brief</option>
              ${intakes.map((i) => `<option value="${esc(i.id)}">${esc(i.title)}</option>`).join('')}
            </select>
          </label>
          <label>Platform <select name="platform">${PLATFORMS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
          <label>Format <select name="format">${FORMATS.map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
          <label>Due Date <input type="date" name="dueDate" /></label>
          <label>Start Timestamp <input type="text" name="startTime" value="00:00" /></label>
          <label>End Timestamp <input type="text" name="endTime" value="00:45" /></label>
          <label class="full-span">Hook <input type="text" name="hook" placeholder="Stop doing this..." /></label>
          <label>On-Screen Text <input type="text" name="onScreenText" placeholder="3-STEP FIX" /></label>
          <label>Thumbnail Text <input type="text" name="thumbnailText" placeholder="STOP THIS" /></label>
          <label class="full-span">Script Excerpt <textarea name="scriptExcerpt" rows="2"></textarea></label>
          <label class="full-span">B-Roll / Visual &amp; Editor Notes <input type="text" name="editorNotes" placeholder="Cutaway every 4s" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save Clip Brief</button></div>
        </form>
      </section>
    </div>

    <section class="card">
      <h2>Intakes (${intakes.length})</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Type</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${intakes.map((i) => `
              <tr>
                <td><strong>${esc(i.title)}</strong><br><small>${esc((i.platforms || []).join(', '))}</small></td>
                <td>${esc(i.sourceType)}</td>
                <td>${esc(i.priority)}</td>
                <td>${esc(i.status)}</td>
                <td><button type="button" class="btn btn-sm btn-outline" data-propose-briefs="${esc(i.id)}">Propose Briefs from Transcript</button></td>
              </tr>
            `).join('') || '<tr><td colspan="5">No intakes logged yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>Clip &amp; Content Briefs (${briefs.length})</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Brief</th><th>Timestamps</th><th>Platform / Format</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${briefs.map((b) => `
              <tr>
                <td><strong>${esc(b.title)}</strong><br><small>Hook: ${esc(b.hook)}</small></td>
                <td>${esc(b.startTime)} &ndash; ${esc(b.endTime)}</td>
                <td>${esc(b.platform)} &middot; ${esc(b.format)}</td>
                <td>${esc(b.status)}</td>
                <td>
                  ${b.convertedToItemId
                    ? '<span class="pill pill-ok">In Pipeline</span>'
                    : `<button type="button" class="btn btn-sm btn-primary" data-convert-brief="${esc(b.id)}">Convert to Pipeline</button>`}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5">No clip briefs yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('intake-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/intakes', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      await loadState();
      toast('Intake saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  document.getElementById('brief-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/briefs', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      await loadState();
      toast('Clip brief saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  main.querySelectorAll('[data-propose-briefs]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await api(`/api/intakes/${encodeURIComponent(btn.dataset.proposeBriefs)}/propose-briefs`, { method: 'POST' });
      await loadState();
      toast(`Proposed ${res.briefs.length} brief(s) locally from transcript.`);
      renderView();
    });
  });

  main.querySelectorAll('[data-convert-brief]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/briefs/${encodeURIComponent(btn.dataset.convertBrief)}/convert`, { method: 'POST' });
      await loadState();
      toast('Converted brief to Pipeline item.');
      renderView();
    });
  });
}

// 4. PROSPECTS & SAMPLE PACKS
export function renderProspects(main, ctx) {
  const { appState, esc, api, loadState, toast, renderView } = ctx;
  const prospects = appState.prospects || [];
  const selectedId = ctx._selectedProspectId || prospects[0]?.id || '';
  const selected = prospects.find((p) => p.id === selectedId) || null;

  main.innerHTML = `
    <h1>Prospects &amp; Sample-Pack Generator</h1>
    <p class="stage-note">Local template sample packs (5 hooks, 3 scripts, 1 carousel, 3 thumbnails, 7-day calendar, 1 outreach draft). Export Markdown/HTML only—never sends externally.</p>

    <div class="grid-2">
      <section class="card">
        <h2>Add Prospect</h2>
        <form id="prospect-form" class="form-grid">
          <label class="full-span">Business Name * <input type="text" name="business" required placeholder="Oakridge Wellness" /></label>
          <label>Niche <input type="text" name="niche" placeholder="Physical Therapy" /></label>
          <label>Location <input type="text" name="location" placeholder="Austin, TX" /></label>
          <label class="full-span">Website / Social Links <input type="text" name="links" placeholder="https://example.test" /></label>
          <label class="full-span">Core Offer <input type="text" name="offer" placeholder="8-week mobility program" /></label>
          <label class="full-span">Target Audience <input type="text" name="audience" placeholder="Active adults 30-55" /></label>
          <label class="full-span">Goal <input type="text" name="goal" placeholder="Book 15 consults/month" /></label>
          <label class="full-span">Current-Content Observations <input type="text" name="observations" placeholder="Good clinic photos, no short-form video hooks" /></label>
          <div class="full-span"><button type="submit" class="btn btn-primary">Save Prospect</button></div>
        </form>
      </section>

      <section class="card">
        <h2>Prospect List (${prospects.length})</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Business</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${prospects.map((p) => `
                <tr>
                  <td><strong>${esc(p.business)}</strong><br><small>${esc(p.niche)}</small></td>
                  <td><span class="pill">${esc(p.status)}</span></td>
                  <td class="row-gap">
                    <button type="button" class="btn btn-sm btn-outline" data-select-pros="${esc(p.id)}">Open</button>
                    <button type="button" class="btn btn-sm btn-primary" data-gen-pack="${esc(p.id)}">Generate Pack</button>
                    ${!p.convertedClientId ? `<button type="button" class="btn btn-sm btn-outline" data-conv-pros="${esc(p.id)}">Convert to Client</button>` : '<span class="pill pill-ok">Converted</span>'}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="3">No prospects yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>

    ${selected ? `
      <section class="card">
        <div class="row-between">
          <h2>Sample Pack: ${esc(selected.business)}</h2>
          <div class="row-gap">
            <a class="btn btn-sm btn-outline" href="/api/prospects/${encodeURIComponent(selected.id)}/export.md">Export Markdown</a>
            <a class="btn btn-sm btn-outline" href="/api/prospects/${encodeURIComponent(selected.id)}/export.html" target="_blank">Printable HTML</a>
          </div>
        </div>
        ${selected.samplePack ? `
          <form id="edit-sample-pack-form" class="form-grid" style="margin-top:12px;">
            <label class="full-span">5 Hooks (one per line)
              <textarea name="hooks" rows="5">${esc((selected.samplePack.hooks || []).join('\n'))}</textarea>
            </label>
            <label class="full-span">Outreach Message Draft (Manual Send Only)
              <textarea name="outreachDraft" rows="3">${esc(selected.samplePack.outreachDraft || '')}</textarea>
            </label>
            <label class="full-span">Carousel Outline (one slide per line)
              <textarea name="carouselOutline" rows="4">${esc((selected.samplePack.carouselOutline || []).join('\n'))}</textarea>
            </label>
            <div class="full-span"><button type="submit" class="btn btn-primary">Save Sample Pack Edits</button></div>
          </form>
        ` : '<p>Click "Generate Pack" above to create an editable local sample pack.</p>'}
      </section>
    ` : ''}
  `;

  document.getElementById('prospect-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/prospects', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      ctx._selectedProspectId = res.prospect.id;
      await loadState();
      toast('Prospect added.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });

  main.querySelectorAll('[data-select-pros]').forEach((b) => {
    b.addEventListener('click', () => { ctx._selectedProspectId = b.dataset.selectPros; renderView(); });
  });

  main.querySelectorAll('[data-gen-pack]').forEach((b) => {
    b.addEventListener('click', async () => {
      await api(`/api/prospects/${encodeURIComponent(b.dataset.genPack)}/sample-pack`, { method: 'POST', body: JSON.stringify({}) });
      ctx._selectedProspectId = b.dataset.genPack;
      await loadState();
      toast('Generated local sample pack.');
      renderView();
    });
  });

  main.querySelectorAll('[data-conv-pros]').forEach((b) => {
    b.addEventListener('click', async () => {
      await api(`/api/prospects/${encodeURIComponent(b.dataset.convPros)}/convert`, { method: 'POST' });
      await loadState();
      toast('Converted prospect to Onboarding Client (sample pack preserved).');
      renderView();
    });
  });

  document.getElementById('edit-sample-pack-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const updated = {
      ...selected.samplePack,
      hooks: String(fd.get('hooks') || '').split('\n').map((s) => s.trim()).filter(Boolean),
      carouselOutline: String(fd.get('carouselOutline') || '').split('\n').map((s) => s.trim()).filter(Boolean),
      outreachDraft: String(fd.get('outreachDraft') || '')
    };
    await api(`/api/prospects/${encodeURIComponent(selected.id)}/sample-pack`, {
      method: 'POST',
      body: JSON.stringify({ samplePack: updated })
    });
    await loadState();
    toast('Saved sample pack edits.');
    renderView();
  });
}

// 5. PROPOSALS & AGREEMENT CHECKLIST
export function renderProposals(main, ctx) {
  const { appState, client, esc, api, loadState, toast, renderView } = ctx;
  const pkgs = (appState.packages || []).filter((p) => !p.archived);
  const proposals = appState.proposals || [];
  const targets = [
    ...appState.clients.filter((c) => !c.archived).map((c) => ({ type: 'client', id: c.id, name: c.name })),
    ...(appState.prospects || []).map((p) => ({ type: 'prospect', id: p.id, name: `${p.business} (Prospect)` }))
  ];

  main.innerHTML = `
    <h1>Proposals &amp; Agreement-Readiness Checklist</h1>
    <p class="stage-note">Operational checklist only &mdash; not legal advice. No invented results, testimonials, or guarantees.</p>

    <section class="card">
      <h2>Build Proposal</h2>
      <form id="proposal-form" class="form-grid">
        <label class="full-span">Proposal Title * <input type="text" name="title" required value="Monthly Content Production Proposal — ${esc(client.name)}" /></label>
        <label>Client / Prospect
          <select name="targetKey">
            ${targets.map((t) => `<option value="${esc(t.type)}:${esc(t.id)}:${esc(t.name)}">${esc(t.name)}</option>`).join('')}
          </select>
        </label>
        <label>Package
          <select name="packageId">
            ${pkgs.map((p) => `<option value="${esc(p.id)}" ${p.id === client.packageId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
        </label>
        <label>Start Date <input type="date" name="startDate" /></label>
        <label>Revision Rounds <input type="number" name="revisionRounds" min="0" value="2" /></label>
        <label>Optional Price <input type="text" name="price" placeholder="Leave blank if TBD" /></label>
        <label>Payment Terms <input type="text" name="paymentTerms" placeholder="e.g. Monthly in advance" /></label>
        <label class="full-span">Scope <textarea name="scope" rows="2">End-to-end research, scripting, design, review, and scheduling support.</textarea></label>
        <label class="full-span">Deliverables Summary <textarea name="deliverablesSummary" rows="2">Per selected package monthly deliverable counts.</textarea></label>
        <label class="full-span">Timeline &amp; Approvals <input type="text" name="timeline" value="Weekly production batch with 48h client review window." /></label>
        <div class="full-span">
          <strong>Agreement-Readiness Checklist (Operational Only &mdash; Not Legal Advice)</strong>
          <div class="checklist-grid" style="margin-top:8px;">
            ${AGREEMENT_ITEMS.map((a) => `
              <label class="checklist-item">
                <input type="checkbox" name="chk_${esc(a.key)}" checked />
                <span>${esc(a.label)}</span>
              </label>
            `).join('')}
          </div>
        </div>
        <div class="full-span"><button type="submit" class="btn btn-primary">Save Proposal</button></div>
      </form>
    </section>

    <section class="card">
      <h2>Saved Proposals (${proposals.length})</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Target</th><th>Package</th><th>Exports</th></tr></thead>
          <tbody>
            ${proposals.map((p) => `
              <tr>
                <td><strong>${esc(p.title)}</strong></td>
                <td>${esc(p.targetName)}</td>
                <td>${esc(p.packageName)}</td>
                <td class="row-gap">
                  <a class="btn btn-sm btn-outline" href="/api/proposals/${encodeURIComponent(p.id)}/export.md">Markdown</a>
                  <a class="btn btn-sm btn-outline" href="/api/proposals/${encodeURIComponent(p.id)}/export.html" target="_blank">Printable HTML</a>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="4">No proposals saved yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('proposal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const [targetType, targetId, ...restName] = String(fd.get('targetKey') || '').split(':');
    const targetName = restName.join(':');
    const pkgId = fd.get('packageId');
    const pkg = pkgs.find((p) => p.id === pkgId);
    const agreementChecklist = {};
    for (const a of AGREEMENT_ITEMS) {
      agreementChecklist[a.key] = fd.get(`chk_${a.key}`) === 'on';
    }
    try {
      await api('/api/proposals', {
        method: 'POST',
        body: JSON.stringify({
          title: fd.get('title'),
          targetType,
          targetId,
          targetName,
          packageId: pkgId,
          packageName: pkg?.name || 'Custom',
          startDate: fd.get('startDate'),
          revisionRounds: fd.get('revisionRounds'),
          price: fd.get('price'),
          paymentTerms: fd.get('paymentTerms'),
          scope: fd.get('scope'),
          deliverablesSummary: fd.get('deliverablesSummary'),
          timeline: fd.get('timeline'),
          agreementChecklist
        })
      });
      await loadState();
      toast('Proposal saved.');
      renderView();
    } catch (err) { toast(err.message, true); }
  });
}
