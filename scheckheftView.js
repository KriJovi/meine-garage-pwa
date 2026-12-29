import { icon } from './icons.js';
import {
  categoryLabel,
  escapeHtml,
  formatDateDE,
  formatEuro,
  formatKm,
  formatMonthYearDE,
} from './format.js';
import { updateState } from './store.js';
import { renderPrintSheet } from './printSheet.js';
import { openSettingsModal, showToast } from './uiOverlays.js';

export function getScheckheftHeader(state) {
  const count = state.logbookEntries.length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('book', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Scheckheft</span>
        <span class="header-subtitle">${count} ${count === 1 ? 'Eintrag' : 'Einträge'}</span>
      </div>
    </div>
    <div class="header-actions">
      <button type="button" class="btn-icon" id="hdr-settings-btn" aria-label="Einstellungen und Daten">
        ${icon('settings', 'icon-md')}
      </button>
    </div>
  `;
}

export function renderScheckheftView(main, state, { navigate }) {
  const opts = state.printOptions || { wartung: true, reparatur: true, umbau: true, hideCosts: false };
  const sortedAll = [...state.logbookEntries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.km - a.km;
  });

  const filtered = sortedAll.filter((e) => Boolean(opts[e.category]));
  const totals = filtered.reduce(
    (acc, e) => {
      const c = Number(e.cost) || 0;
      acc.all += c;
      if (e.category === 'umbau') acc.umbau += c;
      else acc.serviceRepair += c;
      return acc;
    },
    { all: 0, serviceRepair: 0, umbau: 0 },
  );
  const oldestDate = filtered.length > 0 ? filtered[filtered.length - 1].date : null;

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Druck- & Export-Filter -->
      <section class="card card-pad stack-md" aria-label="Druck- und Export-Optionen">
        <div class="row-between">
          <h2 class="headline-sm">Export-Filter</h2>
          <span class="mono-sm text-muted">${filtered.length} ausgewählt</span>
        </div>

        <div class="filter-check-grid">
          <label class="check-pill">
            <input type="checkbox" class="step-checkbox" data-po="wartung" ${opts.wartung ? 'checked' : ''} style="margin:0">
            <span>Wartung</span>
          </label>
          <label class="check-pill">
            <input type="checkbox" class="step-checkbox" data-po="reparatur" ${opts.reparatur ? 'checked' : ''} style="margin:0">
            <span>Reparatur</span>
          </label>
          <label class="check-pill">
            <input type="checkbox" class="step-checkbox" data-po="umbau" ${opts.umbau ? 'checked' : ''} style="margin:0">
            <span>Umbau</span>
          </label>
        </div>

        <label class="toggle-row" for="po-hide-costs">
          <span class="body-md">Kosten ausblenden (Verkauf / Werkstatt)</span>
          <input id="po-hide-costs" type="checkbox" class="step-checkbox" data-po="hideCosts" ${opts.hideCosts ? 'checked' : ''} style="margin:0">
        </label>

        ${!opts.hideCosts && filtered.length > 0 ? `
          <div class="summary-split">
            <div class="stack-xs">
              <span class="label-sm text-muted">Gesamt${oldestDate ? ` (seit ${formatMonthYearDE(oldestDate)})` : ''}</span>
              <span class="mono-lg tabular-nums">${formatEuro(totals.all)}</span>
            </div>
            <div class="stack-xs">
              <span class="label-sm text-muted">Wartung / Umbau</span>
              <span class="mono-sm text-secondary">${formatEuro(totals.serviceRepair)} / ${formatEuro(totals.umbau)}</span>
            </div>
          </div>
        ` : ''}

        <button type="button" id="sh-pdf-btn" class="btn btn-primary btn-full" ${filtered.length === 0 ? 'disabled' : ''}>
          ${icon('print', 'icon-md')}
          <span>Als PDF-Scheckheft exportieren</span>
        </button>
      </section>

      <!-- Scheckheft-Vorschau / Empty State -->
      <section class="section" aria-label="Scheckheft-Historie">
        ${sortedAll.length === 0 ? `
          <div class="empty-state">
            <span class="text-secondary">${icon('book', 'icon-xl')}</span>
            <h2 class="headline-sm">Scheckheft ist noch leer</h2>
            <p class="body-sm text-muted">
              Sobald du im Tab „Wartung“ Einträge anlegst oder per Text importierst, erscheinen sie hier druckfertig für Werkstatt oder Verkauf.
            </p>
            <button type="button" class="btn btn-primary" id="sh-goto-wartung">
              ${icon('plus', 'icon-sm')}<span>Wartungen eintragen</span>
            </button>
          </div>
        ` : filtered.length === 0 ? `
          <div class="empty-state">
            <p class="body-md">Keine Einträge entsprechen dem aktuellen Export-Filter.</p>
          </div>
        ` : `
          <div class="stack-sm">
            ${filtered.map((entry) => `
              <article class="log-card">
                <div class="row-between">
                  <div class="row-center" style="gap:6px">
                    <span class="mono-sm text-muted">${formatDateDE(entry.date)}</span>
                    ${entry.km > 0 ? `<span class="mono-sm text-secondary">· ${formatKm(entry.km)}</span>` : ''}
                  </div>
                  <span class="badge badge-cat-${escapeHtml(entry.category)}">${escapeHtml(categoryLabel(entry.category))}</span>
                </div>
                <div class="row-between" style="align-items:flex-start;gap:12px">
                  <h3 class="title-md">${escapeHtml(entry.title)}</h3>
                  ${!opts.hideCosts && entry.cost !== null ? `<span class="mono-md text-primary tabular-nums" style="flex-shrink:0">${formatEuro(entry.cost)}</span>` : ''}
                </div>
                ${entry.note ? `<p class="body-sm text-muted">${escapeHtml(entry.note)}</p>` : ''}
              </article>
            `).join('')}
          </div>
        `}
      </section>
    </div>
  `;

  renderPrintSheet(state);

  document.getElementById('hdr-settings-btn')?.addEventListener('click', openSettingsModal);

  main.querySelectorAll('[data-po]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.po;
      updateState((s) => {
        s.printOptions = s.printOptions || { wartung: true, reparatur: true, umbau: true, hideCosts: false };
        s.printOptions[key] = cb.checked;
      });
    });
  });

  main.querySelector('#sh-pdf-btn')?.addEventListener('click', () => {
    renderPrintSheet(state);
    if (typeof window.print !== 'function') {
      showToast('PDF-Druck wird von diesem Browser nicht unterstützt.', 'error');
      return;
    }
    window.print();
  });

  main.querySelector('#sh-goto-wartung')?.addEventListener('click', () => {
    navigate('#wartung');
  });
}
