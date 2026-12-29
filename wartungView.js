import { icon } from './icons.js';
import {
  categoryLabel,
  escapeHtml,
  formatDateDE,
  formatEuro,
  formatKm,
  parseGermanNumber,
  parseKmInput,
} from './format.js';
import { parseMaintenanceText } from './smartImport.js';
import { createId, getState, importBackupJson, updateState } from './store.js';
import {
  closeModal,
  openConfirmModal,
  openMaintenanceEntryModal,
  openModal,
  openSettingsModal,
  showToast,
  triggerCsvExport,
  triggerJsonBackupExport,
} from './uiOverlays.js';

let catFilter = 'alle';
let searchQuery = '';

export function getWartungHeader(state) {
  const count = state.logbookEntries.length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('build', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Wartung</span>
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

function openSmartImportModal() {
  const defaultKm = getState().vehicle.mileageKm || 0;
  let parsedRows = [];

  openModal({
    title: 'Smart-Text-Import',
    subtitle: '100 % offline · z. B. aus Apple Notizen oder WhatsApp',
    wide: true,
    bodyHtml: `
      <div id="si-step-input" class="stack-md">
        <p class="body-sm text-muted">
          Eine Zeile pro Eintrag. Erkennt automatisch Datum (<code>12.04.2026</code>, <code>2026-04-12</code>, <code>04/2026</code>), km-Stand (<code>180.000 km</code>, <code>180k</code>), Kosten (<code>95€</code>, <code>95,50 EUR</code>), Trennzeichen (<code>|</code>, <code>–</code>, <code>;</code>) und Kategorie.
        </p>
        <div class="field">
          <label for="si-textarea" class="label-sm text-muted">Liste / Text einfügen</label>
          <textarea id="si-textarea" rows="7" class="textarea input-mono" style="font-size:12px" placeholder="Beispiel-Format (leer, füge deine eigenen Zeilen ein):&#10;TT.MM.JJJJ | Arbeit | km | Preis € | Notiz"></textarea>
        </div>
        <button type="button" class="btn btn-primary btn-full" id="si-parse-btn">
          ${icon('search', 'icon-sm')}<span>Analysieren &amp; Vorschau anzeigen</span>
        </button>
      </div>

      <div id="si-step-preview" class="stack-md" hidden>
        <div class="row-between">
          <span class="label-md" id="si-preview-count">0 Zeilen erkannt</span>
          <button type="button" class="btn btn-ghost btn-sm" id="si-back-btn">Text ändern</button>
        </div>
        <div id="si-preview-list" class="stack-sm"></div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="si-commit-btn" hidden>
        ${icon('checkCircle', 'icon-sm')}<span>Ausgewählte übernehmen</span>
      </button>
    `,
    onMount(dialog) {
      const stepInput = dialog.querySelector('#si-step-input');
      const stepPreview = dialog.querySelector('#si-step-preview');
      const listHost = dialog.querySelector('#si-preview-list');
      const countEl = dialog.querySelector('#si-preview-count');
      const commitBtn = dialog.querySelector('#si-commit-btn');

      const renderPreview = () => {
        countEl.textContent = `${parsedRows.length} ${parsedRows.length === 1 ? 'Zeile' : 'Zeilen'} erkannt`;
        listHost.innerHTML = parsedRows.map((row, idx) => `
          <div class="card-sub stack-sm" data-si-row="${idx}">
            <div class="row-between">
              <label class="row-center" style="cursor:pointer;gap:8px">
                <input type="checkbox" class="step-checkbox" data-si-sel="${idx}" ${row.selected ? 'checked' : ''} style="margin-top:0">
                <span class="label-sm text-primary">Zeile ${idx + 1}</span>
              </label>
              <select class="select" data-si-cat="${idx}" style="width:auto;min-height:34px;padding:4px 8px;font-size:12px">
                <option value="wartung" ${row.category === 'wartung' ? 'selected' : ''}>Wartung</option>
                <option value="reparatur" ${row.category === 'reparatur' ? 'selected' : ''}>Reparatur</option>
                <option value="umbau" ${row.category === 'umbau' ? 'selected' : ''}>Umbau</option>
              </select>
            </div>
            <input type="text" class="input" data-si-title="${idx}" value="${escapeHtml(row.title)}" placeholder="Titel" style="min-height:38px;font-size:13px">
            <div class="field-grid-3">
              <input type="date" class="input input-mono" data-si-date="${idx}" value="${escapeHtml(row.date)}" style="min-height:36px;padding:6px 8px;font-size:11.5px">
              <input type="text" inputmode="numeric" class="input input-mono" data-si-km="${idx}" value="${row.km > 0 ? row.km : ''}" placeholder="km" style="min-height:36px;padding:6px 8px;font-size:11.5px">
              <input type="text" inputmode="decimal" class="input input-mono" data-si-cost="${idx}" value="${row.cost !== null ? row.cost.toFixed(2).replace('.', ',') : ''}" placeholder="€" style="min-height:36px;padding:6px 8px;font-size:11.5px">
            </div>
            <input type="text" class="input" data-si-note="${idx}" value="${escapeHtml(row.note)}" placeholder="Notiz (optional)" style="min-height:36px;font-size:12px">
          </div>
        `).join('');
      };

      dialog.querySelector('#si-parse-btn').addEventListener('click', () => {
        const raw = dialog.querySelector('#si-textarea').value;
        parsedRows = parseMaintenanceText(raw, defaultKm);
        if (parsedRows.length === 0) {
          showToast('Keine Zeilen zum Importieren gefunden.', 'error');
          return;
        }
        stepInput.hidden = true;
        stepPreview.hidden = false;
        commitBtn.hidden = false;
        renderPreview();
      });

      dialog.querySelector('#si-back-btn').addEventListener('click', () => {
        stepPreview.hidden = true;
        commitBtn.hidden = true;
        stepInput.hidden = false;
      });

      commitBtn.addEventListener('click', () => {
        const toSave = [];
        parsedRows.forEach((_, idx) => {
          const checked = dialog.querySelector(`[data-si-sel="${idx}"]`)?.checked;
          if (!checked) return;
          const title = dialog.querySelector(`[data-si-title="${idx}"]`)?.value.trim() || '';
          if (!title) return;
          const dateVal = dialog.querySelector(`[data-si-date="${idx}"]`)?.value.trim();
          const kmRaw = dialog.querySelector(`[data-si-km="${idx}"]`)?.value.trim() || '';
          const costRaw = dialog.querySelector(`[data-si-cost="${idx}"]`)?.value.trim() || '';
          const category = dialog.querySelector(`[data-si-cat="${idx}"]`)?.value || 'wartung';
          const note = dialog.querySelector(`[data-si-note="${idx}"]`)?.value.trim() || '';

          const km = kmRaw ? parseKmInput(kmRaw) : 0;
          const cost = costRaw ? parseGermanNumber(costRaw) : null;

          toSave.push({
            id: createId('log'),
            date: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : parsedRows[idx].date,
            km: Number.isFinite(km) && km >= 0 ? km : 0,
            category,
            title,
            cost: cost !== null && Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 100) / 100 : null,
            note,
            intervalId: null,
          });
        });

        if (toSave.length === 0) {
          showToast('Bitte mindestens eine Zeile auswählen.', 'error');
          return;
        }

        updateState((s) => {
          for (const row of toSave) {
            s.logbookEntries.push(row);
            if (row.km > s.vehicle.mileageKm) s.vehicle.mileageKm = row.km;
          }
        });
        closeModal();
        showToast(`${toSave.length} ${toSave.length === 1 ? 'Eintrag' : 'Einträge'} importiert.`);
      });
    },
  });
}

export function renderWartungView(main, state) {
  const sorted = [...state.logbookEntries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.km - a.km;
  });

  const q = searchQuery.trim().toLowerCase();
  const filtered = sorted.filter((e) => {
    if (catFilter !== 'alle' && e.category !== catFilter) return false;
    if (!q) return true;
    const hay = `${e.title} ${e.note} ${formatDateDE(e.date)} ${e.km}`.toLowerCase();
    return hay.includes(q);
  });

  const counts = {
    alle: sorted.length,
    wartung: sorted.filter((e) => e.category === 'wartung').length,
    reparatur: sorted.filter((e) => e.category === 'reparatur').length,
    umbau: sorted.filter((e) => e.category === 'umbau').length,
  };

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Primär-Aktionen & Export/Import -->
      <section class="card card-pad stack-md" aria-label="Wartungs-Aktionen">
        <div class="field-grid-2">
          <button type="button" class="btn btn-primary" id="w-add-btn">
            ${icon('plus', 'icon-sm')}<span>Eintrag</span>
          </button>
          <button type="button" class="btn btn-secondary" id="w-import-text-btn">
            ${icon('textPaste', 'icon-sm')}<span>Text einfügen</span>
          </button>
        </div>
        <div class="export-bar">
          <button type="button" class="btn btn-secondary btn-sm" id="w-json-exp">JSON Export</button>
          <label class="btn btn-secondary btn-sm" for="w-json-imp" style="cursor:pointer">JSON Import</label>
          <input id="w-json-imp" type="file" accept="application/json,.json" hidden>
          <button type="button" class="btn btn-secondary btn-sm" id="w-csv-exp">CSV</button>
        </div>
      </section>

      ${sorted.length > 0 ? `
        <!-- Suche & Kategorie-Filter -->
        <section class="stack-sm" aria-label="Suche und Filter">
          <div class="search-wrap">
            <span class="search-icon">${icon('search', 'icon-sm')}</span>
            <input id="w-search-input" type="search" class="input search-input" value="${escapeHtml(searchQuery)}" placeholder="Suchen (Titel, Notiz, Datum, km)…">
          </div>
          <div class="chip-row">
            ${[
              ['alle', 'Alle', counts.alle],
              ['wartung', 'Wartung', counts.wartung],
              ['reparatur', 'Reparatur', counts.reparatur],
              ['umbau', 'Umbau', counts.umbau],
            ].map(([k, lbl, cnt]) => `
              <button type="button" class="chip chip-solid" data-w-cat="${k}" aria-pressed="${catFilter === k}">
                <span>${lbl}</span>
                <span class="mono-sm" style="opacity:0.8">${cnt}</span>
              </button>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Chronologische Liste oder Empty State -->
      <section class="stack-sm" aria-label="Wartungshistorie">
        ${sorted.length === 0 ? `
          <div class="empty-state">
            <span class="text-secondary">${icon('build', 'icon-xl')}</span>
            <h2 class="headline-sm">Noch keine Wartungen erfasst</h2>
            <p class="body-sm text-muted">
              Trage durchgeführte Arbeiten einzeln ein oder füge eine komplette Liste aus Notizen/WhatsApp per Smart-Text-Import ein.
            </p>
            <div class="stack-sm" style="width:100%;max-width:300px;margin-top:6px">
              <button type="button" class="btn btn-primary btn-full" id="w-empty-add">+ Wartung eintragen</button>
              <button type="button" class="btn btn-secondary btn-full" id="w-empty-import">Liste / Text einfügen</button>
            </div>
          </div>
        ` : filtered.length === 0 ? `
          <div class="empty-state">
            <p class="body-md">Keine Treffer für Suche oder Filter.</p>
          </div>
        ` : filtered.map((entry) => `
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
              ${entry.cost !== null ? `<span class="mono-md text-primary tabular-nums" style="flex-shrink:0">${formatEuro(entry.cost)}</span>` : ''}
            </div>
            ${entry.note ? `<p class="body-sm text-muted">${escapeHtml(entry.note)}</p>` : ''}
            <div class="log-card-footer">
              <button type="button" class="btn btn-ghost btn-sm" data-edit-log="${escapeHtml(entry.id)}">
                ${icon('edit', 'icon-sm')}<span>Bearbeiten</span>
              </button>
              <button type="button" class="btn-icon btn-icon-sm" data-del-log="${escapeHtml(entry.id)}" aria-label="${escapeHtml(entry.title)} löschen">
                ${icon('trash', 'icon-sm')}
              </button>
            </div>
          </article>
        `).join('')}
      </section>
    </div>
  `;

  document.getElementById('hdr-settings-btn')?.addEventListener('click', openSettingsModal);

  main.querySelector('#w-add-btn')?.addEventListener('click', () => openMaintenanceEntryModal());
  main.querySelector('#w-empty-add')?.addEventListener('click', () => openMaintenanceEntryModal());
  main.querySelector('#w-import-text-btn')?.addEventListener('click', openSmartImportModal);
  main.querySelector('#w-empty-import')?.addEventListener('click', openSmartImportModal);

  main.querySelector('#w-json-exp')?.addEventListener('click', triggerJsonBackupExport);
  main.querySelector('#w-csv-exp')?.addEventListener('click', triggerCsvExport);
  main.querySelector('#w-json-imp')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = importBackupJson(await file.text());
      if (!res.ok) showToast(res.error, 'error', 4000);
      else showToast(res.migratedFromV1 ? 'Altes Backup (v1) importiert.' : 'JSON-Backup importiert.');
    } catch {
      showToast('Datei konnte nicht gelesen werden.', 'error');
    } finally {
      e.target.value = '';
    }
  });

  const searchInput = main.querySelector('#w-search-input');
  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value;
    const caret = searchInput.selectionStart;
    renderWartungView(main, state);
    const nextInput = main.querySelector('#w-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  });

  main.querySelectorAll('[data-w-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      catFilter = btn.dataset.wCat;
      renderWartungView(main, state);
    });
  });

  main.querySelectorAll('[data-edit-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = state.logbookEntries.find((e) => e.id === btn.dataset.editLog);
      if (entry) openMaintenanceEntryModal({ entry });
    });
  });

  main.querySelectorAll('[data-del-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = state.logbookEntries.find((e) => e.id === btn.dataset.delLog);
      if (!entry) return;
      openConfirmModal({
        title: 'Eintrag löschen?',
        message: `„${entry.title}“ wird dauerhaft entfernt.`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.logbookEntries = s.logbookEntries.filter((e) => e.id !== entry.id);
          });
          showToast('Eintrag gelöscht.');
        },
      });
    });
  });
}
