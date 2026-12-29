import { MOD_CHIP_CATALOG } from './defaultState.js';
import { icon } from './icons.js';
import { escapeHtml, formatDateDE } from './format.js';
import { copyToClipboard } from './clipboard.js';
import { compressImageFile } from './imageCompress.js';
import { cleanupOrphanedImages, getImageUrl, putImage } from './imageDb.js';
import { createId, getReferencedImageIds, updateState } from './store.js';
import { openConfirmModal, showToast } from './uiOverlays.js';

const DEFAULT_BEFORE_SRC = './e46-before.jpg';
const DEFAULT_AFTER_SRC = './e46-after-demo.jpg';

export function getStudioHeader(state) {
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('sparkles', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">KI-Umbau-Studio</span>
        <span class="header-subtitle">${escapeHtml(state.vehicle.engineCode)} · Gemini Workflow</span>
      </div>
    </div>
    <span class="badge-mono">0 € Lokal</span>
  `;
}

export function buildGeminiPrompt(vehicle, selectedChipIds, customText) {
  const activeLabels = MOD_CHIP_CATALOG
    .filter((c) => selectedChipIds.includes(c.id))
    .map((c) => c.prompt);

  const lines = [
    `Bearbeite das hochgeladene Foto meines ${vehicle.name} (${vehicle.year}, Lackcode ${vehicle.paintCode} ${vehicle.paintName}) fotorealistisch.`,
  ];

  if (activeLabels.length > 0) {
    lines.push(`Umzusetzende Umbauten: ${activeLabels.join('; ')}.`);
  }
  if (customText && customText.trim()) {
    lines.push(`Zusätzliche Details: ${customText.trim()}`);
  }
  lines.push(
    'Wichtig: Behalte Fahrzeugperspektive, Kennzeichenposition, Umgebung, Lichtstimmung und Reflexionen originalgetreu bei. Realistische Spaltmaße, OEM+-Qualität, keine Verzerrungen, keine künstlichen Neon-Effekte.',
  );
  return lines.join('\n\n');
}

export function renderStudioView(main, state) {
  const draft = state.studioDraft;
  let customTextTimer = null;

  const paintView = async () => {
    const beforeUrl = draft.beforeImageId
      ? (await getImageUrl(draft.beforeImageId)) || DEFAULT_BEFORE_SRC
      : DEFAULT_BEFORE_SRC;
    const afterUrl = draft.afterImageId
      ? (await getImageUrl(draft.afterImageId)) || DEFAULT_AFTER_SRC
      : DEFAULT_AFTER_SRC;

    const presetThumbs = await Promise.all(
      state.modPresets.map(async (p) => {
        const id = p.afterImageId || p.beforeImageId;
        if (id) return (await getImageUrl(id)) || DEFAULT_AFTER_SRC;
        return DEFAULT_AFTER_SRC;
      }),
    );

    const promptText = buildGeminiPrompt(state.vehicle, draft.selectedChips, draft.customText);
    const sliderPos = Number.isFinite(draft.sliderPos) ? Math.max(0, Math.min(100, draft.sliderPos)) : 50;

    main.innerHTML = `
      <div class="stack-lg view-enter">
        <!-- Vorher / Nachher Slider -->
        <section class="section" aria-labelledby="slider-heading">
          <div class="section-header">
            <h1 id="slider-heading" class="headline-md">Vorher / Nachher</h1>
            <span class="mono-sm text-primary">Slider ziehen</span>
          </div>

          <div class="compare-stage" id="compare-stage" style="--pos: ${sliderPos}%;">
            <img src="${escapeHtml(afterUrl)}" alt="Nachher-Ansicht des Fahrzeugs" class="compare-img" id="compare-after-img">
            <div class="compare-before-layer">
              <img src="${escapeHtml(beforeUrl)}" alt="Vorher-Ansicht des Fahrzeugs" class="compare-img" id="compare-before-img">
            </div>
            <div class="compare-divider" aria-hidden="true">
              <div class="compare-handle">${icon('compare', 'icon-sm')}</div>
            </div>
            <span class="compare-label compare-label-left">Vorher · Serie</span>
            <span class="compare-label compare-label-right">Nachher · KI</span>
            <input id="compare-range" type="range" min="0" max="100" value="${sliderPos}" aria-label="Vorher-Nachher-Vergleich schieben" class="compare-range-sr">
          </div>

          <!-- Upload-Slots für Vorher & Nachher (IndexedDB) -->
          <div class="upload-grid">
            <div class="upload-slot">
              <label for="upload-before-input" class="upload-zone" tabindex="0">
                <span class="text-primary">${icon('camera', 'icon-md')}</span>
                <span class="label-md">Vorher-Foto</span>
                <span class="body-sm text-muted">${draft.beforeImageId ? 'Eigenes aktiv' : 'Hochladen'}</span>
              </label>
              <input id="upload-before-input" type="file" accept="image/*" hidden>
              ${draft.beforeImageId ? `<button type="button" class="btn btn-ghost btn-sm" id="reset-before-btn">Standard wiederherstellen</button>` : ''}
            </div>

            <div class="upload-slot">
              <label for="upload-after-input" class="upload-zone" tabindex="0">
                <span class="text-primary">${icon('upload', 'icon-md')}</span>
                <span class="label-md">Nachher-Bild</span>
                <span class="body-sm text-muted">${draft.afterImageId ? 'Eigenes aktiv' : 'KI-Ergebnis laden'}</span>
              </label>
              <input id="upload-after-input" type="file" accept="image/*" hidden>
              ${draft.afterImageId ? `<button type="button" class="btn btn-ghost btn-sm" id="reset-after-btn">Standard wiederherstellen</button>` : ''}
            </div>
          </div>
          ${!draft.afterImageId ? `<p class="body-sm text-outline">Hinweis: Ohne eigenes KI-Bild zeigt der Slider eine lokale Studio-Vorschau. Lade dein Gemini-Ergebnis oben als Nachher-Bild hoch.</p>` : ''}
        </section>

        <!-- Umbau-Chips & Freitext -->
        <section class="section" aria-labelledby="mods-heading">
          <h2 id="mods-heading" class="headline-md">Umbauten wählen</h2>
          <div class="chip-wrap" id="mod-chips">
            ${MOD_CHIP_CATALOG.map((chip) => {
              const selected = draft.selectedChips.includes(chip.id);
              return `
                <button type="button" class="chip" data-chip-id="${escapeHtml(chip.id)}" aria-pressed="${selected}">
                  ${selected ? `<span class="text-primary">${icon('check', 'icon-sm')}</span>` : ''}
                  <span>${escapeHtml(chip.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="field">
            <label for="custom-mods" class="label-md text-muted">Zusätzliche Details (Felgenfarbe, Tiefe, Licht)</label>
            <textarea id="custom-mods" rows="3" class="textarea" placeholder="Eigene Umbau-Ideen beschreiben…">${escapeHtml(draft.customText)}</textarea>
          </div>
        </section>

        <!-- Gemini Workflow -->
        <section class="card card-pad stack-md" aria-labelledby="gemini-heading">
          <div class="section-header">
            <h2 id="gemini-heading" class="headline-sm">Gemini KI-Workflow</h2>
            <a href="https://gemini.google.com" target="_blank" rel="noopener" class="row-center text-primary label-md" style="gap:4px">
              <span>Zur Gemini-App</span>
              ${icon('openExternal', 'icon-sm')}
            </a>
          </div>

          <pre class="prompt-preview" id="gemini-prompt-preview">${escapeHtml(promptText)}</pre>

          <button type="button" id="copy-prompt-btn" class="btn btn-primary btn-full">
            ${icon('copy', 'icon-md')}
            <span id="copy-prompt-label">Prompt für Gemini kopieren</span>
          </button>
        </section>

        <!-- Preset-Galerie -->
        <section class="section" aria-labelledby="presets-heading">
          <div class="section-header">
            <h2 id="presets-heading" class="headline-md">Preset-Galerie</h2>
            <span class="badge-mono">${state.modPresets.length}</span>
          </div>

          <form id="preset-save-form" class="preset-save-row" novalidate>
            <input id="preset-name-input" type="text" class="input" placeholder="Preset-Name (z. B. Sommer-Setup)">
            <button type="submit" class="btn btn-secondary btn-sm" style="flex-shrink:0">
              ${icon('save', 'icon-sm')}
              <span>Speichern</span>
            </button>
          </form>

          <div class="stack-sm">
            ${state.modPresets.length === 0 ? `
              <div class="empty-state">
                <p class="body-sm">Noch keine Presets gespeichert. Wähle Umbauten und sichere dein Setup.</p>
              </div>
            ` : state.modPresets.map((preset, idx) => {
              const chipLabels = MOD_CHIP_CATALOG
                .filter((c) => preset.selectedChips.includes(c.id))
                .map((c) => c.label);
              return `
                <article class="preset-card">
                  <img src="${escapeHtml(presetThumbs[idx])}" alt="Vorschau ${escapeHtml(preset.name)}" class="preset-thumb">
                  <div class="preset-info">
                    <div class="row-between">
                      <span class="title-md" style="font-size:14px">${escapeHtml(preset.name)}</span>
                      <span class="mono-sm text-outline">${formatDateDE(preset.createdAt?.slice(0, 10) || '')}</span>
                    </div>
                    <p class="body-sm text-muted">${escapeHtml(chipLabels.join(' · ') || 'Eigener Freitext')}</p>
                    <div class="preset-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-load-preset="${escapeHtml(preset.id)}">Laden</button>
                      <button type="button" class="btn-icon btn-icon-sm" data-delete-preset="${escapeHtml(preset.id)}" aria-label="Preset ${escapeHtml(preset.name)} löschen">
                        ${icon('trash', 'icon-sm')}
                      </button>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </section>
      </div>
    `;

    // Slider (Pointer Events für Touch & Maus + Range Input für Tastatur)
    const stage = main.querySelector('#compare-stage');
    const range = main.querySelector('#compare-range');

    const applyPos = (pct, persist = false) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
      stage.style.setProperty('--pos', `${clamped}%`);
      range.value = String(Math.round(clamped));
      if (persist) {
        updateState((s) => {
          s.studioDraft.sliderPos = clamped;
        }, { notify: false });
      }
    };

    const setFromClientX = (clientX, persist = false) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      applyPos(((clientX - rect.left) / rect.width) * 100, persist);
    };

    let dragging = false;
    stage.addEventListener('pointerdown', (e) => {
      dragging = true;
      stage.setPointerCapture?.(e.pointerId);
      setFromClientX(e.clientX, false);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      setFromClientX(e.clientX, false);
    });
    stage.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      setFromClientX(e.clientX, true);
    });
    stage.addEventListener('pointercancel', () => {
      dragging = false;
    });
    range.addEventListener('input', () => applyPos(Number(range.value), false));
    range.addEventListener('change', () => applyPos(Number(range.value), true));

    // Image Uploads (Vorher & Nachher)
    const handleImageUpload = (slot, inputEl) => {
      inputEl?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const compressed = await compressImageFile(file);
          const stored = await putImage(compressed.blob, {
            width: compressed.width,
            height: compressed.height,
            role: slot,
          });
          updateState((s) => {
            if (slot === 'before') s.studioDraft.beforeImageId = stored.id;
            else s.studioDraft.afterImageId = stored.id;
          }, { notify: false });
          await cleanupOrphanedImages(getReferencedImageIds());
          showToast(`${slot === 'before' ? 'Vorher-Foto' : 'Nachher-Bild'} komprimiert & lokal gespeichert.`);
          paintView();
        } catch (err) {
          showToast(err?.message || 'Bild konnte nicht gespeichert werden.', 'error', 4000);
        } finally {
          e.target.value = '';
        }
      });
    };

    handleImageUpload('before', main.querySelector('#upload-before-input'));
    handleImageUpload('after', main.querySelector('#upload-after-input'));

    main.querySelector('#reset-before-btn')?.addEventListener('click', async () => {
      updateState((s) => { s.studioDraft.beforeImageId = null; }, { notify: false });
      await cleanupOrphanedImages(getReferencedImageIds());
      showToast('Standard-Vorher-Foto wiederhergestellt.');
      paintView();
    });
    main.querySelector('#reset-after-btn')?.addEventListener('click', async () => {
      updateState((s) => { s.studioDraft.afterImageId = null; }, { notify: false });
      await cleanupOrphanedImages(getReferencedImageIds());
      showToast('Standard-Nachher-Vorschau wiederhergestellt.');
      paintView();
    });

    // Chips
    main.querySelectorAll('[data-chip-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.chipId;
        updateState((s) => {
          const list = new Set(s.studioDraft.selectedChips);
          if (list.has(id)) list.delete(id);
          else list.add(id);
          s.studioDraft.selectedChips = Array.from(list);
        }, { notify: false });
        paintView();
      });
    });

    // Freitext
    const customInput = main.querySelector('#custom-mods');
    const previewEl = main.querySelector('#gemini-prompt-preview');
    customInput?.addEventListener('input', () => {
      const value = customInput.value;
      draft.customText = value;
      if (previewEl) {
        previewEl.textContent = buildGeminiPrompt(state.vehicle, draft.selectedChips, value);
      }
      window.clearTimeout(customTextTimer);
      customTextTimer = window.setTimeout(() => {
        updateState((s) => { s.studioDraft.customText = value; }, { notify: false });
      }, 220);
    });

    // Copy Prompt
    main.querySelector('#copy-prompt-btn')?.addEventListener('click', async () => {
      const latestPrompt = buildGeminiPrompt(state.vehicle, draft.selectedChips, draft.customText);
      const res = await copyToClipboard(latestPrompt);
      const labelEl = main.querySelector('#copy-prompt-label');
      if (res.ok) {
        showToast('Prompt für Gemini in die Zwischenablage kopiert.');
        if (labelEl) {
          labelEl.textContent = 'Prompt kopiert!';
          window.setTimeout(() => {
            labelEl.textContent = 'Prompt für Gemini kopieren';
          }, 1800);
        }
      } else {
        showToast(res.error, 'error', 4200);
      }
    });

    // Save Preset
    main.querySelector('#preset-save-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameInput = main.querySelector('#preset-name-input');
      const name = (nameInput?.value || '').trim();
      if (!name) {
        showToast('Bitte zuerst einen Preset-Namen eingeben.', 'error');
        nameInput?.focus();
        return;
      }
      updateState((s) => {
        s.modPresets.unshift({
          id: createId('preset'),
          name,
          selectedChips: [...s.studioDraft.selectedChips],
          customText: s.studioDraft.customText,
          beforeImageId: s.studioDraft.beforeImageId,
          afterImageId: s.studioDraft.afterImageId,
          createdAt: new Date().toISOString(),
        });
      });
      showToast(`Preset „${name}“ gespeichert.`);
    });

    // Load Preset
    main.querySelectorAll('[data-load-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = state.modPresets.find((p) => p.id === btn.dataset.loadPreset);
        if (!preset) return;
        updateState((s) => {
          s.studioDraft.selectedChips = [...preset.selectedChips];
          s.studioDraft.customText = preset.customText || '';
          s.studioDraft.beforeImageId = preset.beforeImageId || null;
          s.studioDraft.afterImageId = preset.afterImageId || null;
        });
        showToast(`Preset „${preset.name}“ geladen.`);
      });
    });

    // Delete Preset
    main.querySelectorAll('[data-delete-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = state.modPresets.find((p) => p.id === btn.dataset.deletePreset);
        if (!preset) return;
        openConfirmModal({
          title: 'Preset löschen?',
          message: `Das Preset „${preset.name}“ wird dauerhaft entfernt. Nicht mehr benötigte Bilder werden bereinigt.`,
          confirmLabel: 'Löschen',
          onConfirm: async () => {
            updateState((s) => {
              s.modPresets = s.modPresets.filter((p) => p.id !== preset.id);
            });
            await cleanupOrphanedImages(getReferencedImageIds());
            showToast(`Preset „${preset.name}“ gelöscht.`);
          },
        });
      });
    });
  };

  paintView();
}
