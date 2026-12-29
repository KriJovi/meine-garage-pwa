import { icon } from './icons.js';
import { escapeHtml, formatDateDE, formatKm, parseKmInput } from './format.js';
import { sortAndEvaluateItems } from './maintenance.js';
import { copyToClipboard } from './clipboard.js';
import { compressImageFile } from './imageCompress.js';
import { getImageUrl, putImage, cleanupOrphanedImages } from './imageDb.js';
import { getReferencedImageIds, isBackupReminderDue, updateState } from './store.js';
import { showToast, triggerJsonBackupDownload } from './uiOverlays.js';

const DEFAULT_HERO_SRC = './e46-hero.jpg';

export function getDashboardHeader(state) {
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('garage', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Meine Garage</span>
        <span class="header-subtitle">E46 · ${escapeHtml(state.vehicle.engineCode)}</span>
      </div>
    </div>
    <div class="header-actions">
      <button type="button" class="btn-icon" id="hdr-backup-btn" aria-label="Backup und Speicher verwalten">
        ${icon('backup', 'icon-md')}
      </button>
      <button type="button" class="btn-icon" id="hdr-km-btn" aria-label="Kilometerstand bearbeiten">
        ${icon('speed', 'icon-md')}
      </button>
    </div>
  `;
}

export function renderDashboardView(main, state, { navigate, openBackup }) {
  const { vehicle, maintenanceItems } = state;
  const evaluated = sortAndEvaluateItems(maintenanceItems, vehicle.mileageKm);

  const counts = { due: 0, warn: 0, ok: 0 };
  for (const row of evaluated) {
    counts[row.eval.status] += 1;
  }

  let editingKm = false;

  const paintView = async () => {
    const heroUrl = vehicle.heroImageId
      ? (await getImageUrl(vehicle.heroImageId)) || DEFAULT_HERO_SRC
      : DEFAULT_HERO_SRC;

    const backupDue = isBackupReminderDue(state.lastBackupAt);
    const urgentMaintId = evaluated[0]?.item?.id || 'oelwechsel';
    const activeSeason = state.wheelSetups?.active === 'winter' ? 'Winter' : 'Sommer';
    const activeSetup = state.wheelSetups?.[state.wheelSetups?.active || 'sommer'];
    const docsCount = (state.documents || []).length;
    const presetCount = (state.modPresets || []).length;
    const lastBackupLabel = state.lastBackupAt
      ? `Letztes Backup: ${formatDateDE(state.lastBackupAt.slice(0, 10))}`
      : 'Noch kein JSON-Backup exportiert';

    main.innerHTML = `
      <div class="stack-lg view-enter">
        ${backupDue ? `
          <aside class="backup-banner" role="status" aria-label="Backup-Erinnerung">
            <div class="row-center" style="align-items:flex-start;gap:10px">
              <span class="text-tertiary" style="margin-top:2px">${icon('alert', 'icon-sm')}</span>
              <div class="stack-sm" style="gap:2px;flex:1">
                <span class="label-md">${escapeHtml(lastBackupLabel)}</span>
                <span class="body-sm text-muted">Empfehlung: alle 30 Tage ein lokales JSON-Backup sichern.</span>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm btn-full" id="dash-backup-now-btn">
              ${icon('backup', 'icon-sm')}
              <span>Backup jetzt exportieren</span>
            </button>
          </aside>
        ` : ''}

        <!-- Schnell-Aktionen -->
        <section class="quick-actions-grid" aria-label="Schnell-Aktionen">
          <button type="button" class="quick-action-btn" data-quick-nav="#tank/neu">
            ${icon('fuel', 'icon-md')}
            <span>+ Tankstopp</span>
          </button>
          <button type="button" class="quick-action-btn" data-quick-nav="#belege/neu">
            ${icon('folder', 'icon-md')}
            <span>+ Beleg</span>
          </button>
          <button type="button" class="quick-action-btn" data-quick-nav="#wartung/${escapeHtml(urgentMaintId)}">
            ${icon('build', 'icon-md')}
            <span>+ Wartung</span>
          </button>
        </section>

        <!-- Fahrzeugkarte -->
        <section class="section" aria-labelledby="vehicle-card-title">
          <article class="card">
            <div class="hero-wrap">
              <img src="${escapeHtml(heroUrl)}" alt="${escapeHtml(vehicle.name)} (${vehicle.year}) in ${escapeHtml(vehicle.paintName)}" class="hero-img" id="dash-hero-img">
              <div class="hero-scrim"></div>
              <label class="btn-icon btn-icon-sm hero-photo-btn" for="dash-hero-upload" title="Fahrzeugfoto ändern" aria-label="Eigenes Fahrzeugfoto hochladen">
                ${icon('camera', 'icon-sm')}
              </label>
              <input id="dash-hero-upload" type="file" accept="image/*" hidden>
              <div class="hero-caption">
                <div>
                  <span class="hero-eyebrow">Mein Fahrzeug</span>
                  <h1 id="vehicle-card-title" class="headline-md">${escapeHtml(vehicle.name)}</h1>
                </div>
                <span class="badge-mono">${vehicle.year}</span>
              </div>
            </div>

            <div class="card-pad stack-lg">
              <!-- Inline editierbarer Kilometerstand -->
              <div class="card-sub" id="km-card">
                ${editingKm ? `
                  <form id="km-inline-form" class="km-editor" novalidate>
                    <label for="km-inline-input" class="label-sm text-muted">Aktueller Kilometerstand (km)</label>
                    <div class="km-editor-row">
                      <input id="km-inline-input" type="text" inputmode="numeric" class="input input-mono" value="${vehicle.mileageKm}" aria-describedby="km-inline-err">
                      <button type="submit" class="btn btn-primary btn-sm">${icon('check', 'icon-sm')}<span>OK</span></button>
                      <button type="button" id="km-inline-cancel" class="btn-icon btn-icon-sm" aria-label="Abbrechen">${icon('close', 'icon-sm')}</button>
                    </div>
                    <p id="km-inline-err" class="form-error" hidden></p>
                  </form>
                ` : `
                  <div class="km-box">
                    <button type="button" id="km-edit-trigger" class="km-display-btn" aria-label="Kilometerstand bearbeiten">
                      <span class="label-sm text-muted">Aktueller Kilometerstand</span>
                      <span class="display-md-mobile tabular-nums" style="font-family:var(--font-mono)">${formatKm(vehicle.mileageKm)}</span>
                    </button>
                    <button type="button" id="km-edit-btn" class="btn btn-secondary btn-sm">
                      ${icon('edit', 'icon-sm')}
                      <span>Stand</span>
                    </button>
                  </div>
                `}
              </div>

              <!-- Fahrzeug-Kennzahlen Grid mit Copy-Buttons -->
              <div class="specs-grid">
                <div class="spec-tile">
                  <div class="spec-tile-top">
                    <span class="label-sm text-muted">Motorcode</span>
                    <button type="button" class="spec-copy-btn" data-copy="${escapeHtml(vehicle.engineCode)}" data-copy-label="Motorcode" aria-label="Motorcode kopieren">
                      ${icon('copy', 'icon-sm')}
                    </button>
                  </div>
                  <span class="mono-md">${escapeHtml(vehicle.engineCode)}</span>
                  <span class="body-sm text-outline">${escapeHtml(vehicle.engineSpec)}</span>
                </div>

                <div class="spec-tile">
                  <div class="spec-tile-top">
                    <span class="label-sm text-muted">HSN / TSN</span>
                    <button type="button" class="spec-copy-btn" data-copy="${escapeHtml(`${vehicle.hsn} / ${vehicle.tsn}`)}" data-copy-label="HSN / TSN" aria-label="HSN und TSN kopieren">
                      ${icon('copy', 'icon-sm')}
                    </button>
                  </div>
                  <span class="mono-md tabular-nums">${escapeHtml(vehicle.hsn)} / ${escapeHtml(vehicle.tsn)}</span>
                  <span class="body-sm text-outline">${escapeHtml(vehicle.bodyStyle)}</span>
                </div>

                <div class="spec-tile">
                  <div class="spec-tile-top">
                    <span class="label-sm text-muted">Lackcode</span>
                  </div>
                  <div class="row-center" style="gap:6px">
                    <span class="paint-swatch" aria-hidden="true"></span>
                    <span class="mono-md">${escapeHtml(vehicle.paintCode)}</span>
                  </div>
                  <span class="body-sm text-outline">${escapeHtml(vehicle.paintName)}</span>
                </div>
              </div>
            </div>
          </article>
        </section>

        <!-- Werkstatt-Module Schnellzugriff -->
        <section class="modules-grid" aria-label="Weitere Module">
          <button type="button" class="module-tile" data-quick-nav="#setup">
            <span class="text-primary">${icon('wheel', 'icon-md')}</span>
            <span class="label-md">Setup</span>
            <span class="body-sm text-outline">${activeSeason}${activeSetup && !activeSetup.retorqueDone ? ' · !' : ''}</span>
          </button>
          <button type="button" class="module-tile" data-quick-nav="#belege">
            <span class="text-primary">${icon('folder', 'icon-md')}</span>
            <span class="label-md">Belege</span>
            <span class="body-sm text-outline">${docsCount} ${docsCount === 1 ? 'Datei' : 'Dateien'}</span>
          </button>
          <button type="button" class="module-tile" data-quick-nav="#studio">
            <span class="text-primary">${icon('sparkles', 'icon-md')}</span>
            <span class="label-md">KI-Studio</span>
            <span class="body-sm text-outline">${presetCount} ${presetCount === 1 ? 'Preset' : 'Presets'}</span>
          </button>
        </section>

        <!-- Live Wartungs-Ampel -->
        <section class="section" aria-labelledby="ampel-heading">
          <div class="section-header">
            <h2 id="ampel-heading" class="headline-md">Wartungs-Ampel</h2>
            <div class="ampel-summary" aria-label="Status-Übersicht">
              <span class="badge status-due" role="status" title="Fällig / überfällig">
                <span class="badge-dot" aria-hidden="true"></span>
                <span class="mono-sm">${counts.due}</span>
              </span>
              <span class="badge status-warn" role="status" title="Bald fällig">
                <span class="badge-dot" aria-hidden="true"></span>
                <span class="mono-sm">${counts.warn}</span>
              </span>
              <span class="badge status-ok" role="status" title="OK">
                <span class="badge-dot" aria-hidden="true"></span>
                <span class="mono-sm">${counts.ok}</span>
              </span>
            </div>
          </div>

          <div class="stack-sm">
            ${evaluated.map(({ item, eval: ev }) => `
              <button type="button" class="card-interactive" data-open-maint="${escapeHtml(item.id)}">
                <div class="ampel-item-body">
                  <div class="status-icon-box status-${ev.status}">
                    ${icon(item.icon, 'icon-md')}
                  </div>
                  <div class="ampel-item-text">
                    <div class="ampel-title-row">
                      <span class="title-md">${escapeHtml(item.title)}</span>
                      <span class="badge status-${ev.status}">
                        <span class="badge-dot" aria-hidden="true"></span>
                        <span>${escapeHtml(ev.badgeText)}</span>
                      </span>
                    </div>
                    <p class="body-sm text-muted">${escapeHtml(ev.detailText)}</p>
                  </div>
                </div>
                <span class="text-primary">${icon('chevronRight', 'icon-md')}</span>
              </button>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    // Bind Header buttons
    const hdrKm = document.getElementById('hdr-km-btn');
    if (hdrKm) {
      hdrKm.onclick = () => {
        editingKm = true;
        paintView();
      };
    }
    const hdrBackup = document.getElementById('hdr-backup-btn');
    if (hdrBackup) {
      hdrBackup.onclick = () => openBackup();
    }

    // Bind Backup Reminder button
    main.querySelector('#dash-backup-now-btn')?.addEventListener('click', () => {
      const res = triggerJsonBackupDownload();
      if (!res.ok) showToast(res.error, 'error', 4000);
    });

    // Bind Quick Actions & Module Tiles
    main.querySelectorAll('[data-quick-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(btn.dataset.quickNav);
      });
    });

    // Bind Hero image upload
    const heroInput = main.querySelector('#dash-hero-upload');
    heroInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file);
        const stored = await putImage(compressed.blob, {
          width: compressed.width,
          height: compressed.height,
          role: 'hero',
        });
        updateState((s) => {
          s.vehicle.heroImageId = stored.id;
        }, { notify: false });
        await cleanupOrphanedImages(getReferencedImageIds());
        showToast('Fahrzeugfoto aktualisiert und lokal gespeichert.');
        paintView();
      } catch (err) {
        showToast(err?.message || 'Foto konnte nicht gespeichert werden.', 'error', 3800);
      } finally {
        e.target.value = '';
      }
    });

    // Bind Inline KM Editor
    if (editingKm) {
      const input = main.querySelector('#km-inline-input');
      const errEl = main.querySelector('#km-inline-err');
      const form = main.querySelector('#km-inline-form');
      const cancelBtn = main.querySelector('#km-inline-cancel');

      input?.focus();
      input?.select();

      cancelBtn?.addEventListener('click', () => {
        editingKm = false;
        paintView();
      });

      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          editingKm = false;
          paintView();
        }
      });

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const next = parseKmInput(input.value);
        if (!Number.isFinite(next) || next < 0 || next > 1999999) {
          errEl.textContent = 'Bitte einen gültigen Kilometerstand (0–1.999.999 km) eingeben.';
          errEl.hidden = false;
          return;
        }
        editingKm = false;
        updateState((s) => {
          s.vehicle.mileageKm = next;
        });
        showToast(`Kilometerstand auf ${formatKm(next)} aktualisiert.`);
      });
    } else {
      main.querySelector('#km-edit-trigger')?.addEventListener('click', () => {
        editingKm = true;
        paintView();
      });
      main.querySelector('#km-edit-btn')?.addEventListener('click', () => {
        editingKm = true;
        paintView();
      });
    }

    // Bind Copy buttons
    main.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const val = btn.dataset.copy;
        const label = btn.dataset.copyLabel || 'Wert';
        const res = await copyToClipboard(val);
        if (res.ok) {
          btn.classList.add('copied');
          btn.innerHTML = icon('check', 'icon-sm');
          showToast(`${label} kopiert: ${val}`);
          window.setTimeout(() => {
            btn.classList.remove('copied');
            btn.innerHTML = icon('copy', 'icon-sm');
          }, 1400);
        } else {
          showToast(res.error, 'error', 4000);
        }
      });
    });

    // Bind maintenance cards
    main.querySelectorAll('[data-open-maint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(`#wartung/${btn.dataset.openMaint}`);
      });
    });
  };

  paintView();
}
