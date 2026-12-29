import { icon } from './icons.js';
import { escapeHtml, formatBytes, formatDateDE, formatKm, formatEuro, parseGermanNumber, parseKmInput, todayISO } from './format.js';
import { exportBackupJson, importBackupJson, markBackupExported, resetToDefaults, getState, getReferencedImageIds } from './store.js';
import { cleanupOrphanedImages, getStorageUsage } from './imageDb.js';
import { stopActiveVoiceDictation, voiceButtonHtml, voiceStatusHtml, wireVoiceButtons } from './voiceInput.js';

let activeModalClose = null;

export function showToast(message, variant = 'ok', durationMs = 2800) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${variant === 'error' ? 'toast-error' : 'toast-ok'}`;
  el.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(variant === 'error' ? 'alert' : 'checkCircle', 'icon-sm')}<span>${escapeHtml(message)}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) {
    root.removeChild(root.firstElementChild);
  }
  window.setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(4px)';
    el.style.transition = 'opacity 150ms ease, transform 150ms ease';
    window.setTimeout(() => el.remove(), 160);
  }, durationMs);
}

export function closeModal() {
  stopActiveVoiceDictation();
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
  if (e.key === 'Escape') {
    closeModal();
  }
}

export function openModal({ title, subtitle = '', bodyHtml, footerHtml = '', onMount, onClose }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  activeModalClose = onClose || null;
  root.hidden = false;
  root.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header">
        <div class="stack-sm" style="gap:2px">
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

  if (typeof onMount === 'function') {
    onMount(root.querySelector('.modal-dialog'));
  }

  const firstInput = root.querySelector('input, textarea, select, button.btn-primary');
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

export function openCompleteMaintenanceModal(item, currentKm, onSubmit) {
  const defaultCost = item.parts.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
  openModal({
    title: 'Als erledigt protokollieren',
    subtitle: item.title,
    bodyHtml: `
      <form id="complete-maint-form" class="stack-md" novalidate>
        <div class="field-grid-2">
          <div class="field">
            <label for="cm-date" class="label-md text-muted">Datum</label>
            <input id="cm-date" name="date" type="date" class="input input-mono" value="${todayISO()}" required>
          </div>
          <div class="field">
            <label for="cm-km" class="label-md text-muted">Kilometerstand</label>
            <input id="cm-km" name="km" type="text" inputmode="numeric" class="input input-mono" value="${currentKm}" required>
          </div>
        </div>
        <div class="field">
          <label for="cm-cost" class="label-md text-muted">Kosten (€)</label>
          <input id="cm-cost" name="cost" type="text" inputmode="decimal" class="input input-mono" value="${defaultCost.toFixed(2).replace('.', ',')}" placeholder="0,00" required>
        </div>
        <div class="field">
          <div class="field-label-row">
            <label for="cm-note" class="label-md text-muted">Notiz (Teile, Befund, Drehmomente)</label>
            ${voiceButtonHtml('cm-note', 'Diktieren')}
          </div>
          <textarea id="cm-note" name="note" rows="3" class="textarea" placeholder="z. B. ${escapeHtml(item.summary)}"></textarea>
          ${voiceStatusHtml('cm-note')}
        </div>
        <p id="cm-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="cm-save-btn">${icon('checkCircle', 'icon-sm')}<span>Speichern &amp; Reset</span></button>
    `,
    onMount(dialog) {
      wireVoiceButtons(dialog);
      const form = dialog.querySelector('#complete-maint-form');
      const errEl = dialog.querySelector('#cm-error');
      const saveBtn = dialog.querySelector('#cm-save-btn');

      const submit = () => {
        const dateVal = form.date.value.trim();
        const kmVal = parseKmInput(form.km.value);
        const costVal = parseGermanNumber(form.cost.value);
        const noteVal = form.note.value.trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
          errEl.textContent = 'Bitte ein gültiges Datum wählen.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(kmVal) || kmVal < 0 || kmVal > 9999999) {
          errEl.textContent = 'Bitte einen gültigen Kilometerstand eingeben.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(costVal) || costVal < 0) {
          errEl.textContent = 'Bitte gültige Kosten eingeben (z. B. 77,60).';
          errEl.hidden = false;
          return;
        }
        errEl.hidden = true;
        closeModal();
        onSubmit({ date: dateVal, km: kmVal, cost: Math.round(costVal * 100) / 100, note: noteVal });
      };

      saveBtn.addEventListener('click', submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function openLogEntryModal({ entry = null, currentKm = 180000, onSubmit }) {
  const isEdit = Boolean(entry);
  openModal({
    title: isEdit ? 'Eintrag bearbeiten' : 'Neuer Scheckheft-Eintrag',
    bodyHtml: `
      <form id="log-entry-form" class="stack-md" novalidate>
        <div class="field-grid-2">
          <div class="field">
            <label for="le-date" class="label-md text-muted">Datum</label>
            <input id="le-date" name="date" type="date" class="input input-mono" value="${escapeHtml(isEdit ? entry.date : todayISO())}" required>
          </div>
          <div class="field">
            <label for="le-km" class="label-md text-muted">Kilometerstand</label>
            <input id="le-km" name="km" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(isEdit ? entry.km : currentKm)}" required>
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="le-category" class="label-md text-muted">Kategorie</label>
            <select id="le-category" name="category" class="select">
              <option value="wartung" ${entry?.category === 'wartung' || !isEdit ? 'selected' : ''}>Wartung</option>
              <option value="reparatur" ${entry?.category === 'reparatur' ? 'selected' : ''}>Reparatur</option>
              <option value="umbau" ${entry?.category === 'umbau' ? 'selected' : ''}>Umbau</option>
            </select>
          </div>
          <div class="field">
            <label for="le-cost" class="label-md text-muted">Kosten (€)</label>
            <input id="le-cost" name="cost" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(isEdit ? entry.cost.toFixed(2).replace('.', ',') : '')}" placeholder="0,00" required>
          </div>
        </div>
        <div class="field">
          <label for="le-title" class="label-md text-muted">Titel / Arbeit</label>
          <input id="le-title" name="title" type="text" class="input" value="${escapeHtml(isEdit ? entry.title : '')}" placeholder="z. B. Bremsbeläge VA gewechselt" required>
        </div>
        <div class="field">
          <div class="field-label-row">
            <label for="le-note" class="label-md text-muted">Details / Notiz</label>
            ${voiceButtonHtml('le-note', 'Diktieren')}
          </div>
          <textarea id="le-note" name="note" rows="3" class="textarea" placeholder="Teilenummern, Werkstätten, Besonderheiten…">${escapeHtml(isEdit ? entry.note : '')}</textarea>
          ${voiceStatusHtml('le-note')}
        </div>
        <p id="le-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="le-save-btn">${icon('save', 'icon-sm')}<span>${isEdit ? 'Aktualisieren' : 'Eintrag speichern'}</span></button>
    `,
    onMount(dialog) {
      wireVoiceButtons(dialog);
      const form = dialog.querySelector('#log-entry-form');
      const errEl = dialog.querySelector('#le-error');
      const saveBtn = dialog.querySelector('#le-save-btn');

      const submit = () => {
        const dateVal = form.date.value.trim();
        const kmVal = parseKmInput(form.km.value);
        const categoryVal = form.category.value;
        const costVal = parseGermanNumber(form.cost.value || '0');
        const titleVal = form.title.value.trim();
        const noteVal = form.note.value.trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
          errEl.textContent = 'Bitte ein gültiges Datum wählen.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(kmVal) || kmVal < 0 || kmVal > 9999999) {
          errEl.textContent = 'Bitte einen gültigen Kilometerstand eingeben.';
          errEl.hidden = false;
          return;
        }
        if (!titleVal) {
          errEl.textContent = 'Bitte einen Titel angeben.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(costVal) || costVal < 0) {
          errEl.textContent = 'Bitte gültige Kosten eingeben (z. B. 125,50).';
          errEl.hidden = false;
          return;
        }
        errEl.hidden = true;
        closeModal();
        onSubmit({
          date: dateVal,
          km: kmVal,
          category: categoryVal,
          cost: Math.round(costVal * 100) / 100,
          title: titleVal,
          note: noteVal,
        });
      };

      saveBtn.addEventListener('click', submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function triggerJsonBackupDownload() {
  try {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meine-garage-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    markBackupExported();
    showToast('JSON-Backup wurde heruntergeladen.');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Backup-Datei konnte nicht erstellt werden.' };
  }
}

export function openImageLightbox({ src, title = 'Vorschau', subtitle = '', filename = 'beleg.jpg' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  let zoomed = false;
  activeModalClose = null;
  root.hidden = false;
  root.innerHTML = `
    <div class="lightbox-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="lightbox-bar">
        <div class="stack-sm" style="gap:2px;min-width:0">
          <span class="headline-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(title)}</span>
          ${subtitle ? `<span class="body-sm text-muted">${escapeHtml(subtitle)}</span>` : ''}
        </div>
        <div class="row-center" style="flex-shrink:0">
          <button type="button" class="btn-icon btn-icon-sm" id="lb-zoom-btn" aria-label="Zoom umschalten">
            ${icon('zoomIn', 'icon-sm')}
          </button>
          <a href="${escapeHtml(src)}" download="${escapeHtml(filename)}" class="btn-icon btn-icon-sm" aria-label="Bild herunterladen">
            ${icon('download', 'icon-sm')}
          </a>
          <button type="button" class="btn-icon btn-icon-sm" data-modal-close aria-label="Vorschau schließen">
            ${icon('close', 'icon-sm')}
          </button>
        </div>
      </div>
      <div class="lightbox-stage" id="lb-stage">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(title)}" class="lightbox-img" id="lb-img">
      </div>
    </div>
  `;

  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };
  root.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });
  const img = root.querySelector('#lb-img');
  const stage = root.querySelector('#lb-stage');
  const toggleZoom = () => {
    zoomed = !zoomed;
    img.classList.toggle('is-zoomed', zoomed);
    stage.classList.toggle('is-zoomed', zoomed);
  };
  root.querySelector('#lb-zoom-btn')?.addEventListener('click', toggleZoom);
  img?.addEventListener('click', toggleZoom);
  document.addEventListener('keydown', onModalKeyDown);
}

export function openMoreMenuSheet({ activeTab, counts, onNavigate, onOpenBackup, onOpenQr }) {
  const items = [
    { id: 'setup', hash: '#setup', label: 'Reifen & Setup', desc: counts.activeWheelLabel, iconName: 'wheel' },
    { id: 'belege', hash: '#belege', label: 'Belege-Tresor', desc: `${counts.docs} Belege & Gutachten`, iconName: 'folder' },
    { id: 'studio', hash: '#studio', label: 'KI-Umbau-Studio', desc: `${counts.presets} Vorlagen · Prompt-Baukasten`, iconName: 'sparkles' },
  ];

  openModal({
    title: 'Weitere Module',
    subtitle: 'Offline gespeichert · 0 € laufende Kosten',
    bodyHtml: `
      <div class="stack-sm">
        ${items.map((it) => `
          <button type="button" class="card-interactive ${activeTab === it.id ? 'is-active-nav' : ''}" data-more-nav="${it.hash}">
            <div class="row-center" style="gap:12px;min-width:0">
              <div class="status-icon-box neutral-icon">
                ${icon(it.iconName, 'icon-md')}
              </div>
              <div class="stack-sm" style="gap:2px;min-width:0;text-align:left">
                <span class="title-md">${escapeHtml(it.label)}</span>
                <span class="body-sm text-muted">${escapeHtml(it.desc)}</span>
              </div>
            </div>
            <span class="text-primary">${icon('chevronRight', 'icon-md')}</span>
          </button>
        `).join('')}

        <button type="button" class="card-interactive" id="more-qr-btn">
          <div class="row-center" style="gap:12px;min-width:0">
            <div class="status-icon-box neutral-icon">
              ${icon('qrCode', 'icon-md')}
            </div>
            <div class="stack-sm" style="gap:2px;min-width:0;text-align:left">
              <span class="title-md">QR-Code erstellen</span>
              <span class="body-sm text-muted">Steckbrief, Notfall/TÜV &amp; Teilekiste</span>
            </div>
          </div>
          <span class="text-primary">${icon('chevronRight', 'icon-md')}</span>
        </button>

        <button type="button" class="card-interactive" id="more-backup-btn">
          <div class="row-center" style="gap:12px;min-width:0">
            <div class="status-icon-box neutral-icon">
              ${icon('backup', 'icon-md')}
            </div>
            <div class="stack-sm" style="gap:2px;min-width:0;text-align:left">
              <span class="title-md">Backup &amp; Speicher</span>
              <span class="body-sm text-muted">${escapeHtml(counts.backupText)}</span>
            </div>
          </div>
          <span class="text-primary">${icon('chevronRight', 'icon-md')}</span>
        </button>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Schließen</button>`,
    onMount(dialog) {
      dialog.querySelectorAll('[data-more-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.moreNav;
          closeModal();
          onNavigate(target);
        });
      });
      dialog.querySelector('#more-qr-btn')?.addEventListener('click', () => {
        closeModal();
        if (typeof onOpenQr === 'function') onOpenQr();
      });
      dialog.querySelector('#more-backup-btn')?.addEventListener('click', () => {
        closeModal();
        onOpenBackup();
      });
    },
  });
}

export async function openBackupModal(onDataChanged) {
  const usage = await getStorageUsage();
  const state = getState();
  const totalCost = state.logbookEntries.reduce((sum, e) => sum + (Number(e.cost) || 0), 0);
  const lastBackupText = state.lastBackupAt
    ? formatDateDE(state.lastBackupAt.slice(0, 10))
    : 'Noch nie';

  openModal({
    title: 'Backup & Speicher',
    subtitle: `Schema v${state.schemaVersion} · lokal im Browser gespeichert`,
    bodyHtml: `
      <div class="card-sub stack-sm">
        <div class="row-between">
          <span class="body-sm text-muted">Fahrzeug</span>
          <span class="mono-sm">${escapeHtml(state.vehicle.engineCode)} · ${formatKm(state.vehicle.mileageKm)}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Letztes Backup</span>
          <span class="mono-sm">${escapeHtml(lastBackupText)}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Scheckheft-Einträge</span>
          <span class="mono-sm">${state.logbookEntries.length} (${formatEuro(totalCost)})</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Tankstopps / Fixkosten</span>
          <span class="mono-sm">${(state.fuelEntries || []).length} / ${(state.fixedCosts || []).length}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Presets / Belege</span>
          <span class="mono-sm">${state.modPresets.length} / ${(state.documents || []).length}</span>
        </div>
        <div class="row-between">
          <span class="body-sm text-muted">Bildspeicher (IndexedDB)</span>
          <span class="mono-sm">${usage.count} Bilder · ${formatBytes(usage.totalBytes)}</span>
        </div>
      </div>

      <p class="body-sm text-muted">
        Das JSON-Backup sichert Fahrzeug, Wartungen, Scheckheft, Tank-Log, Fixkosten, Reifen-Setups, Spickzettel, Presets und Beleg-Metadaten. Komprimierte Bilder liegen separat in IndexedDB.
      </p>

      <div class="stack-sm">
        <button type="button" class="btn btn-primary btn-full" id="backup-export-btn">
          ${icon('backup', 'icon-sm')}<span>JSON-Backup exportieren</span>
        </button>

        <label class="btn btn-secondary btn-full" for="backup-import-input">
          ${icon('upload', 'icon-sm')}<span>JSON-Backup importieren</span>
        </label>
        <input id="backup-import-input" type="file" accept="application/json,.json" hidden>

        <button type="button" class="btn btn-danger btn-full btn-sm" id="backup-reset-btn">
          ${icon('reset', 'icon-sm')}<span>Auf Standarddaten zurücksetzen</span>
        </button>
      </div>
      <p id="backup-error" class="form-error" hidden></p>
    `,
    footerHtml: `<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Schließen</button>`,
    onMount(dialog) {
      const errEl = dialog.querySelector('#backup-error');

      dialog.querySelector('#backup-export-btn').addEventListener('click', () => {
        const res = triggerJsonBackupDownload();
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
        } else {
          closeModal();
          if (typeof onDataChanged === 'function') onDataChanged();
        }
      });

      dialog.querySelector('#backup-import-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const result = importBackupJson(text);
          if (!result.ok) {
            errEl.textContent = result.error;
            errEl.hidden = false;
            showToast(result.error, 'error', 4200);
            return;
          }
          await cleanupOrphanedImages(getReferencedImageIds(result.state));
          closeModal();
          showToast('Backup erfolgreich importiert.');
          if (typeof onDataChanged === 'function') onDataChanged();
        } catch {
          errEl.textContent = 'Die ausgewählte Datei konnte nicht gelesen werden.';
          errEl.hidden = false;
        } finally {
          e.target.value = '';
        }
      });

      dialog.querySelector('#backup-reset-btn').addEventListener('click', () => {
        openConfirmModal({
          title: 'Standarddaten laden?',
          message: 'Alle lokalen Änderungen an Kilometerstand, Wartungen, Scheckheft, Tank-Log, Setup, Belegen und Presets werden auf den Ausgangszustand (BMW E46 320Ci) zurückgesetzt.',
          confirmLabel: 'Zurücksetzen',
          danger: true,
          onConfirm: async () => {
            resetToDefaults();
            await cleanupOrphanedImages(getReferencedImageIds());
            showToast('Standarddaten wiederhergestellt.');
            if (typeof onDataChanged === 'function') onDataChanged();
          },
        });
      });
    },
  });
}
