import { icon } from './icons.js';
import { copyToClipboard } from './clipboard.js';
import { escapeHtml, formatDateDE, formatKm, parseGermanNumber, parseKmInput } from './format.js';
import { createId, updateState } from './store.js';
import { openConfirmModal, openModal, showToast } from './uiOverlays.js';
import { openQrGeneratorModal } from './qrCode.js';

let selectedSeason = null; // 'sommer' | 'winter'
let specGroupFilter = 'alle';

const GROUP_LABELS = {
  fluessigkeiten: 'Flüssigkeiten',
  teile: 'Teile',
  drehmomente: 'Drehmomente',
};

function treadStatusClass(mm) {
  if (mm < 1.6) return 'status-due';
  if (mm < 3.0) return 'status-warn';
  return 'status-ok';
}

export function getSetupHeader(state) {
  const active = state.wheelSetups?.active === 'winter' ? 'Winter' : 'Sommer';
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('wheel', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Reifen &amp; Setup</span>
        <span class="header-subtitle">${escapeHtml(state.vehicle.engineCode)} · ${active} aktiv</span>
      </div>
    </div>
    <span class="badge-mono">${active}</span>
  `;
}

function openWheelEditModal(season, setup, onSave) {
  const label = season === 'winter' ? 'Winter-Setup' : 'Sommer-Setup';
  const fmtDec = (n) => (Number.isFinite(n) ? String(n).replace('.', ',') : '0');

  openModal({
    title: `${label} bearbeiten`,
    bodyHtml: `
      <form id="wheel-edit-form" class="stack-md" novalidate>
        <div class="field">
          <label for="we-rim" class="label-md text-muted">Felgenmodell</label>
          <input id="we-rim" name="rimModel" type="text" class="input" value="${escapeHtml(setup.rimModel)}" required>
        </div>
        <div class="field">
          <label for="we-dim" class="label-md text-muted">Dimension &amp; ET</label>
          <input id="we-dim" name="dimension" type="text" class="input input-mono" value="${escapeHtml(setup.dimension)}" placeholder="z. B. 8x18 ET34 / 9x18 ET37">
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="we-brand" class="label-md text-muted">Reifenmarke</label>
            <input id="we-brand" name="tireBrand" type="text" class="input" value="${escapeHtml(setup.tireBrand)}">
          </div>
          <div class="field">
            <label for="we-dot" class="label-md text-muted">DOT</label>
            <input id="we-dot" name="dot" type="text" class="input input-mono" value="${escapeHtml(setup.dot)}" placeholder="1225">
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="we-sf" class="label-md text-muted">Spurplatten VA (mm)</label>
            <input id="we-sf" name="spacerFrontMm" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.spacerFrontMm)}">
          </div>
          <div class="field">
            <label for="we-sr" class="label-md text-muted">Spurplatten HA (mm)</label>
            <input id="we-sr" name="spacerRearMm" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.spacerRearMm)}">
          </div>
        </div>

        <div class="stack-sm">
          <span class="label-md text-muted">Profiltiefe (mm)</span>
          <div class="tread-edit-grid">
            <div class="field">
              <label for="we-vl" class="label-sm text-muted">VL</label>
              <input id="we-vl" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.tread?.vl)}">
            </div>
            <div class="field">
              <label for="we-vr" class="label-sm text-muted">VR</label>
              <input id="we-vr" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.tread?.vr)}">
            </div>
            <div class="field">
              <label for="we-hl" class="label-sm text-muted">HL</label>
              <input id="we-hl" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.tread?.hl)}">
            </div>
            <div class="field">
              <label for="we-hr" class="label-sm text-muted">HR</label>
              <input id="we-hr" type="text" inputmode="decimal" class="input input-mono" value="${fmtDec(setup.tread?.hr)}">
            </div>
          </div>
        </div>

        <div class="field-grid-2">
          <div class="field">
            <label for="we-torque" class="label-md text-muted">Drehmoment (Nm)</label>
            <input id="we-torque" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(setup.torqueNm)}">
          </div>
          <div class="field">
            <label for="we-km" class="label-md text-muted">Umstecken bei km</label>
            <input id="we-km" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(setup.lastSwapKm)}">
          </div>
        </div>
        <div class="field">
          <label for="we-date" class="label-md text-muted">Letztes Umstecken (Datum)</label>
          <input id="we-date" type="date" class="input input-mono" value="${escapeHtml(setup.lastSwapDate)}">
        </div>
        <div class="field">
          <label for="we-note" class="label-md text-muted">Notiz (Luftdruck, Besonderheiten)</label>
          <input id="we-note" type="text" class="input" value="${escapeHtml(setup.note || '')}">
        </div>
        <p id="we-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="we-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const errEl = dialog.querySelector('#we-error');
      const numOrZero = (sel) => {
        const val = parseGermanNumber(dialog.querySelector(sel).value || '0');
        return Number.isFinite(val) && val >= 0 ? val : 0;
      };
      const submit = () => {
        const rimModel = dialog.querySelector('#we-rim').value.trim();
        if (!rimModel) {
          errEl.textContent = 'Bitte ein Felgenmodell angeben.';
          errEl.hidden = false;
          return;
        }
        const dateVal = dialog.querySelector('#we-date').value.trim();
        const torqueVal = parseKmInput(dialog.querySelector('#we-torque').value || '120');
        const kmVal = parseKmInput(dialog.querySelector('#we-km').value || '0');
        onSave({
          rimModel,
          dimension: dialog.querySelector('#we-dim').value.trim(),
          tireBrand: dialog.querySelector('#we-brand').value.trim(),
          dot: dialog.querySelector('#we-dot').value.trim(),
          spacerFrontMm: numOrZero('#we-sf'),
          spacerRearMm: numOrZero('#we-sr'),
          tread: {
            vl: Math.round(numOrZero('#we-vl') * 10) / 10,
            vr: Math.round(numOrZero('#we-vr') * 10) / 10,
            hl: Math.round(numOrZero('#we-hl') * 10) / 10,
            hr: Math.round(numOrZero('#we-hr') * 10) / 10,
          },
          torqueNm: Number.isFinite(torqueVal) && torqueVal > 0 ? torqueVal : 120,
          lastSwapDate: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : setup.lastSwapDate,
          lastSwapKm: Number.isFinite(kmVal) && kmVal >= 0 ? kmVal : setup.lastSwapKm,
          retorqueDone: setup.retorqueDone,
          note: dialog.querySelector('#we-note').value.trim(),
        });
      };
      dialog.querySelector('#we-save-btn').addEventListener('click', submit);
      dialog.querySelector('#wheel-edit-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

function openSpecModal(existing = null, onSave) {
  const isEdit = Boolean(existing);
  openModal({
    title: isEdit ? 'Spickzettel bearbeiten' : 'Neuer Spickzettel-Eintrag',
    bodyHtml: `
      <form id="spec-form" class="stack-md" novalidate>
        <div class="field">
          <label for="sp-group" class="label-md text-muted">Gruppe</label>
          <select id="sp-group" class="select">
            <option value="fluessigkeiten" ${!isEdit || existing?.group === 'fluessigkeiten' ? 'selected' : ''}>Flüssigkeiten</option>
            <option value="teile" ${existing?.group === 'teile' ? 'selected' : ''}>Teile</option>
            <option value="drehmomente" ${existing?.group === 'drehmomente' ? 'selected' : ''}>Drehmomente</option>
          </select>
        </div>
        <div class="field">
          <label for="sp-label" class="label-md text-muted">Bezeichnung</label>
          <input id="sp-label" type="text" class="input" value="${escapeHtml(isEdit ? existing.label : '')}" placeholder="z. B. Motoröl (M54B22)" required>
        </div>
        <div class="field">
          <label for="sp-value" class="label-md text-muted">Wert / Norm / Füllmenge</label>
          <input id="sp-value" type="text" class="input input-mono" value="${escapeHtml(isEdit ? existing.value : '')}" placeholder="z. B. 6,5 L · 5W-40 LL-01" required>
        </div>
        <div class="field">
          <label for="sp-part" class="label-md text-muted">Teilenummer (optional, kopierbar)</label>
          <input id="sp-part" type="text" class="input input-mono" value="${escapeHtml(isEdit ? existing.partNo : '')}" placeholder="z. B. HU 925/4 x">
        </div>
        <div class="field">
          <label for="sp-note" class="label-md text-muted">Hinweis (optional)</label>
          <input id="sp-note" type="text" class="input" value="${escapeHtml(isEdit ? existing.note : '')}" placeholder="z. B. nur bei kaltem Motor">
        </div>
        <p id="sp-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="sp-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const errEl = dialog.querySelector('#sp-error');
      const submit = () => {
        const label = dialog.querySelector('#sp-label').value.trim();
        const value = dialog.querySelector('#sp-value').value.trim();
        if (!label || !value) {
          errEl.textContent = 'Bitte Bezeichnung und Wert angeben.';
          errEl.hidden = false;
          return;
        }
        onSave({
          group: dialog.querySelector('#sp-group').value,
          label,
          value,
          partNo: dialog.querySelector('#sp-part').value.trim(),
          note: dialog.querySelector('#sp-note').value.trim(),
        });
      };
      dialog.querySelector('#sp-save-btn').addEventListener('click', submit);
      dialog.querySelector('#spec-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function renderSetupView(main, state) {
  const ws = state.wheelSetups;
  if (!selectedSeason) selectedSeason = ws.active;
  const isActive = ws.active === selectedSeason;
  const setup = ws[selectedSeason];
  const tread = setup.tread || { vl: 0, vr: 0, hl: 0, hr: 0 };

  const specItems = state.specSheet || [];
  const filteredSpecs = specGroupFilter === 'alle'
    ? specItems
    : specItems.filter((s) => s.group === specGroupFilter);

  const fmtMm = (v) => `${Number(v || 0).toFixed(1).replace('.', ',')} mm`;
  const retorqueWarn = isActive && !setup.retorqueDone;

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- Saison-Umschalter -->
      <section class="section" aria-label="Reifen-Setup auswählen">
        <div class="season-switch">
          <button type="button" class="season-tab" data-season="sommer" aria-pressed="${selectedSeason === 'sommer'}">
            <span>Sommer</span>
            ${ws.active === 'sommer' ? '<span class="badge-dot" style="background:var(--primary)" aria-label="Aktiv"></span>' : ''}
          </button>
          <button type="button" class="season-tab" data-season="winter" aria-pressed="${selectedSeason === 'winter'}">
            <span>Winter</span>
            ${ws.active === 'winter' ? '<span class="badge-dot" style="background:var(--primary)" aria-label="Aktiv"></span>' : ''}
          </button>
        </div>

        <button type="button" class="card-interactive" id="open-qr-setup-btn">
          <div class="row-center" style="gap:12px">
            <div class="status-icon-box neutral-icon">${icon('qrCode', 'icon-md')}</div>
            <div class="stack-sm" style="gap:1px">
              <span class="title-md">QR-Code erstellen</span>
              <span class="body-sm text-muted">Steckbrief, Notfall/TÜV oder Teilekiste (PNG)</span>
            </div>
          </div>
          <span class="text-primary">${icon('chevronRight', 'icon-md')}</span>
        </button>

        <!-- Setup-Karte -->
        <article class="card card-pad stack-lg">
          <div class="row-between" style="align-items:flex-start;gap:10px">
            <div class="stack-sm" style="gap:2px;min-width:0">
              <h1 class="headline-md">${escapeHtml(setup.rimModel)}</h1>
              <span class="mono-sm text-secondary">${escapeHtml(setup.dimension)}</span>
            </div>
            ${isActive
              ? `<span class="badge badge-cat-umbau">Aktiv montiert</span>`
              : `<button type="button" class="btn btn-primary btn-sm" id="set-active-wheel-btn">Aktiv setzen</button>`
            }
          </div>

          <div class="specs-grid-2">
            <div class="card-sub stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Reifen</span>
              <span class="body-md" style="font-weight:600">${escapeHtml(setup.tireBrand || '–')}</span>
            </div>
            <div class="card-sub stack-sm" style="gap:2px">
              <span class="label-sm text-muted">DOT</span>
              <span class="mono-md">${escapeHtml(setup.dot || '–')}</span>
            </div>
            <div class="card-sub stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Spurplatten</span>
              <span class="mono-md tabular-nums">VA ${setup.spacerFrontMm} · HA ${setup.spacerRearMm} mm</span>
            </div>
            <div class="card-sub stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Drehmoment</span>
              <span class="mono-md text-primary tabular-nums">${setup.torqueNm} Nm</span>
            </div>
          </div>

          <div class="card-sub row-between">
            <div class="stack-sm" style="gap:2px">
              <span class="label-sm text-muted">Letztes Umstecken</span>
              <span class="mono-sm">${formatDateDE(setup.lastSwapDate)} · ${formatKm(setup.lastSwapKm)}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="edit-wheel-btn">
              ${icon('edit', 'icon-sm')}<span>Bearbeiten</span>
            </button>
          </div>

          <!-- 4-Rad Profiltiefe -->
          <div class="stack-sm">
            <span class="label-md text-muted">Profiltiefe pro Rad</span>
            <div class="tread-grid">
              ${[
                ['VL', tread.vl],
                ['VR', tread.vr],
                ['HL', tread.hl],
                ['HR', tread.hr],
              ].map(([pos, mm]) => `
                <div class="tread-tile ${treadStatusClass(mm)}">
                  <span class="label-sm">${pos}</span>
                  <span class="mono-md tabular-nums">${fmtMm(mm)}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Toggle Nachziehen -->
          <button type="button" id="toggle-retorque-btn" class="retorque-toggle ${retorqueWarn ? 'is-warn' : ''}" aria-pressed="${setup.retorqueDone}">
            <div class="stack-sm" style="gap:2px;text-align:left">
              <span class="body-md" style="font-weight:600">Nachziehen nach 50–100 km</span>
              <span class="body-sm text-muted">${setup.retorqueDone ? `Erledigt (${setup.torqueNm} Nm geprüft)` : 'Noch offen — bitte Radschrauben kontrollieren!'}</span>
            </div>
            <span class="badge ${setup.retorqueDone ? 'status-ok' : 'status-warn'}">
              <span class="badge-dot" aria-hidden="true"></span>
              <span>${setup.retorqueDone ? 'Erledigt' : 'Offen'}</span>
            </span>
          </button>

          ${setup.note ? `<p class="body-sm text-muted">${escapeHtml(setup.note)}</p>` : ''}
        </article>
      </section>

      <!-- Flüssigkeiten- & Teile-Spickzettel -->
      <section class="section" aria-labelledby="spec-sheet-heading">
        <div class="section-header">
          <h2 id="spec-sheet-heading" class="headline-md">Spickzettel (${escapeHtml(state.vehicle.engineCode)})</h2>
          <button type="button" class="btn btn-secondary btn-sm" id="add-spec-btn">
            ${icon('plus', 'icon-sm')}<span>Eintrag</span>
          </button>
        </div>

        <div class="chip-row" role="tablist" aria-label="Spickzettel filtern">
          ${[
            ['alle', 'Alle', specItems.length],
            ['fluessigkeiten', 'Flüssigkeiten', specItems.filter((s) => s.group === 'fluessigkeiten').length],
            ['teile', 'Teile', specItems.filter((s) => s.group === 'teile').length],
            ['drehmomente', 'Nm', specItems.filter((s) => s.group === 'drehmomente').length],
          ].map(([k, lbl, cnt]) => `
            <button type="button" class="chip chip-solid" data-spec-filter="${k}" aria-pressed="${specGroupFilter === k}">
              <span>${lbl}</span>
              <span class="mono-sm" style="opacity:0.8">${cnt}</span>
            </button>
          `).join('')}
        </div>

        <div class="list-card">
          ${filteredSpecs.length === 0 ? `
            <div class="empty-state" style="border:none">
              <p class="body-sm">Keine Einträge in dieser Gruppe.</p>
            </div>
          ` : filteredSpecs.map((sp) => `
            <div class="spec-list-row">
              <div class="stack-sm" style="gap:3px;min-width:0;flex:1">
                <div class="row-between" style="align-items:flex-start;gap:8px">
                  <span class="body-md" style="font-weight:600">${escapeHtml(sp.label)}</span>
                  <span class="badge badge-cat-wartung">${escapeHtml(GROUP_LABELS[sp.group] || sp.group)}</span>
                </div>
                <span class="mono-sm text-primary">${escapeHtml(sp.value)}</span>
                ${sp.note ? `<span class="body-sm text-muted">${escapeHtml(sp.note)}</span>` : ''}
                <div class="row-center" style="margin-top:4px;gap:6px;flex-wrap:wrap">
                  ${sp.partNo ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-copy-part="${escapeHtml(sp.partNo)}">
                      ${icon('copy', 'icon-sm')}<span>${escapeHtml(sp.partNo)}</span>
                    </button>
                  ` : ''}
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-spec="${escapeHtml(sp.id)}">
                    ${icon('edit', 'icon-sm')}<span>Ändern</span>
                  </button>
                  <button type="button" class="btn-icon btn-icon-sm" data-del-spec="${escapeHtml(sp.id)}" aria-label="${escapeHtml(sp.label)} löschen">
                    ${icon('trash', 'icon-sm')}
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  // Season switch
  main.querySelectorAll('[data-season]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSeason = btn.dataset.season;
      renderSetupView(main, state);
    });
  });

  // QR Code Generator
  main.querySelector('#open-qr-setup-btn')?.addEventListener('click', () => {
    openQrGeneratorModal(state);
  });

  // Set Active
  main.querySelector('#set-active-wheel-btn')?.addEventListener('click', () => {
    updateState((s) => {
      s.wheelSetups.active = selectedSeason;
    });
    showToast(`${selectedSeason === 'winter' ? 'Winter' : 'Sommer'}-Setup als aktiv gesetzt.`);
  });

  // Edit Wheel Setup
  main.querySelector('#edit-wheel-btn')?.addEventListener('click', () => {
    openWheelEditModal(selectedSeason, setup, (updated) => {
      updateState((s) => {
        s.wheelSetups[selectedSeason] = updated;
      });
      showToast('Reifen-Setup gespeichert.');
    });
  });

  // Retorque Toggle
  main.querySelector('#toggle-retorque-btn')?.addEventListener('click', () => {
    const next = !setup.retorqueDone;
    updateState((s) => {
      s.wheelSetups[selectedSeason].retorqueDone = next;
    });
    showToast(next ? 'Nachziehen als erledigt markiert.' : 'Nachziehen wieder auf offen gesetzt.');
  });

  // Spec Filter
  main.querySelectorAll('[data-spec-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      specGroupFilter = btn.dataset.specFilter;
      renderSetupView(main, state);
    });
  });

  // Add / Edit / Delete Spec
  main.querySelector('#add-spec-btn')?.addEventListener('click', () => {
    openSpecModal(null, (payload) => {
      updateState((s) => {
        s.specSheet.push({ id: createId('spec'), ...payload });
      });
      showToast('Eintrag zum Spickzettel hinzugefügt.');
    });
  });

  main.querySelectorAll('[data-edit-spec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = specItems.find((s) => s.id === btn.dataset.editSpec);
      if (!target) return;
      openSpecModal(target, (payload) => {
        updateState((s) => {
          const idx = s.specSheet.findIndex((i) => i.id === target.id);
          if (idx >= 0) s.specSheet[idx] = { ...s.specSheet[idx], ...payload };
        });
        showToast('Spickzettel aktualisiert.');
      });
    });
  });

  main.querySelectorAll('[data-del-spec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = specItems.find((s) => s.id === btn.dataset.delSpec);
      if (!target) return;
      openConfirmModal({
        title: 'Eintrag löschen?',
        message: `„${target.label}“ aus dem Spickzettel entfernen?`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.specSheet = s.specSheet.filter((i) => i.id !== target.id);
          });
          showToast('Eintrag gelöscht.');
        },
      });
    });
  });

  // Copy Part Number
  main.querySelectorAll('[data-copy-part]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.dataset.copyPart;
      const res = await copyToClipboard(val);
      if (res.ok) showToast(`Teilenummer kopiert: ${val}`);
      else showToast(res.error, 'error', 4000);
    });
  });
}
