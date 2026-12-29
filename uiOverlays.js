import { icon } from './icons.js';
import {
  escapeHtml,
  parseGermanNumber,
  parseKmInput,
  todayISO,
} from './format.js';
import { INTERVAL_CATEGORIES } from './e46Catalog.js';
import {
  createId,
  exportBackupJson,
  exportCsv,
  getState,
  importBackupJson,
  resetAllData,
  updateState,
} from './store.js';

let activeModalClose = null;

export function showToast(message, variant = 'ok', durationMs = 2800) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${variant === 'error' ? 'toast-error' : 'toast-ok'}`;
  el.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(variant === 'error' ? 'alert' : 'checkCircle', 'icon-sm')}<span>${escapeHtml(message)}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) root.removeChild(root.firstElementChild);
  window.setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(4px)';
    el.style.transition = 'opacity 150ms ease, transform 150ms ease';
    window.setTimeout(() => el.remove(), 160);
  }, durationMs);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.hidden = true;
  root.innerHTML = '';
  document.removeEventListener('keydown', onModalKeyDown);
  if (typeof activeModalClose === 'function') {
    const cb = activeModalClose;
    activeModalClose = null;
    cb();
  }
}

function onModalKeyDown(e) {
  if (e.key === 'Escape') closeModal();
}

export function openModal({ title, subtitle = '', bodyHtml, footerHtml = '', onMount, onClose, wide = false }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  activeModalClose = onClose || null;
  root.hidden = false;
  root.innerHTML = `
    <div class="modal-dialog ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header">
        <div class="stack-xs" style="min-width:0">
          <h2 id="modal-title" class="headline-md">${escapeHtml(title)}</h2>
          ${subtitle ? `<p class="body-sm text-muted">${escapeHtml(subtitle)}</p>` : ''}
        </div>
        <button type="button" class="btn-icon btn-icon-sm" data-modal-close aria-label="Dialog schließen">
          ${icon('close', 'icon-sm')}
        </button>
      </div>
      <div class="modal-body stack-md">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };
  root.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });
  document.addEventListener('keydown', onModalKeyDown);

  if (typeof onMount === 'function') onMount(root.querySelector('.modal-dialog'));
  const firstInput = root.querySelector('input:not([type="checkbox"]):not([type="file"]), textarea, select, button.btn-primary');
  if (firstInput && typeof firstInput.focus === 'function') {
    window.requestAnimationFrame(() => firstInput.focus());
  }
}

