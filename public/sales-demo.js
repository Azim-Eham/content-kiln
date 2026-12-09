/**
 * Owner/Admin-only Sales Demo Center UI.
 */

export const SALES_DOCS = [
  { id: 'readme', title: 'Package Index & Guardrails', path: '/docs/sales-demo/README.md' },
  { id: '01', title: '01. Offer One-Pager', path: '/docs/sales-demo/01-offer-one-pager.md' },
  { id: '02', title: '02. Demo Scripts (60s / 5m / 10m)', path: '/docs/sales-demo/02-demo-scripts.md' },
  { id: '03', title: '03. Discovery & Content Audit', path: '/docs/sales-demo/03-discovery-and-audit.md' },
  { id: '04', title: '04. Sample Pack Template [Demo]', path: '/docs/sales-demo/04-sample-pack-template.md' },
  { id: '05', title: '05. Outreach Templates', path: '/docs/sales-demo/05-outreach-templates.md' },
  { id: '06', title: '06. Proposal & Pricing Worksheet', path: '/docs/sales-demo/06-proposal-and-pricing-worksheet.md' },
  { id: '07', title: '07. Objections & FAQ', path: '/docs/sales-demo/07-objections-and-faq.md' },
  { id: '08', title: '08. Onboarding & Delivery SOP', path: '/docs/sales-demo/08-onboarding-and-delivery-sop.md' },
  { id: '09', title: '09. Sample Client Report [Demo]', path: '/docs/sales-demo/09-sample-client-report.md' },
  { id: '10', title: '10. Demo-Day Checklist', path: '/docs/sales-demo/10-demo-day-checklist.md' }
];

export const COPY_SNIPPETS = [
  {
    key: 'opener',
    label: 'Copy 60s Demo Opener',
    text: "Most businesses don't fail at content because they lack ideas—they fail because production is scattered. We run a done-for-you weekly content workflow inside ContentKiln Studio: we research outlier hooks in your niche, draft scripts and carousels in your brand kit, send everything to a single Client Review screen for your sign-off, and deliver a monthly report showing what was promised vs. shipped. Want to see how a single week looks for a sample business?"
  },
  {
    key: 'discovery',
    label: 'Copy Discovery Questions',
    text: "1. What is the main product/service you want content to drive this quarter?\n2. What question do buyers ask on almost every sales call?\n3. What have you tried posting in the last 90 days, and why did it slow down?\n4. Do you have raw clips, photos, or recordings we can repurpose?\n5. Who has final approval authority?"
  },
  {
    key: 'cold_email',
    label: 'Copy Cold Email Draft',
    text: "Hi [Name],\nI was looking at [Business]'s [Platform] page and noticed [Specific Observation]. We run a done-for-you weekly content workflow so your team gets researched hooks, scripts, carousels, and one clean approval link without managing production yourselves. Would you be open to seeing a free 7-day sample content pack I put together for [Offer]? Totally fine if now isn't the right time."
  },
  {
    key: 'followup1',
    label: 'Copy Follow-Up 1',
    text: "Hi [Name], quick follow-up—while looking at [Competitor/Niche], I noticed [New Observation] is getting strong saves right now. I added two extra hook ideas for [Business] to that sample pack. Still okay to send the link over?"
  }
];

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return ok;
}

