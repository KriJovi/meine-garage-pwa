import { icon } from './icons.js';
import { buildShopLinks, escapeHtml, formatDateDE, formatEuro, formatKm } from './format.js';
import { evaluateMaintenanceItem } from './maintenance.js';
import { createId, updateState } from './store.js';
import { openCompleteMaintenanceModal, showToast } from './uiOverlays.js';

export function getMaintenanceHeader(state, activeId) {
  const item = state.maintenanceItems.find((i) => i.id === activeId) || state.maintenanceItems[0];
  const ev = evaluateMaintenanceItem(item, state.vehicle.mileageKm);

  return `
    <div class="header-left">
      <a href="#garage" class="btn-icon" aria-label="Zurück zum Dashboard">
        ${icon('back', 'icon-md')}
      </a>
      <div class="header-titles">
        <span class="headline-sm header-title">${escapeHtml(item.title)}</span>
        <span class="header-subtitle">BMW E46 320Ci · ${escapeHtml(state.vehicle.engineCode)}</span>
      </div>
    </div>
    <span class="badge status-${ev.status}" role="status">
      <span class="badge-dot" aria-hidden="true"></span>
      <span>${escapeHtml(ev.badgeText)}</span>
    </span>
  `;
}

export function renderMaintenanceView(main, footer, state, activeId, { navigate }) {
  const item = state.maintenanceItems.find((i) => i.id === activeId) || state.maintenanceItems[0];
  const ev = evaluateMaintenanceItem(item, state.vehicle.mileageKm);
  const completedSet = new Set(item.completedSteps || []);
  const partsTotal = item.parts.reduce((sum, p) => sum + (Number(p.price) || 0), 0);

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Switcher für alle Wartungsarbeiten -->
      <div class="chip-row" role="tablist" aria-label="Wartungspunkt wählen">
        ${state.maintenanceItems.map((m) => {
          const mev = evaluateMaintenanceItem(m, state.vehicle.mileageKm);
          const isActive = m.id === item.id;
          return `
            <button type="button" class="chip chip-solid" role="tab" aria-selected="${isActive}" aria-pressed="${isActive}" data-switch-maint="${escapeHtml(m.id)}">
              <span class="badge-dot" style="background:${mev.status === 'due' ? 'var(--status-due)' : mev.status === 'warn' ? 'var(--status-warn)' : 'var(--status-ok)'}" aria-hidden="true"></span>
              <span>${escapeHtml(m.shortTitle || m.title)}</span>
            </button>
          `;
        }).join('')}
      </div>

      <!-- Status & Intervall-Info -->
      <div class="card-sub row-between">
        <div class="stack-sm" style="gap:2px">
          <span class="label-sm text-muted">Letzter Stand: ${formatDateDE(item.lastDoneDate)} · ${formatKm(item.lastDoneKm)}</span>
          <span class="body-sm">${escapeHtml(ev.detailText)}</span>
        </div>
        <span class="badge status-${ev.status}">
          <span class="badge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(ev.badgeText)}</span>
        </span>
      </div>

      <!-- Eckdaten-Leiste -->
      <section aria-label="Service-Eckdaten" class="metrics-grid">
        ${item.metrics.map((m) => `
          <div class="metric-card">
            <span class="label-sm text-muted">${escapeHtml(m.label)}</span>
            <span class="mono-md ${m.accent ? 'text-primary' : ''} tabular-nums">${escapeHtml(m.value)}</span>
          </div>
        `).join('')}
      </section>

      <!-- Schritt-für-Schritt-Anleitung -->
      <section class="section" aria-labelledby="tutorial-heading">
        <div class="section-header">
          <h2 id="tutorial-heading" class="headline-md">Schritt-für-Schritt</h2>
          <span class="badge-mono" id="steps-progress">${completedSet.size} / ${item.steps.length}</span>
        </div>
        <ol class="list-card">
          ${item.steps.map((step, idx) => {
            const done = completedSet.has(idx);
            return `
              <li class="step-row ${done ? 'is-done' : ''}" data-step-idx="${idx}">
                <input type="checkbox" class="step-checkbox" ${done ? 'checked' : ''} aria-label="Schritt ${idx + 1} erledigt" data-step-checkbox="${idx}">
                <div class="stack-sm" style="gap:4px">
                  <span class="title-md step-title">${escapeHtml(step.title)}</span>
                  <p class="body-md text-muted">${escapeHtml(step.detail)}</p>
                </div>
              </li>
            `;
          }).join('')}
        </ol>
      </section>

      <!-- Werkzeug & Drehmomente -->
      <section class="section" aria-labelledby="tools-heading">
        <h2 id="tools-heading" class="headline-md">Werkzeug &amp; Drehmomente</h2>
        <ul class="list-card">
          ${item.torques.map((t) => `
            <li class="list-row list-row-between">
              <div class="stack-sm" style="gap:2px">
                <span class="body-md">${escapeHtml(t.name)}</span>
                <span class="body-sm text-muted">${escapeHtml(t.note)}</span>
              </div>
              <span class="mono-md text-primary tabular-nums" style="flex-shrink:0">${escapeHtml(t.nm)}</span>
            </li>
          `).join('')}
        </ul>

        <ul class="list-card">
          ${item.tools.map((tool) => `
            <li class="list-row">
              <span class="text-secondary">${icon('build', 'icon-sm')}</span>
              <span class="body-md">${escapeHtml(tool)}</span>
            </li>
          `).join('')}
        </ul>
      </section>

      <!-- Teileliste mit Richtpreisen & echten Links -->
      <section class="section" aria-labelledby="parts-heading">
        <div class="section-header">
          <h2 id="parts-heading" class="headline-md">Teileliste</h2>
          <span class="mono-md text-secondary tabular-nums">Gesamt ~ ${formatEuro(partsTotal)}</span>
        </div>

        <div class="stack-md">
          ${item.parts.map((part) => {
            const links = buildShopLinks(part.query);
            return `
              <article class="card card-pad stack-md">
                <div class="row-between" style="align-items:flex-start">
                  <div class="stack-sm" style="gap:2px">
                    <h3 class="title-md">${escapeHtml(part.name)}</h3>
                    <p class="body-sm text-muted">${escapeHtml(part.detail)}</p>
                  </div>
                  <span class="mono-md text-primary tabular-nums" style="flex-shrink:0">~ ${formatEuro(part.price)}</span>
                </div>
                <div class="part-shops">
                  ${links.map((link) => `
                    <a href="${escapeHtml(link.url)}" target="_blank" rel="noopener" class="shop-link">
                      <span>${escapeHtml(link.label)}</span>
                      ${icon('openExternal', 'icon-sm')}
                    </a>
                  `).join('')}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    </div>
  `;

  footer.hidden = false;
  footer.innerHTML = `
    <button type="button" id="log-maint-done-btn" class="btn btn-primary btn-full">
      ${icon('checkCircle', 'icon-md')}
      <span>Als erledigt protokollieren</span>
    </button>
  `;

  // Item Switcher
  main.querySelectorAll('[data-switch-maint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate(`#wartung/${btn.dataset.switchMaint}`);
    });
  });

  // Persist step checkboxes
  main.querySelectorAll('[data-step-checkbox]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const idx = Number(cb.dataset.stepCheckbox);
      const checked = cb.checked;
      const li = cb.closest('.step-row');
      li?.classList.toggle('is-done', checked);

      updateState((s) => {
        const target = s.maintenanceItems.find((i) => i.id === item.id);
        if (!target) return;
        const set = new Set(target.completedSteps || []);
        if (checked) set.add(idx);
        else set.delete(idx);
        target.completedSteps = Array.from(set).sort((a, b) => a - b);
        const progressEl = main.querySelector('#steps-progress');
        if (progressEl) {
          progressEl.textContent = `${target.completedSteps.length} / ${target.steps.length}`;
        }
      }, { notify: false });
    });
  });

  // Complete Modal
  footer.querySelector('#log-maint-done-btn')?.addEventListener('click', () => {
    openCompleteMaintenanceModal(item, state.vehicle.mileageKm, ({ date, km, cost, note }) => {
      updateState((s) => {
        const target = s.maintenanceItems.find((i) => i.id === item.id);
        if (target) {
          target.lastDoneDate = date;
          target.lastDoneKm = km;
          target.completedSteps = [];
        }
        if (km > s.vehicle.mileageKm) {
          s.vehicle.mileageKm = km;
        }
        s.logbookEntries.push({
          id: createId('log'),
          date,
          km,
          category: 'wartung',
          title: item.title,
          cost,
          note: note || item.summary,
        });
      });
      showToast(`${item.title} protokolliert · Intervall zurückgesetzt (${formatKm(km)}).`);
    });
  });
}