export function openConfirmModal({ title, message, confirmLabel = 'Löschen', danger = true, onConfirm }) {
  openModal({
    title,
    bodyHtml: `<p class="body-md text-muted">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
    `,
    onMount(dialog) {
      dialog.querySelector('#confirm-ok-btn').addEventListener('click', () => {
        closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    },
  });
}

export function downloadTextFile(filename, content, mimeType) {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function triggerJsonBackupExport() {
  const ok = downloadTextFile(`meine-garage-backup-${todayISO()}.json`, exportBackupJson(), 'application/json;charset=utf-8');
  if (ok) showToast('JSON-Backup heruntergeladen.');
  else showToast('JSON-Export fehlgeschlagen.', 'error');
}

export function triggerCsvExport() {
  const ok = downloadTextFile(`meine-garage-wartung-${todayISO()}.csv`, exportCsv(), 'text/csv;charset=utf-8');
  if (ok) showToast('CSV-Export heruntergeladen.');
  else showToast('CSV-Export fehlgeschlagen.', 'error');
}

export function openVehicleModal() {
  const v = getState().vehicle;
  openModal({
    title: 'Fahrzeugdaten',
    subtitle: 'Alle Felder sind optional und bleiben lokal gespeichert',
    bodyHtml: `
      <form id="veh-form" class="stack-md" novalidate>
        <div class="field">
          <label for="v-model" class="label-sm text-muted">Modell</label>
          <input id="v-model" type="text" class="input" value="${escapeHtml(v.model)}" placeholder="z. B. BMW E46 320Ci Coupé">
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="v-year" class="label-sm text-muted">Baujahr</label>
            <input id="v-year" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(v.year)}" placeholder="z. B. 2005">
          </div>
          <div class="field">
            <label for="v-km" class="label-sm text-muted">Aktueller km-Stand</label>
            <input id="v-km" type="text" inputmode="numeric" class="input input-mono" value="${v.mileageKm > 0 ? escapeHtml(v.mileageKm) : ''}" placeholder="0">
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="v-engine" class="label-sm text-muted">Motor</label>
            <input id="v-engine" type="text" class="input input-mono" value="${escapeHtml(v.engine)}" placeholder="z. B. M54B22">
          </div>
          <div class="field">
            <label for="v-paint" class="label-sm text-muted">Lackcode / Farbe</label>
            <input id="v-paint" type="text" class="input" value="${escapeHtml(v.paint)}" placeholder="z. B. 354 Titansilber">
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="v-plate" class="label-sm text-muted">Kennzeichen (optional)</label>
            <input id="v-plate" type="text" class="input input-mono" value="${escapeHtml(v.plate)}" placeholder="–">
          </div>
          <div class="field">
            <label for="v-hsn" class="label-sm text-muted">HSN / TSN (optional)</label>
            <input id="v-hsn" type="text" class="input input-mono" value="${escapeHtml(v.hsnTsn)}" placeholder="–">
          </div>
        </div>
        <div class="field">
          <label for="v-vin" class="label-sm text-muted">FIN (optional)</label>
          <input id="v-vin" type="text" class="input input-mono" value="${escapeHtml(v.vin)}" placeholder="–">
        </div>
        <p id="v-err" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="v-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const submit = () => {
        const kmRaw = dialog.querySelector('#v-km').value.trim();
        const km = kmRaw ? parseKmInput(kmRaw) : 0;
        const err = dialog.querySelector('#v-err');
        if (!Number.isFinite(km) || km < 0 || km > 9999999) {
          err.textContent = 'Bitte einen gültigen Kilometerstand eingeben.';
          err.hidden = false;
          return;
        }
        updateState((s) => {
          s.vehicle = {
            model: dialog.querySelector('#v-model').value.trim(),
            year: dialog.querySelector('#v-year').value.trim(),
            engine: dialog.querySelector('#v-engine').value.trim(),
            mileageKm: km,
            paint: dialog.querySelector('#v-paint').value.trim(),
            plate: dialog.querySelector('#v-plate').value.trim(),
            hsnTsn: dialog.querySelector('#v-hsn').value.trim(),
            vin: dialog.querySelector('#v-vin').value.trim(),
          };
        });
        closeModal();
        showToast('Fahrzeugdaten gespeichert.');
      };
      dialog.querySelector('#v-save-btn').addEventListener('click', submit);
      dialog.querySelector('#veh-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function openMaintenanceEntryModal({ entry = null, prefill = null, onSaved } = {}) {
  const state = getState();
  const isEdit = Boolean(entry);
  const src = entry || prefill || {};
  const initKm = src.km != null
    ? src.km
    : (state.vehicle.mileageKm > 0 ? state.vehicle.mileageKm : '');
  const initCost = src.cost != null ? Number(src.cost).toFixed(2).replace('.', ',') : '';
  const selectedIntervalId = src.intervalId || '';

  openModal({
    title: isEdit ? 'Eintrag bearbeiten' : 'Wartung / Arbeit eintragen',
    subtitle: selectedIntervalId ? 'Aktualisiert automatisch die verknüpfte Ampel' : 'Wird im Wartungs-Log & Scheckheft gespeichert',
    bodyHtml: `
      <form id="maint-entry-form" class="stack-md" novalidate>
        <div class="field-grid-2">
          <div class="field">
            <label for="me-date" class="label-sm text-muted">Datum</label>
            <input id="me-date" type="date" class="input input-mono" value="${escapeHtml(src.date || todayISO())}" required>
          </div>
          <div class="field">
            <label for="me-km" class="label-sm text-muted">Kilometerstand</label>
            <input id="me-km" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(initKm)}" placeholder="z. B. 180000">
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="me-cat" class="label-sm text-muted">Kategorie</label>
            <select id="me-cat" class="select">
              <option value="wartung" ${!src.category || src.category === 'wartung' ? 'selected' : ''}>Wartung</option>
              <option value="reparatur" ${src.category === 'reparatur' ? 'selected' : ''}>Reparatur</option>
              <option value="umbau" ${src.category === 'umbau' ? 'selected' : ''}>Umbau</option>
            </select>
          </div>
          <div class="field">
            <label for="me-cost" class="label-sm text-muted">Kosten € (optional)</label>
            <input id="me-cost" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(initCost)}" placeholder="0,00">
          </div>
        </div>
        <div class="field">
          <label for="me-title" class="label-sm text-muted">Titel / Arbeit</label>
          <input id="me-title" type="text" class="input" value="${escapeHtml(src.title || '')}" placeholder="z. B. Motoröl & Filter gewechselt" required>
        </div>
        ${state.intervals.length > 0 ? `
          <div class="field">
            <label for="me-interval" class="label-sm text-muted">Intervall verknüpfen (optional)</label>
            <select id="me-interval" class="select">
              <option value="">— Kein Intervall verknüpfen —</option>
              ${state.intervals.map((it) => `
                <option value="${escapeHtml(it.id)}" ${selectedIntervalId === it.id ? 'selected' : ''}>${escapeHtml(it.title)}</option>
              `).join('')}
            </select>
          </div>
        ` : ''}
        <div class="field">
          <label for="me-note" class="label-sm text-muted">Notiz (optional)</label>
          <textarea id="me-note" rows="3" class="textarea" placeholder="Teile, Normen, Befund, Werkstatt…">${escapeHtml(src.note || '')}</textarea>
        </div>
        <p id="me-err" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="me-save-btn">${icon('checkCircle', 'icon-sm')}<span>${isEdit ? 'Aktualisieren' : 'Speichern'}</span></button>
    `,
    onMount(dialog) {
      const errEl = dialog.querySelector('#me-err');
      const submit = () => {
        const date = dialog.querySelector('#me-date').value.trim();
        const kmRaw = dialog.querySelector('#me-km').value.trim();
        const km = kmRaw ? parseKmInput(kmRaw) : 0;
        const category = dialog.querySelector('#me-cat').value;
        const costRaw = dialog.querySelector('#me-cost').value.trim();
        const title = dialog.querySelector('#me-title').value.trim();
        const intervalId = dialog.querySelector('#me-interval')?.value || null;
        const note = dialog.querySelector('#me-note').value.trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          errEl.textContent = 'Bitte ein gültiges Datum wählen.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(km) || km < 0 || km > 9999999) {
          errEl.textContent = 'Bitte einen gültigen Kilometerstand eingeben.';
          errEl.hidden = false;
          return;
        }
        if (!title) {
          errEl.textContent = 'Bitte einen Titel angeben.';
          errEl.hidden = false;
          return;
        }
        let cost = null;
        if (costRaw) {
          const parsed = parseGermanNumber(costRaw);
          if (!Number.isFinite(parsed) || parsed < 0) {
            errEl.textContent = 'Bitte gültige Kosten eingeben (z. B. 89,50).';
            errEl.hidden = false;
            return;
          }
          cost = Math.round(parsed * 100) / 100;
        }

        updateState((s) => {
          if (isEdit) {
            const idx = s.logbookEntries.findIndex((e) => e.id === entry.id);
            if (idx >= 0) {
              s.logbookEntries[idx] = { ...s.logbookEntries[idx], date, km, category, title, cost, note, intervalId };
            }
          } else {
            s.logbookEntries.push({ id: createId('log'), date, km, category, title, cost, note, intervalId });
          }

          if (intervalId) {
            const target = s.intervals.find((it) => it.id === intervalId);
            if (target) {
              // Nur auf neueren Stand aktualisieren (oder direkt setzen wenn neu)
              const newerDate = !target.lastDoneDate || date >= target.lastDoneDate;
              if (newerDate) target.lastDoneDate = date;
              if (km > 0 && (target.lastDoneKm === null || km >= target.lastDoneKm)) {
                target.lastDoneKm = km;
              }
            }
          }

          if (km > s.vehicle.mileageKm) {
            s.vehicle.mileageKm = km;
          }
        });

        closeModal();
        showToast(intervalId ? 'Eintrag gespeichert & Ampel aktualisiert.' : (isEdit ? 'Eintrag aktualisiert.' : 'Eintrag gespeichert.'));
        if (typeof onSaved === 'function') onSaved();
      };

      dialog.querySelector('#me-save-btn').addEventListener('click', submit);
      dialog.querySelector('#maint-entry-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function openIntervalModal(existing = null) {
  const isEdit = Boolean(existing);
  const item = existing || {
    title: '',
    category: 'motor',
    intervalKm: '',
    intervalMonths: '',
    kind: 'wechsel',
    note: '',
    lastDoneDate: '',
    lastDoneKm: '',
  };

  openModal({
    title: isEdit ? 'Intervall bearbeiten' : 'Eigenes Intervall anlegen',
    bodyHtml: `
      <form id="interval-form" class="stack-md" novalidate>
        <div class="field">
          <label for="iv-title" class="label-sm text-muted">Bezeichnung</label>
          <input id="iv-title" type="text" class="input" value="${escapeHtml(item.title)}" placeholder="z. B. Motoröl & Ölfilter" required>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="iv-cat" class="label-sm text-muted">Kategorie</label>
            <select id="iv-cat" class="select">
              ${INTERVAL_CATEGORIES.map((c) => `
                <option value="${c.id}" ${item.category === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>
              `).join('')}
            </select>
          </div>
          <div class="field">
            <label for="iv-kind" class="label-sm text-muted">Art</label>
            <select id="iv-kind" class="select">
              <option value="wechsel" ${item.kind !== 'kontrolle' ? 'selected' : ''}>Wechsel</option>
              <option value="kontrolle" ${item.kind === 'kontrolle' ? 'selected' : ''}>Kontrolle</option>
            </select>
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="iv-km" class="label-sm text-muted">Intervall km (optional)</label>
            <input id="iv-km" type="text" inputmode="numeric" class="input input-mono" value="${item.intervalKm != null && item.intervalKm !== '' ? escapeHtml(item.intervalKm) : ''}" placeholder="z. B. 15000">
          </div>
          <div class="field">
            <label for="iv-months" class="label-sm text-muted">Intervall Mon. (optional)</label>
            <input id="iv-months" type="text" inputmode="numeric" class="input input-mono" value="${item.intervalMonths != null && item.intervalMonths !== '' ? escapeHtml(item.intervalMonths) : ''}" placeholder="z. B. 12">
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="iv-last-date" class="label-sm text-muted">Zuletzt (Datum, opt.)</label>
            <input id="iv-last-date" type="date" class="input input-mono" value="${escapeHtml(item.lastDoneDate || '')}">
          </div>
          <div class="field">
            <label for="iv-last-km" class="label-sm text-muted">Zuletzt (km, opt.)</label>
            <input id="iv-last-km" type="text" inputmode="numeric" class="input input-mono" value="${item.lastDoneKm != null && item.lastDoneKm !== '' ? escapeHtml(item.lastDoneKm) : ''}" placeholder="leer = offen">
          </div>
        </div>
        <div class="field">
          <label for="iv-note" class="label-sm text-muted">Hinweis (optional)</label>
          <input id="iv-note" type="text" class="input" value="${escapeHtml(item.note || '')}" placeholder="z. B. Spezifikation, Prüfpunkt">
        </div>
        <p id="iv-err" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="iv-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const errEl = dialog.querySelector('#iv-err');
      const submit = () => {
        const title = dialog.querySelector('#iv-title').value.trim();
        if (!title) {
          errEl.textContent = 'Bitte eine Bezeichnung eingeben.';
          errEl.hidden = false;
          return;
        }
        const iKmRaw = dialog.querySelector('#iv-km').value.trim();
        const iMoRaw = dialog.querySelector('#iv-months').value.trim();
        const lDateRaw = dialog.querySelector('#iv-last-date').value.trim();
        const lKmRaw = dialog.querySelector('#iv-last-km').value.trim();

        const intervalKm = iKmRaw ? parseKmInput(iKmRaw) : null;
        const intervalMonths = iMoRaw ? parseKmInput(iMoRaw) : null;
        const lastDoneDate = /^\d{4}-\d{2}-\d{2}$/.test(lDateRaw) ? lDateRaw : null;
        const lastDoneKm = lKmRaw ? parseKmInput(lKmRaw) : null;

        if (intervalKm !== null && (!Number.isFinite(intervalKm) || intervalKm < 1)) {
          errEl.textContent = 'Intervall km muss mindestens 1 sein.';
          errEl.hidden = false;
          return;
        }
        if (intervalMonths !== null && (!Number.isFinite(intervalMonths) || intervalMonths < 1)) {
          errEl.textContent = 'Intervall Monate muss mindestens 1 sein.';
          errEl.hidden = false;
          return;
        }

        const payload = {
          title,
          category: dialog.querySelector('#iv-cat').value,
          kind: dialog.querySelector('#iv-kind').value,
          intervalKm,
          intervalMonths,
          lastDoneDate,
          lastDoneKm: Number.isFinite(lastDoneKm) ? lastDoneKm : null,
          note: dialog.querySelector('#iv-note').value.trim(),
        };

        updateState((s) => {
          if (isEdit) {
            const idx = s.intervals.findIndex((i) => i.id === existing.id);
            if (idx >= 0) s.intervals[idx] = { ...s.intervals[idx], ...payload };
          } else {
            s.intervals.push({ id: createId('iv'), templateKey: null, ...payload });
          }
        });
        closeModal();
        showToast(isEdit ? 'Intervall aktualisiert.' : 'Intervall angelegt.');
      };
      dialog.querySelector('#iv-save-btn').addEventListener('click', submit);
      dialog.querySelector('#interval-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function openSettingsModal() {
  const s = getState();
  openModal({
    title: 'Einstellungen & Daten',
    subtitle: `Schema v${s.schemaVersion} · 100 % lokal im Browser`,
    bodyHtml: `
      <div class="card-sub stack-xs">
        <div class="row-between">
          <span class="body-sm text-muted">Intervalle</span>
          <span class="mono-sm">${s.intervals.length}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Tutorials</span>
          <span class="mono-sm">${s.tutorials.length}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Wartungen / Einträge</span>
          <span class="mono-sm">${s.logbookEntries.length}</span>
        </div>
      </div>

      <div class="stack-sm">
        <button type="button" class="btn btn-secondary btn-full" id="set-veh-btn">
          ${icon('car', 'icon-sm')}<span>Fahrzeugdaten bearbeiten</span>
        </button>
        <button type="button" class="btn btn-primary btn-full" id="set-json-exp">
          ${icon('backup', 'icon-sm')}<span>JSON-Backup exportieren</span>
        </button>
        <label class="btn btn-secondary btn-full" for="set-json-imp">
          ${icon('upload', 'icon-sm')}<span>JSON-Backup importieren</span>
        </label>
        <input id="set-json-imp" type="file" accept="application/json,.json" hidden>
        <button type="button" class="btn btn-secondary btn-full" id="set-csv-exp">
          ${icon('download', 'icon-sm')}<span>CSV-Export (Excel / Werkstatt)</span>
        </button>
      </div>

      <div style="border-top:1px solid var(--outline-variant);padding-top:12px">
        <button type="button" class="btn btn-danger btn-full" id="set-reset-btn">
          ${icon('reset', 'icon-sm')}<span>Alle Daten zurücksetzen (Werkseinstellung)</span>
        </button>
      </div>
      <p id="set-err" class="form-error" hidden></p>
    `,
    footerHtml: `<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Schließen</button>`,
    onMount(dialog) {
      const errEl = dialog.querySelector('#set-err');
      dialog.querySelector('#set-veh-btn').addEventListener('click', () => {
        closeModal();
        openVehicleModal();
      });
      dialog.querySelector('#set-json-exp').addEventListener('click', triggerJsonBackupExport);
      dialog.querySelector('#set-csv-exp').addEventListener('click', triggerCsvExport);
      dialog.querySelector('#set-json-imp').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const res = importBackupJson(text);
          if (!res.ok) {
            errEl.textContent = res.error;
            errEl.hidden = false;
            showToast(res.error, 'error', 4000);
            return;
          }
          closeModal();
          showToast(res.migratedFromV1 ? 'Altes Backup (v1) erfolgreich importiert.' : 'JSON-Backup importiert.');
        } catch {
          errEl.textContent = 'Datei konnte nicht gelesen werden.';
          errEl.hidden = false;
        } finally {
          e.target.value = '';
        }
      });
      dialog.querySelector('#set-reset-btn').addEventListener('click', () => {
        openConfirmModal({
          title: 'Alle Daten zurücksetzen?',
          message: 'Fahrzeugdaten, Intervalle, Tutorials und Wartungen werden unwiderruflich auf den komplett leeren Ausgangszustand zurückgesetzt.',
          confirmLabel: 'Komplett leeren',
          danger: true,
          onConfirm() {
            resetAllData();
            showToast('App auf Werkseinstellung zurückgesetzt.');
          },
        });
      });
    },
  });
}
