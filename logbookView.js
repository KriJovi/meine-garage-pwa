import { icon } from './icons.js';
import {
  categoryLabel,
  escapeHtml,
  formatDateDE,
  formatEuro,
  formatKm,
  formatMonthYearDE,
} from './format.js';
import { createId, updateState } from './store.js';
import { renderPrintSheet } from './printSheet.js';
import { openConfirmModal, openLogEntryModal, showToast } from './uiOverlays.js';

let activeFilter = 'alle';

export function getLogbookHeader(state) {
  const count = state.logbookEntries.length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('book', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Scheckheft</span>
        <span class="header-subtitle">BMW E46 320Ci · ${state.vehicle.year}</span>
      </div>
    </div>
    <span class="badge-mono">${count} ${count === 1 ? 'Eintrag' : 'Einträge'}</span>
  `;
}

export function renderLogbookView(main, state) {
  const sorted = [...state.logbookEntries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.km - a.km;
  });

  const totals = sorted.reduce(
    (acc, e) => {
      const c = Number(e.cost) || 0;
      acc.all += c;
      acc.counts[e.category] = (acc.counts[e.category] || 0) + 1;
      if (e.category === 'umbau') acc.umbau += c;
      else acc.serviceRepair += c;
      return acc;
    },
    { all: 0, serviceRepair: 0, umbau: 0, counts: { wartung: 0, reparatur: 0, umbau: 0 } },
  );

  const oldestDate = sorted.length > 0 ? sorted[sorted.length - 1].date : null;
  const filtered = activeFilter === 'alle'
    ? sorted
    : sorted.filter((e) => e.category === activeFilter);

  const filters = [
    { key: 'alle', label: 'Alle', count: sorted.length },
    { key: 'wartung', label: 'Wartung', count: totals.counts.wartung },
    { key: 'reparatur', label: 'Reparatur', count: totals.counts.reparatur },
    { key: 'umbau', label: 'Umbau', count: totals.counts.umbau },
  ];

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Gesamtkosten-Übersicht -->
      <section aria-labelledby="cost-summary-heading">
        <article class="card card-pad stack-lg">
          <div class="row-between" style="align-items:flex-start">
            <div class="stack-sm" style="gap:4px">
              <span id="cost-summary-heading" class="label-md text-muted">
                Gesamtkosten${oldestDate ? ` (seit ${formatMonthYearDE(oldestDate)})` : ''}
              </span>
              <span class="display-md-mobile tabular-nums" style="font-family:var(--font-mono)">${formatEuro(totals.all)}</span>
            </div>
            <div class="status-icon-box" style="background:var(--secondary-container);color:var(--on-secondary-container)">
              ${icon('receipt', 'icon-md')}
            </div>
          </div>

          <div class="summary-split">
            <div class="stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Wartung &amp; Reparatur</span>
              <span class="mono-md text-secondary tabular-nums">${formatEuro(totals.serviceRepair)}</span>
            </div>
            <div class="stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Umbauten &amp; Tuning</span>
              <span class="mono-md text-primary tabular-nums">${formatEuro(totals.umbau)}</span>
            </div>
          </div>

          <div class="summary-actions">
            <button type="button" id="pdf-export-btn" class="btn btn-primary btn-full">
              ${icon('print', 'icon-md')}
              <span>Als PDF-Scheckheft exportieren</span>
            </button>
            <button type="button" id="new-log-entry-btn" class="btn btn-secondary btn-full">
              ${icon('plus', 'icon-md')}
              <span>Neuer Eintrag</span>
            </button>
          </div>
        </article>
      </section>

      <!-- Kategorie-Filter -->
      <section aria-label="Kategoriefilter" class="chip-row">
        ${filters.map((f) => `
          <button type="button" class="chip chip-solid" data-filter="${f.key}" aria-pressed="${activeFilter === f.key}">
            <span>${f.label}</span>
            <span class="mono-sm" style="opacity:0.8">${f.count}</span>
          </button>
        `).join('')}
      </section>

      <!-- Chronologische Historie -->
      <section class="section" aria-labelledby="history-heading">
        <div class="section-header">
          <h2 id="history-heading" class="headline-md">Chronologie</h2>
          <span class="mono-sm text-muted">${filtered.length} angezeigt</span>
        </div>

        <div class="stack-md">
          ${filtered.length === 0 ? `
            <div class="empty-state">
              <p class="body-md">Keine Einträge in dieser Kategorie.</p>
              <button type="button" class="btn btn-secondary btn-sm" id="empty-add-entry-btn">Eintrag anlegen</button>
            </div>
          ` : filtered.map((entry) => `
            <article class="log-card">
              <div class="row-between">
                <div class="row-center" style="gap:6px">
                  <span class="mono-sm text-muted">${formatDateDE(entry.date)}</span>
                  <span class="mono-sm text-secondary">· ${formatKm(entry.km)}</span>
                </div>
                <span class="badge badge-cat-${escapeHtml(entry.category)}">${escapeHtml(categoryLabel(entry.category))}</span>
              </div>
              <div class="row-between" style="align-items:flex-start;gap:12px">
                <h3 class="title-md">${escapeHtml(entry.title)}</h3>
                <span class="mono-md text-primary tabular-nums" style="flex-shrink:0">${formatEuro(entry.cost)}</span>
              </div>
              ${entry.note ? `<p class="body-sm text-muted">${escapeHtml(entry.note)}</p>` : ''}
              <div class="log-card-footer">
                <button type="button" class="btn btn-ghost btn-sm" data-edit-entry="${escapeHtml(entry.id)}">
                  ${icon('edit', 'icon-sm')}<span>Bearbeiten</span>
                </button>
                <button type="button" class="btn-icon btn-icon-sm" data-delete-entry="${escapeHtml(entry.id)}" aria-label="Eintrag ${escapeHtml(entry.title)} löschen">
                  ${icon('trash', 'icon-sm')}
                </button>
              </div>
            </article>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  // Always keep print sheet updated
  renderPrintSheet(state);

  // Filter buttons
  main.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      renderLogbookView(main, state);
    });
  });

  // PDF Export via window.print()
  main.querySelector('#pdf-export-btn')?.addEventListener('click', () => {
    renderPrintSheet(state);
    if (typeof window.print !== 'function') {
      showToast('Drucken / PDF-Export wird von diesem Browser nicht unterstützt.', 'error');
      return;
    }
    window.print();
  });

  // Add Entry
  const openCreate = () => {
    openLogEntryModal({
      currentKm: state.vehicle.mileageKm,
      onSubmit(payload) {
        updateState((s) => {
          s.logbookEntries.push({
            id: createId('log'),
            ...payload,
          });
        });
        showToast('Scheckheft-Eintrag hinzugefügt.');
      },
    });
  };
  main.querySelector('#new-log-entry-btn')?.addEventListener('click', openCreate);
  main.querySelector('#empty-add-entry-btn')?.addEventListener('click', openCreate);

  // Edit Entry
  main.querySelectorAll('[data-edit-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.logbookEntries.find((e) => e.id === btn.dataset.editEntry);
      if (!target) return;
      openLogEntryModal({
        entry: target,
        currentKm: state.vehicle.mileageKm,
        onSubmit(payload) {
          updateState((s) => {
            const idx = s.logbookEntries.findIndex((e) => e.id === target.id);
            if (idx >= 0) {
              s.logbookEntries[idx] = { ...s.logbookEntries[idx], ...payload };
            }
          });
          showToast('Eintrag aktualisiert.');
        },
      });
    });
  });

  // Delete Entry
  main.querySelectorAll('[data-delete-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.logbookEntries.find((e) => e.id === btn.dataset.deleteEntry);
      if (!target) return;
      openConfirmModal({
        title: 'Eintrag löschen?',
        message: `„${target.title}“ (${formatEuro(target.cost)}) wird dauerhaft aus dem Scheckheft entfernt.`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.logbookEntries = s.logbookEntries.filter((e) => e.id !== target.id);
          });
          showToast('Eintrag gelöscht.');
        },
      });
    });
  });
}