export async function renderSalesDemoCenter(main, ctx) {
  const { appState, esc, api, loadState, toast, renderView, showStudio, showLanding } = ctx;
  const res = await api('/api/sales-demo');
  const sd = res.salesDemo;
  const checklist = sd.checklist || [];
  const doneCount = checklist.filter((c) => c.done).length;
  const pct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;
  const offer = sd.offerDraft || {};
  const demoClient = (appState.clients || []).find((c) => c.isDemo) || appState.clients?.[0];

  main.innerHTML = `
    <div class="row-between no-print">
      <div>
        <h1>Sales Demo Center (Owner / Admin)</h1>
        <p class="stage-note">Done-for-you service sales kit. Working brand assets (domain/trademark not verified). All demo data is clearly labeled [Demo].</p>
      </div>
      <img src="/docs/sales-demo/assets/contentkiln-wordmark.svg" alt="ContentKiln Studio working wordmark" height="40" />
    </div>

    <div class="grid-2 no-print">
      <section class="card">
        <div class="row-between">
          <h2>Guided Demo Checklist</h2>
          <div class="row-gap">
            <strong>${doneCount}/${checklist.length} (${pct}%)</strong>
            <button type="button" class="btn btn-sm btn-outline" id="sales-reset-chk">Reset</button>
          </div>
        </div>
        <div class="progress-bar" style="margin:8px 0 12px;"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div style="display:grid;gap:8px;">
          ${checklist.map((step) => `
            <div class="row-between">
              <label class="checklist-item">
                <input type="checkbox" class="sales-chk" data-key="${esc(step.key)}" ${step.done ? 'checked' : ''} />
                <span>${esc(step.label)}</span>
              </label>
              <button type="button" class="btn btn-sm btn-outline" data-deep-link="${esc(step.targetView)}">Open</button>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <h2>Fictional [Demo] Scenario Summary</h2>
        ${demoClient ? `
          <p><strong>Sample Client:</strong> ${esc(demoClient.name)} (${esc(demoClient.brandKit?.industry)})</p>
          <p><strong>Offer:</strong> ${esc(demoClient.brandKit?.offer)}</p>
          <p><strong>Tracked Demo Items:</strong> ${(appState.contentItems || []).filter((i) => i.clientId === demoClient.id).length} pipeline items &middot; ${(appState.research || []).filter((r) => r.clientId === demoClient.id).length} research outliers</p>
        ` : '<p>No demo client loaded.</p>'}
        <img src="/docs/sales-demo/assets/workflow-card.svg" alt="ContentKiln Studio workflow diagram" style="width:100%;height:auto;border-radius:8px;margin-top:8px;" />
      </section>
    </div>

    <section class="card no-print">
      <h2>Editable Offer &amp; Pricing Fields (Default Blank — Set Your Own)</h2>
      <p class="stage-note">Stored locally only. Never prefilled with invented prices.</p>
      <form id="sales-offer-form" class="form-grid">
        <label>Package Name <input type="text" name="packageName" value="${esc(offer.packageName || '')}" placeholder="Leave blank until defined" /></label>
        <label>Deliverables Summary <input type="text" name="deliverables" value="${esc(offer.deliverables || '')}" placeholder="e.g. 8 videos, 4 carousels" /></label>
        <label>Monthly Price <input type="text" name="price" value="${esc(offer.price || '')}" placeholder="Blank by default" /></label>
        <label>Currency <input type="text" name="currency" value="${esc(offer.currency || '')}" placeholder="USD / BDT / etc." /></label>
        <label>Deposit Terms <input type="text" name="deposit" value="${esc(offer.deposit || '')}" placeholder="Blank by default" /></label>
        <label>Timeline <input type="text" name="timeline" value="${esc(offer.timeline || '')}" placeholder="e.g. Weekly batch" /></label>
        <label>Revision Limit <input type="text" name="revisionLimit" value="${esc(offer.revisionLimit || '')}" placeholder="e.g. 2 rounds" /></label>
        <label>Call Notes <input type="text" name="notes" value="${esc(sd.notes || '')}" placeholder="Discovery notes..." /></label>
        <div class="full-span"><button type="submit" class="btn btn-primary">Save Offer Fields</button></div>
      </form>
    </section>

    <div class="grid-2 no-print">
      <section class="card">
        <h2>Copy-to-Clipboard Snippets</h2>
        <div class="row-gap">
          ${COPY_SNIPPETS.map((s) => `<button type="button" class="btn btn-sm btn-outline" data-copy-key="${esc(s.key)}">${esc(s.label)}</button>`).join('')}
        </div>
        <p id="copy-feedback" class="status-msg" role="status" aria-live="polite" style="margin-top:8px;"></p>
      </section>

      <section class="card">
        <h2>Printable Sales Views</h2>
        <div class="row-gap">
          <button type="button" class="btn btn-sm btn-outline" data-print-view="onepager">Printable One-Pager</button>
          <button type="button" class="btn btn-sm btn-outline" data-print-view="samplepack">Printable Sample Pack [Demo]</button>
          <button type="button" class="btn btn-sm btn-outline" data-print-view="proposal">Printable Proposal Worksheet</button>
          <button type="button" class="btn btn-sm btn-outline" data-print-view="report">Printable Sample Report [Demo]</button>
          <button type="button" class="btn btn-sm btn-primary" id="trigger-sales-print">Print Selected</button>
        </div>
      </section>
    </div>

    <section id="sales-print-area" class="card">
      <h2>Printable Preview: Offer One-Pager</h2>
      <p><strong>Service:</strong> Done-for-you content research, scripting, design, review, and reporting.</p>
      <ul>
        <li><strong>Package:</strong> ${esc(offer.packageName || '[Not set]')}</li>
        <li><strong>Deliverables:</strong> ${esc(offer.deliverables || '[Not set]')}</li>
        <li><strong>Investment:</strong> ${esc(offer.price ? `${offer.price} ${offer.currency}` : '[Not set]')} (Deposit: ${esc(offer.deposit || '[Not set]')})</li>
        <li><strong>Timeline &amp; Revisions:</strong> ${esc(offer.timeline || '[Not set]')} &middot; Revisions: ${esc(offer.revisionLimit || '[Not set]')}</li>
      </ul>
    </section>

    <section class="card no-print">
      <h2>Sales Demo Documents (Owner / Admin Only)</h2>
      <div class="grid-3">
        ${SALES_DOCS.map((d) => `
          <a class="card" href="${esc(d.path)}" target="_blank" style="text-decoration:none;color:inherit;">
            <strong>${esc(d.title)}</strong><br><small>Open Markdown</small>
          </a>
        `).join('')}
      </div>
    </section>
  `;

  main.querySelectorAll('.sales-chk').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const next = checklist.map((s) => (s.key === cb.dataset.key ? { ...s, done: cb.checked } : s));
      await api('/api/sales-demo', { method: 'PATCH', body: JSON.stringify({ checklist: next }) });
      await loadState();
      renderView();
    });
  });

  document.getElementById('sales-reset-chk').addEventListener('click', async () => {
    const next = checklist.map((s) => ({ ...s, done: false }));
    await api('/api/sales-demo', { method: 'PATCH', body: JSON.stringify({ checklist: next }) });
    await loadState();
    toast('Checklist reset.');
    renderView();
  });

  main.querySelectorAll('[data-deep-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.deepLink === 'landing') showLanding();
      else showStudio(btn.dataset.deepLink);
    });
  });

  document.getElementById('sales-offer-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api('/api/sales-demo', {
      method: 'PATCH',
      body: JSON.stringify({
        offerDraft: {
          packageName: fd.get('packageName'),
          deliverables: fd.get('deliverables'),
          price: fd.get('price'),
          currency: fd.get('currency'),
          deposit: fd.get('deposit'),
          timeline: fd.get('timeline'),
          revisionLimit: fd.get('revisionLimit')
        },
        notes: fd.get('notes')
      })
    });
    await loadState();
    toast('Saved offer & pricing fields.');
    renderView();
  });

  main.querySelectorAll('[data-copy-key]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const snip = COPY_SNIPPETS.find((s) => s.key === btn.dataset.copyKey);
      if (!snip) return;
      await copyTextSafe(snip.text);
      document.getElementById('copy-feedback').textContent = `Copied: ${snip.label}`;
      toast('Copied to clipboard.');
    });
  });

  main.querySelectorAll('[data-print-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const area = document.getElementById('sales-print-area');
      const v = btn.dataset.printView;
      if (v === 'samplepack') {
        area.innerHTML = `<h2>Printable Sample Pack [Demo] — Northwind Coffee Roasters [Demo]</h2><p><strong>5 Hooks:</strong> 3-second grind fix; Stop freezing beans in glass; Wholesale reorder mistakes; Water temp myth; 48h post-roast notes.</p><p><strong>7-Day Calendar:</strong> Mon Short Video, Tue Carousel, Wed Static, Thu Short Video, Fri Text Post, Sat Short Video, Sun Q&amp;A.</p>`;
      } else if (v === 'proposal') {
        area.innerHTML = `<h2>Printable Proposal Worksheet</h2><p><strong>Package:</strong> ${esc(offer.packageName || '[Blank]')} &middot; <strong>Deliverables:</strong> ${esc(offer.deliverables || '[Blank]')} &middot; <strong>Price:</strong> ${esc(offer.price || '[Blank]')} ${esc(offer.currency || '')} &middot; <strong>Deposit:</strong> ${esc(offer.deposit || '[Blank]')}</p><p><em>Operational proposal worksheet only—not legal advice.</em></p>`;
      } else if (v === 'report') {
        area.innerHTML = `<h2>Printable Sample Monthly Report [Demo]</h2><p><strong>Client:</strong> Northwind Coffee Roasters [Demo] &middot; <strong>Onboarding:</strong> 7/7 (100%) &middot; <strong>Manual Analytics:</strong> Sample placeholder numbers only.</p>`;
      } else {
        area.innerHTML = `<h2>Printable Preview: Offer One-Pager</h2><p><strong>Package:</strong> ${esc(offer.packageName || '[Not set]')} &middot; <strong>Deliverables:</strong> ${esc(offer.deliverables || '[Not set]')} &middot; <strong>Investment:</strong> ${esc(offer.price || '[Not set]')} ${esc(offer.currency || '')}</p>`;
      }
      toast(`Loaded ${btn.textContent}.`);
    });
  });

  document.getElementById('trigger-sales-print').addEventListener('click', () => window.print());
}
