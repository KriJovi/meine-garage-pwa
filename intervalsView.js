import { icon } from './icons.js';
import { escapeHtml, formatDateDE, formatKm, parseKmInput } from './format.js';
import {
  E46_INTERVAL_TEMPLATES,
  INTERVAL_CATEGORIES,
  createEmptyIntervalFromTemplate,
  intervalCategoryLabel,
} from './e46Catalog.js';
import { sortAndEvaluateIntervals } from './maintenance.js';
import { createId, updateState } from './store.js';
import {
  openConfirmModal,
  openIntervalModal,
  openMaintenanceEntryModal,
  openSettingsModal,
  openVehicleModal,
  showToast,
} from './uiOverlays.js';

let categoryFilter = 'alle';
let statusFilter = 'alle';
let editingKmInline = false;

export function getIntervalsHeader(state) {
  const v = state.vehicle;
  const sub = [v.model || 'Leeres Profil', v.engine].filter(Boolean).join(' · ');
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('garage', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Intervalle</span>
        <span class="header-subtitle">${escapeHtml(sub)}</span>
      </div>
    </div>
    <div class="header-actions">
      <button type="button" class="btn-icon" id="hdr-settings-btn" aria-label="Einstellungen und Daten">
        ${icon('settings', 'icon-md')}
      </button>
    </div>
  `;
}

export function renderIntervalsView(main, state) {
  const v = state.vehicle;
  const hasVehicleText = Boolean(v.model || v.year || v.engine);
  const evaluated = sortAndEvaluateIntervals(state.intervals, v.mileageKm);

  const counts = { due: 0, warn: 0, ok: 0, open: 0 };
  for (const row of evaluated) counts[row.eval.status] += 1;

  const filtered = evaluated.filter(({ item, eval: ev }) => {
    if (categoryFilter !== 'alle' && item.category !== categoryFilter) return false;
    if (statusFilter !== 'alle' && ev.status !== statusFilter) return false;
    return true;
  });

  const existingKeys = new Set(state.intervals.map((i) => i.templateKey).filter(Boolean));
  const missingTemplates = E46_INTERVAL_TEMPLATES.filter((t) => !existingKeys.has(t.key));

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Kompakte, editierbare Fahrzeug-Kopfzeile -->
      <section class="card card-pad stack-md" aria-label="Fahrzeugdaten">
        <div class="row-between" style="align-items:flex-start;gap:12px">
          <button type="button" class="vehicle-head-btn" id="edit-vehicle-btn">
            ${hasVehicleText ? `
              <span class="label-sm text-primary">${escapeHtml([v.year, v.engine].filter(Boolean).join(' · ') || 'Fahrzeug')}</span>
              <span class="headline-md">${escapeHtml(v.model || 'Unbenanntes Fahrzeug')}</span>
            ` : `
              <span class="label-sm text-outline">Fahrzeug</span>
              <span class="title-md text-muted">Fahrzeugdaten eintragen</span>
            `}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="edit-vehicle-btn-2">
            ${icon('edit', 'icon-sm')}<span>Daten</span>
          </button>
        </div>

        <div class="card-sub">
          ${editingKmInline ? `
            <form id="iv-km-form" class="km-editor" novalidate>
              <label for="iv-km-input" class="label-sm text-muted">Aktueller km-Stand</label>
              <div class="km-editor-row">
                <input id="iv-km-input" type="text" inputmode="numeric" class="input input-mono" value="${v.mileageKm > 0 ? v.mileageKm : ''}" placeholder="z. B. 180000">
                <button type="submit" class="btn btn-primary btn-sm">${icon('check', 'icon-sm')}<span>OK</span></button>
                <button type="button" class="btn-icon btn-icon-sm" id="iv-km-cancel" aria-label="Abbrechen">${icon('close', 'icon-sm')}</button>
              </div>
            </form>
          ` : `
            <div class="km-box">
              <button type="button" class="km-display-btn" id="iv-km-edit-trigger">
                <span class="label-sm text-muted">Kilometerstand</span>
                <span class="display-md-mobile tabular-nums" style="font-family:var(--font-mono)">${v.mileageKm > 0 ? formatKm(v.mileageKm) : '– km'}</span>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="iv-km-edit-btn">
                ${icon('speed', 'icon-sm')}<span>km</span>
              </button>
            </div>
          `}
        </div>

        <!-- Ampel-Zähler (gleichzeitig Status-Filter) -->
        <div class="status-pills" role="group" aria-label="Nach Status filtern">
          ${[
            ['alle', 'Alle', state.intervals.length, ''],
            ['due', 'Fällig', counts.due, 'status-due'],
            ['warn', 'Bald', counts.warn, 'status-warn'],
            ['ok', 'OK', counts.ok, 'status-ok'],
            ['open', 'Offen', counts.open, 'status-open'],
          ].map(([key, lbl, cnt, cls]) => `
            <button type="button" class="status-pill ${cls}" data-status-filter="${key}" aria-pressed="${statusFilter === key}">
              ${cls ? '<span class="badge-dot" aria-hidden="true"></span>' : ''}
              <span>${lbl}</span>
              <span class="mono-sm">${cnt}</span>
            </button>
          `).join('')}
        </div>
      </section>

      <!-- Kategorie-Filter -->
      ${state.intervals.length > 0 ? `
        <section class="chip-row" aria-label="Nach Kategorie filtern">
          <button type="button" class="chip chip-solid" data-cat-filter="alle" aria-pressed="${categoryFilter === 'alle'}">Alle</button>
          ${INTERVAL_CATEGORIES.map((c) => `
            <button type="button" class="chip chip-solid" data-cat-filter="${c.id}" aria-pressed="${categoryFilter === c.id}">${escapeHtml(c.label)}</button>
          `).join('')}
        </section>

        <div class="row-between" style="flex-wrap:wrap;gap:8px">
          <button type="button" class="btn btn-primary btn-sm" id="add-interval-btn">
            ${icon('plus', 'icon-sm')}<span>Intervall</span>
          </button>
          ${missingTemplates.length > 0 ? `
            <button type="button" class="btn btn-secondary btn-sm" id="load-e46-missing-btn">
              ${icon('download', 'icon-sm')}<span>+${missingTemplates.length} E46-Vorlagen</span>
            </button>
          ` : ''}
        </div>
      ` : ''}

      <!-- Intervall-Liste oder Empty State -->
      <section class="stack-sm" aria-label="Wartungsintervalle">
        ${state.intervals.length === 0 ? `
          <div class="empty-state">
            <span class="text-secondary">${icon('garage', 'icon-xl')}</span>
            <h2 class="headline-sm">Noch keine Intervalle angelegt</h2>
            <p class="body-sm text-muted">
              Starte komplett leer mit eigenen Einträgen oder lade den E46-Vollkatalog als leere Regel-Schablonen (32 Punkte, ohne Datum &amp; ohne km).
            </p>
            <div class="stack-sm" style="width:100%;max-width:320px;margin-top:6px">
              <button type="button" class="btn btn-primary btn-full" id="load-e46-catalog-btn">
                ${icon('download', 'icon-sm')}<span>E46-Vollkatalog als leere Vorlagen laden</span>
              </button>
              <button type="button" class="btn btn-secondary btn-full" id="empty-add-interval-btn">
                ${icon('plus', 'icon-sm')}<span>Eigenes Intervall anlegen</span>
              </button>
            </div>
          </div>
        ` : filtered.length === 0 ? `
          <div class="empty-state">
            <p class="body-md">Keine Intervalle für diese Filter-Auswahl.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="reset-iv-filters-btn">Filter zurücksetzen</button>
          </div>
        ` : filtered.map(({ item, eval: ev }) => {
          const lastText = (item.lastDoneDate || item.lastDoneKm != null)
            ? `Zuletzt: ${[item.lastDoneDate ? formatDateDE(item.lastDoneDate) : '', item.lastDoneKm != null ? formatKm(item.lastDoneKm) : ''].filter(Boolean).join(' · ')}`
            : '';
          return `
            <article class="log-card">
              <div class="row-between" style="align-items:flex-start;gap:10px">
                <div class="stack-xs" style="min-width:0">
                  <span class="label-sm text-outline">${escapeHtml(intervalCategoryLabel(item.category))}</span>
                  <h3 class="title-md">${escapeHtml(item.title)}</h3>
                </div>
                <span class="badge status-${ev.status}">
                  <span class="badge-dot" aria-hidden="true"></span>
                  <span>${escapeHtml(ev.badgeText)}</span>
                </span>
              </div>

              <p class="body-sm text-muted">${escapeHtml(ev.detailText)}</p>
              ${lastText ? `<span class="mono-sm text-secondary">${escapeHtml(lastText)}</span>` : ''}
              ${item.note ? `<p class="body-sm text-outline">${escapeHtml(item.note)}</p>` : ''}

              <div class="log-card-footer" style="justify-content:space-between;flex-wrap:wrap">
                <button type="button" class="btn btn-primary btn-sm" data-mark-done="${escapeHtml(item.id)}">
                  ${icon('checkCircle', 'icon-sm')}<span>Als erledigt eintragen</span>
                </button>
                <div class="row-center" style="gap:4px">
                  <button type="button" class="btn-icon btn-icon-sm" data-edit-iv="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.title)} bearbeiten">
                    ${icon('edit', 'icon-sm')}
                  </button>
                  <button type="button" class="btn-icon btn-icon-sm" data-del-iv="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.title)} löschen">
                    ${icon('trash', 'icon-sm')}
                  </button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </section>
    </div>
  `;

  document.getElementById('hdr-settings-btn')?.addEventListener('click', openSettingsModal);

  main.querySelector('#edit-vehicle-btn')?.addEventListener('click', openVehicleModal);
  main.querySelector('#edit-vehicle-btn-2')?.addEventListener('click', openVehicleModal);

  if (editingKmInline) {
    const input = main.querySelector('#iv-km-input');
    input?.focus();
    input?.select();
    main.querySelector('#iv-km-cancel')?.addEventListener('click', () => {
      editingKmInline = false;
      renderIntervalsView(main, state);
    });
    main.querySelector('#iv-km-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = input.value.trim();
      const next = raw ? parseKmInput(raw) : 0;
      if (!Number.isFinite(next) || next < 0 || next > 9999999) {
        showToast('Bitte einen gültigen km-Stand eingeben.', 'error');
        return;
      }
      editingKmInline = false;
      updateState((s) => { s.vehicle.mileageKm = next; });
      showToast(next > 0 ? `Kilometerstand: ${formatKm(next)}` : 'Kilometerstand geleert.');
    });
  } else {
    const openInline = () => {
      editingKmInline = true;
      renderIntervalsView(main, state);
    };
    main.querySelector('#iv-km-edit-trigger')?.addEventListener('click', openInline);
    main.querySelector('#iv-km-edit-btn')?.addEventListener('click', openInline);
  }

  main.querySelectorAll('[data-status-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.statusFilter;
      renderIntervalsView(main, state);
    });
  });

  main.querySelectorAll('[data-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      categoryFilter = btn.dataset.catFilter;
      renderIntervalsView(main, state);
    });
  });

  main.querySelector('#reset-iv-filters-btn')?.addEventListener('click', () => {
    categoryFilter = 'alle';
    statusFilter = 'alle';
    renderIntervalsView(main, state);
  });

  const loadCatalog = () => {
    updateState((s) => {
      const keys = new Set(s.intervals.map((i) => i.templateKey).filter(Boolean));
      for (const tpl of E46_INTERVAL_TEMPLATES) {
        if (!keys.has(tpl.key)) {
          s.intervals.push(createEmptyIntervalFromTemplate(tpl, createId('iv')));
        }
      }
    });
    showToast(`${missingTemplates.length || E46_INTERVAL_TEMPLATES.length} leere E46-Vorlagen geladen.`);
  };
  main.querySelector('#load-e46-catalog-btn')?.addEventListener('click', loadCatalog);
  main.querySelector('#load-e46-missing-btn')?.addEventListener('click', loadCatalog);

  main.querySelector('#add-interval-btn')?.addEventListener('click', () => openIntervalModal(null));
  main.querySelector('#empty-add-interval-btn')?.addEventListener('click', () => openIntervalModal(null));

  main.querySelectorAll('[data-mark-done]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.intervals.find((i) => i.id === btn.dataset.markDone);
      if (!item) return;
      openMaintenanceEntryModal({
        prefill: {
          title: item.title,
          category: 'wartung',
          intervalId: item.id,
          km: state.vehicle.mileageKm > 0 ? state.vehicle.mileageKm : '',
          note: '',
        },
      });
    });
  });

  main.querySelectorAll('[data-edit-iv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.intervals.find((i) => i.id === btn.dataset.editIv);
      if (item) openIntervalModal(item);
    });
  });

  main.querySelectorAll('[data-del-iv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.intervals.find((i) => i.id === btn.dataset.delIv);
      if (!item) return;
      openConfirmModal({
        title: 'Intervall löschen?',
        message: `„${item.title}“ aus der Übersicht entfernen? Bereits gespeicherte Wartungseinträge bleiben erhalten.`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.intervals = s.intervals.filter((i) => i.id !== item.id);
          });
          showToast('Intervall gelöscht.');
        },
      });
    });
  });
}
