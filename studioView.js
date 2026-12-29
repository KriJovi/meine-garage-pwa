import { MOD_CHIP_CATALOG } from './defaultState.js';
import { icon } from './icons.js';
import { escapeHtml, formatDateDE } from './format.js';
import { copyToClipboard } from './clipboard.js';
import { compressImageFile } from './imageCompress.js';
import { cleanupOrphanedImages, getImageUrl, putImage } from './imageDb.js';
import { createId, getReferencedImageIds, updateState } from './store.js';
import { closeModal, openConfirmModal, openModal, showToast } from './uiOverlays.js';
import { voiceButtonHtml, voiceStatusHtml, wireVoiceButtons } from './voiceInput.js';

const DEFAULT_BEFORE_SRC = './e46-before.jpg';
const DEFAULT_AFTER_SRC = './e46-after-demo.jpg';

const LOCATION_PRESETS = [
  { label: 'Tiefgarage', text: 'Ruhige Tiefgarage mit Beton-Architektur, weiches Abendlicht' },
  { label: 'Blue Hour', text: 'Asphaltierter Aussichtspunkt zur Blauen Stunde, dezente Straßenlampen' },
  { label: 'Studio', text: 'Minimalistisches dunkles Fotostudio, weiche Softbox-Reflexionen' },
  { label: 'Passstraße', text: 'Alpine Passstraße, trockener Asphalt, warmes Golden-Hour-Licht' },
];

const STYLE_PRESETS = [
  { label: 'OEM+', text: 'OEM+, 3/4 Frontansicht, 35mm-Optik, fotorealistisch' },
  { label: 'Cinematic', text: 'Cinematic Automotive Photography, tiefe Kontraste, dezentes Filmkorn' },
  { label: '35mm Analog', text: '35mm analog look, natürliche Farben, authentische Körnung' },
  { label: 'Showroom', text: 'Clean Editorial Showroom Look, scharfe Kanten, ruhiger Hintergrund' },
];

export function getStudioHeader(state) {
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('sparkles', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">KI-Umbau-Studio</span>
        <span class="header-subtitle">${escapeHtml(state.vehicle.engineCode)} · Prompt-Baukasten</span>
      </div>
    </div>
    <span class="badge-mono">0 € Lokal</span>
  `;
}

export function resolveSelectedVehicleLabel(draft, state) {
  const mode = draft.vehicleMode || 'garage';
  if (mode === 'custom') {
    return (draft.customVehicle || '').trim() || 'Frei eingegebenes Fahrzeug';
  }
  if (mode !== 'garage') {
    const fav = (state.studioVehicles || []).find((sv) => sv.id === mode);
    if (fav) {
      const parts = [fav.name];
      const meta = [fav.year, fav.bodyStyle].filter(Boolean).join(', ');
      if (meta) parts.push(`(${meta})`);
      return parts.join(' ');
    }
  }
  const v = state.vehicle;
  return `${v.name} (${v.year}, ${v.bodyStyle}, ${v.engineCode})`;
}

export function buildStructuredPrompt(draft, state, lang = draft.promptLang || 'de') {
  const vehicleLabel = resolveSelectedVehicleLabel(draft, state);
  const activeChipPrompts = MOD_CHIP_CATALOG
    .filter((c) => (draft.selectedChips || []).includes(c.id))
    .map((c) => c.prompt);

  const bodyCombined = [draft.bodyParts?.trim(), activeChipPrompts.join('; ')].filter(Boolean).join('; ');

  if (lang === 'en') {
    const sections = [
      `Photorealistically edit / render the following vehicle: ${vehicleLabel}.`,
    ];
    if (draft.paint?.trim()) sections.push(`Paint & finish: ${draft.paint.trim()}.`);
    if (draft.wheelsStance?.trim()) sections.push(`Wheels, tires, stance & spacers: ${draft.wheelsStance.trim()}.`);
    if (bodyCombined) sections.push(`Body & exterior parts: ${bodyCombined}.`);
    if (draft.locationLight?.trim()) sections.push(`Location, background & lighting: ${draft.locationLight.trim()}.`);
    if (draft.cameraStyle?.trim()) sections.push(`Camera perspective & style: ${draft.cameraStyle.trim()}.`);
    if (draft.negativePrompt?.trim()) {
      sections.push(`Do NOT change / negative constraints: ${draft.negativePrompt.trim()}.`);
    }
    sections.push('Keep realistic panel gaps, natural reflections, sharp OEM+ build quality, and preserve original vehicle proportions.');
    return sections.join('\n\n');
  }

  const sections = [
    `Bearbeite das hochgeladene Foto bzw. erstelle eine fotorealistische Aufnahme von: ${vehicleLabel}.`,
  ];
  if (draft.paint?.trim()) sections.push(`Lack & Finish: ${draft.paint.trim()}.`);
  if (draft.wheelsStance?.trim()) sections.push(`Felgen, Bereifung & Tiefe/Spurplatten: ${draft.wheelsStance.trim()}.`);
  if (bodyCombined) sections.push(`Karosserie & Anbauteile: ${bodyCombined}.`);
  if (draft.locationLight?.trim()) sections.push(`Location & Lichtstimmung: ${draft.locationLight.trim()}.`);
  if (draft.cameraStyle?.trim()) sections.push(`Kameraperspektive & Stil: ${draft.cameraStyle.trim()}.`);
  if (draft.negativePrompt?.trim()) {
    sections.push(`NICHT verändern / Vermeiden: ${draft.negativePrompt.trim()}.`);
  }
  sections.push('Achte auf realistische Spaltmaße, glaubwürdige Reflexionen, saubere OEM+-Qualität und originale Proportionen.');
  return sections.join('\n\n');
}

// Keep export alias for compatibility
export function buildGeminiPrompt(vehicle, selectedChipIds, customText) {
  return buildStructuredPrompt(
    {
      vehicleMode: 'garage',
      selectedChips: selectedChipIds || [],
      paint: `${vehicle.paintCode} ${vehicle.paintName}`,
      bodyParts: customText || '',
      promptLang: 'de',
    },
    { vehicle, studioVehicles: [] },
    'de',
  );
}

function openFavoriteVehicleModal(existingList, onChanged) {
  openModal({
    title: 'Fahrzeug-Favoriten',
    subtitle: 'Weitere Fahrzeuge für den Prompt-Baukasten anlegen',
    bodyHtml: `
      <form id="fav-veh-form" class="stack-sm" novalidate>
        <div class="field">
          <label for="fv-name" class="label-md text-muted">Marke &amp; Modell</label>
          <input id="fv-name" type="text" class="input" placeholder="z. B. Porsche 997 Carrera S" required>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="fv-year" class="label-md text-muted">Baujahr</label>
            <input id="fv-year" type="text" class="input input-mono" placeholder="2007">
          </div>
          <div class="field">
            <label for="fv-body" class="label-md text-muted">Karosserie</label>
            <input id="fv-body" type="text" class="input" placeholder="Coupé">
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-full btn-sm">
          ${icon('plus', 'icon-sm')}<span>Als Favorit speichern</span>
        </button>
      </form>

      <div class="stack-sm" id="fav-veh-list">
        ${existingList.length === 0 ? `
          <p class="body-sm text-muted">Noch keine weiteren Fahrzeuge angelegt.</p>
        ` : existingList.map((fv) => `
          <div class="fav-vehicle-row">
            <div class="stack-sm" style="gap:1px;min-width:0">
              <span class="body-md" style="font-weight:600">${escapeHtml(fv.name)}</span>
              <span class="mono-sm text-muted">${escapeHtml([fv.year, fv.bodyStyle].filter(Boolean).join(' · ') || 'Ohne Details')}</span>
            </div>
            <button type="button" class="btn-icon btn-icon-sm" data-del-fv="${escapeHtml(fv.id)}" aria-label="${escapeHtml(fv.name)} löschen">
              ${icon('trash', 'icon-sm')}
            </button>
          </div>
        `).join('')}
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Schließen</button>`,
    onMount(dialog) {
      dialog.querySelector('#fav-veh-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = dialog.querySelector('#fv-name').value.trim();
        if (!name) {
          showToast('Bitte Marke & Modell eingeben.', 'error');
          return;
        }
        const id = createId('veh');
        updateState((s) => {
          s.studioVehicles = s.studioVehicles || [];
          s.studioVehicles.push({
            id,
            name,
            year: dialog.querySelector('#fv-year').value.trim(),
            bodyStyle: dialog.querySelector('#fv-body').value.trim(),
          });
          s.studioDraft.vehicleMode = id;
        }, { notify: false });
        closeModal();
        showToast(`Favorit „${name}“ angelegt & ausgewählt.`);
        if (typeof onChanged === 'function') onChanged();
      });

      dialog.querySelectorAll('[data-del-fv]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.delFv;
          updateState((s) => {
            s.studioVehicles = (s.studioVehicles || []).filter((v) => v.id !== id);
            if (s.studioDraft.vehicleMode === id) s.studioDraft.vehicleMode = 'garage';
          }, { notify: false });
          closeModal();
          showToast('Favorit entfernt.');
          if (typeof onChanged === 'function') onChanged();
        });
      });
    },
  });
}

export function renderStudioView(main, state) {
  const draft = state.studioDraft;
  const favVehicles = state.studioVehicles || [];
  let persistTimer = null;

  const schedulePersist = (patchFn) => {
    window.clearTimeout(persistTimer);
    persistTimer = window.setTimeout(() => {
      updateState(patchFn, { notify: false });
    }, 220);
  };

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

    const promptLang = draft.promptLang === 'en' ? 'en' : 'de';
    const promptText = buildStructuredPrompt(draft, state, promptLang);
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

          <div class="upload-grid">
            <div class="upload-slot">
              <label for="upload-before-input" class="upload-zone" tabindex="0">
                <span class="text-primary">${icon('camera', 'icon-md')}</span>
                <span class="label-md">Vorher-Foto</span>
                <span class="body-sm text-muted">${draft.beforeImageId ? 'Eigenes aktiv' : 'Hochladen'}</span>
              </label>
              <input id="upload-before-input" type="file" accept="image/*" hidden>
              ${draft.beforeImageId ? `<button type="button" class="btn btn-ghost btn-sm" id="reset-before-btn">Zurücksetzen</button>` : ''}
            </div>

            <div class="upload-slot">
              <label for="upload-after-input" class="upload-zone" tabindex="0">
                <span class="text-primary">${icon('upload', 'icon-md')}</span>
                <span class="label-md">Nachher-Bild</span>
                <span class="body-sm text-muted">${draft.afterImageId ? 'Eigenes aktiv' : 'KI-Ergebnis laden'}</span>
              </label>
              <input id="upload-after-input" type="file" accept="image/*" hidden>
              ${draft.afterImageId ? `<button type="button" class="btn btn-ghost btn-sm" id="reset-after-btn">Zurücksetzen</button>` : ''}
            </div>
          </div>
        </section>

        <!-- Erweiterter KI-Prompt-Baukasten -->
        <section class="card card-pad stack-md" aria-labelledby="builder-heading">
          <div class="section-header">
            <h2 id="builder-heading" class="headline-sm">Prompt-Baukasten</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="manage-fav-vehicles-btn">
              ${icon('car', 'icon-sm')}<span>+ Fahrzeug</span>
            </button>
          </div>

          <!-- 1. Fahrzeug -->
          <div class="field">
            <label for="pb-vehicle-mode" class="label-sm text-muted">1. Fahrzeug</label>
            <select id="pb-vehicle-mode" class="select">
              <option value="garage" ${draft.vehicleMode === 'garage' ? 'selected' : ''}>Garage: ${escapeHtml(state.vehicle.name)} (${state.vehicle.year})</option>
              ${favVehicles.map((fv) => `
                <option value="${escapeHtml(fv.id)}" ${draft.vehicleMode === fv.id ? 'selected' : ''}>Favorit: ${escapeHtml(fv.name)}${fv.year ? ` (${escapeHtml(fv.year)})` : ''}</option>
              `).join('')}
              <option value="custom" ${draft.vehicleMode === 'custom' ? 'selected' : ''}>Freie Eingabe…</option>
            </select>
            ${draft.vehicleMode === 'custom' ? `
              <input id="pb-custom-vehicle" type="text" class="input" value="${escapeHtml(draft.customVehicle || '')}" placeholder="Marke, Modell, Baujahr, Karosserie (z. B. Audi RS4 B7 Avant 2006)">
            ` : ''}
          </div>

          <!-- 2. Lack / Farbe & Finish -->
          <div class="field">
            <label for="pb-paint" class="label-sm text-muted">2. Lack / Farbe &amp; Finish</label>
            <input id="pb-paint" type="text" class="input" value="${escapeHtml(draft.paint || '')}" placeholder="z. B. 354 Titansilber Metallic, OEM Klarlack">
          </div>

          <!-- 3. Felgen / Bereifung & Tiefe / Spurplatten -->
          <div class="field">
            <label for="pb-wheels" class="label-sm text-muted">3. Felgen / Bereifung &amp; Tiefe / Spurplatten</label>
            <textarea id="pb-wheels" rows="2" class="textarea" placeholder="z. B. Avus MB4 18 Zoll Anthrazit matt, 30mm tiefer, HA 10mm Spurplatten">${escapeHtml(draft.wheelsStance || '')}</textarea>
          </div>

          <!-- 4. Karosserie / Anbauteile + Schnell-Chips -->
          <div class="field">
            <div class="field-label-row">
              <label for="pb-body" class="label-sm text-muted">4. Karosserie / Anbauteile</label>
              ${voiceButtonHtml('pb-body', 'Diktieren')}
            </div>
            <div class="chip-wrap" id="mod-chips">
              ${MOD_CHIP_CATALOG.map((chip) => {
                const selected = (draft.selectedChips || []).includes(chip.id);
                return `
                  <button type="button" class="chip" data-chip-id="${escapeHtml(chip.id)}" aria-pressed="${selected}">
                    ${selected ? `<span class="text-primary">${icon('check', 'icon-sm')}</span>` : ''}
                    <span>${escapeHtml(chip.label)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <textarea id="pb-body" rows="2" class="textarea" placeholder="M-Paket, Lippe, Niere, Auspuff, Scheinwerfer…">${escapeHtml(draft.bodyParts || '')}</textarea>
            ${voiceStatusHtml('pb-body')}
          </div>

          <!-- 5. Location / Hintergrund & Lichtstimmung -->
          <div class="field">
            <label for="pb-location" class="label-sm text-muted">5. Location / Hintergrund &amp; Lichtstimmung</label>
            <div class="chip-row">
              ${LOCATION_PRESETS.map((p) => `
                <button type="button" class="chip" data-loc-preset="${escapeHtml(p.text)}">${escapeHtml(p.label)}</button>
              `).join('')}
            </div>
            <input id="pb-location" type="text" class="input" value="${escapeHtml(draft.locationLight || '')}" placeholder="z. B. Tiefgarage, Abendlicht">
          </div>

          <!-- 6. Kameraperspektive & Stil -->
          <div class="field">
            <label for="pb-style" class="label-sm text-muted">6. Kameraperspektive &amp; Stil</label>
            <div class="chip-row">
              ${STYLE_PRESETS.map((p) => `
                <button type="button" class="chip" data-style-preset="${escapeHtml(p.text)}">${escapeHtml(p.label)}</button>
              `).join('')}
            </div>
            <input id="pb-style" type="text" class="input" value="${escapeHtml(draft.cameraStyle || '')}" placeholder="z. B. OEM+, Cinematic, 35mm-Look, Studio">
          </div>

          <!-- 7. Negative / Was NICHT verändert werden soll -->
          <div class="field">
            <label for="pb-negative" class="label-sm text-muted">7. NICHT verändern / Negative</label>
            <textarea id="pb-negative" rows="2" class="textarea" placeholder="z. B. kein Kennzeichen ändern, keine falschen Scheinwerfer…">${escapeHtml(draft.negativePrompt || '')}</textarea>
          </div>
        </section>

        <!-- Live-Prompt Vorschau (DE / EN) -->
        <section class="card card-pad stack-md" aria-labelledby="gemini-heading">
          <div class="section-header">
            <h2 id="gemini-heading" class="headline-sm">Live-Prompt</h2>
            <div class="seg-mini" role="group" aria-label="Prompt-Sprache">
              <button type="button" class="seg-mini-btn" data-prompt-lang="de" aria-pressed="${promptLang === 'de'}">DE</button>
              <button type="button" class="seg-mini-btn" data-prompt-lang="en" aria-pressed="${promptLang === 'en'}">EN</button>
            </div>
          </div>

          <pre class="prompt-preview" id="gemini-prompt-preview">${escapeHtml(promptText)}</pre>

          <button type="button" id="copy-prompt-btn" class="btn btn-primary btn-full">
            ${icon('copy', 'icon-md')}
            <span id="copy-prompt-label">Prompt kopieren</span>
          </button>

          <a href="https://gemini.google.com" target="_blank" rel="noopener" class="btn btn-secondary btn-full btn-sm">
            <span>Zur Gemini-App öffnen</span>
            ${icon('openExternal', 'icon-sm')}
          </a>
        </section>

        <!-- Vorlagen / Preset-Galerie -->
        <section class="section" aria-labelledby="presets-heading">
          <div class="section-header">
            <h2 id="presets-heading" class="headline-md">Vorlagen</h2>
            <span class="badge-mono">${state.modPresets.length}</span>
          </div>

          <form id="preset-save-form" class="preset-save-row" novalidate>
            <input id="preset-name-input" type="text" class="input" placeholder="Vorlagen-Name (z. B. Sommer OEM+)">
            <button type="submit" class="btn btn-secondary btn-sm" style="flex-shrink:0;min-height:44px">
              ${icon('save', 'icon-sm')}
              <span>Speichern</span>
            </button>
          </form>

          <div class="stack-sm">
            ${state.modPresets.length === 0 ? `
              <div class="empty-state">
                <p class="body-sm">Noch keine Vorlagen gespeichert.</p>
              </div>
            ` : state.modPresets.map((preset, idx) => {
              const chipLabels = MOD_CHIP_CATALOG
                .filter((c) => (preset.selectedChips || []).includes(c.id))
                .map((c) => c.label);
              const sub = preset.promptSnapshot?.paint
                ? `${preset.promptSnapshot.paint}${chipLabels.length ? ` · ${chipLabels.slice(0, 3).join(', ')}` : ''}`
                : (chipLabels.join(' · ') || preset.customText || 'Gespeicherte Vorlage');
              return `
                <article class="preset-card">
                  <img src="${escapeHtml(presetThumbs[idx])}" alt="Vorschau ${escapeHtml(preset.name)}" class="preset-thumb">
                  <div class="preset-info">
                    <div class="row-between">
                      <span class="title-md" style="font-size:14px">${escapeHtml(preset.name)}</span>
                      <span class="mono-sm text-outline">${formatDateDE(preset.createdAt?.slice(0, 10) || '')}</span>
                    </div>
                    <p class="body-sm text-muted">${escapeHtml(sub)}</p>
                    <div class="preset-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-load-preset="${escapeHtml(preset.id)}">Laden</button>
                      <button type="button" class="btn-icon btn-icon-sm" data-delete-preset="${escapeHtml(preset.id)}" aria-label="Vorlage ${escapeHtml(preset.name)} löschen">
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

    // Helper: update live preview without losing input focus
    const previewEl = main.querySelector('#gemini-prompt-preview');
    const refreshPreview = () => {
      if (previewEl) {
        previewEl.textContent = buildStructuredPrompt(draft, state, draft.promptLang || 'de');
      }
    };

    // Slider
    const stage = main.querySelector('#compare-stage');
    const range = main.querySelector('#compare-range');
    const applyPos = (pct, persist = false) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
      stage.style.setProperty('--pos', `${clamped}%`);
      range.value = String(Math.round(clamped));
      if (persist) {
        updateState((s) => { s.studioDraft.sliderPos = clamped; }, { notify: false });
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
      if (dragging) setFromClientX(e.clientX, false);
    });
    stage.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      setFromClientX(e.clientX, true);
    });
    stage.addEventListener('pointercancel', () => { dragging = false; });
    range.addEventListener('input', () => applyPos(Number(range.value), false));
    range.addEventListener('change', () => applyPos(Number(range.value), true));

    // Image Uploads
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

    // Manage Favorite Vehicles
    main.querySelector('#manage-fav-vehicles-btn')?.addEventListener('click', () => {
      openFavoriteVehicleModal(state.studioVehicles || [], () => paintView());
    });

    // Vehicle Mode dropdown
    main.querySelector('#pb-vehicle-mode')?.addEventListener('change', (e) => {
      draft.vehicleMode = e.target.value;
      updateState((s) => { s.studioDraft.vehicleMode = draft.vehicleMode; }, { notify: false });
      paintView();
    });

    // Structured Text Field Bindings
    const bindField = (selector, key) => {
      const el = main.querySelector(selector);
      if (!el) return;
      el.addEventListener('input', () => {
        draft[key] = el.value;
        refreshPreview();
        schedulePersist((s) => { s.studioDraft[key] = el.value; });
      });
    };
    bindField('#pb-custom-vehicle', 'customVehicle');
    bindField('#pb-paint', 'paint');
    bindField('#pb-wheels', 'wheelsStance');
    bindField('#pb-body', 'bodyParts');
    bindField('#pb-location', 'locationLight');
    bindField('#pb-style', 'cameraStyle');
    bindField('#pb-negative', 'negativePrompt');

    // Quick Chips (Body Parts)
    main.querySelectorAll('[data-chip-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.chipId;
        const set = new Set(draft.selectedChips || []);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        draft.selectedChips = Array.from(set);
        updateState((s) => { s.studioDraft.selectedChips = draft.selectedChips; }, { notify: false });
        paintView();
      });
    });

    // Location & Style Quick Presets
    main.querySelectorAll('[data-loc-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.locationLight = btn.dataset.locPreset;
        const el = main.querySelector('#pb-location');
        if (el) el.value = draft.locationLight;
        updateState((s) => { s.studioDraft.locationLight = draft.locationLight; }, { notify: false });
        refreshPreview();
      });
    });
    main.querySelectorAll('[data-style-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.cameraStyle = btn.dataset.stylePreset;
        const el = main.querySelector('#pb-style');
        if (el) el.value = draft.cameraStyle;
        updateState((s) => { s.studioDraft.cameraStyle = draft.cameraStyle; }, { notify: false });
        refreshPreview();
      });
    });

    // Language Toggle (DE / EN)
    main.querySelectorAll('[data-prompt-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.promptLang = btn.dataset.promptLang;
        main.querySelectorAll('[data-prompt-lang]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.promptLang === draft.promptLang));
        });
        updateState((s) => { s.studioDraft.promptLang = draft.promptLang; }, { notify: false });
        refreshPreview();
      });
    });

    // Voice Input binding
    wireVoiceButtons(main);

    // Copy Prompt
    main.querySelector('#copy-prompt-btn')?.addEventListener('click', async () => {
      const latestPrompt = buildStructuredPrompt(draft, state, draft.promptLang || 'de');
      const res = await copyToClipboard(latestPrompt);
      const labelEl = main.querySelector('#copy-prompt-label');
      if (res.ok) {
        showToast('Prompt in die Zwischenablage kopiert.');
        if (labelEl) {
          labelEl.textContent = 'Prompt kopiert!';
          window.setTimeout(() => { labelEl.textContent = 'Prompt kopieren'; }, 1800);
        }
      } else {
        showToast(res.error, 'error', 4200);
      }
    });

    // Save Template / Preset
    main.querySelector('#preset-save-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameInput = main.querySelector('#preset-name-input');
      const name = (nameInput?.value || '').trim();
      if (!name) {
        showToast('Bitte zuerst einen Vorlagen-Namen eingeben.', 'error');
        nameInput?.focus();
        return;
      }
      updateState((s) => {
        s.modPresets.unshift({
          id: createId('preset'),
          name,
          selectedChips: [...(s.studioDraft.selectedChips || [])],
          customText: s.studioDraft.bodyParts || '',
          promptSnapshot: {
            vehicleMode: s.studioDraft.vehicleMode || 'garage',
            customVehicle: s.studioDraft.customVehicle || '',
            paint: s.studioDraft.paint || '',
            wheelsStance: s.studioDraft.wheelsStance || '',
            bodyParts: s.studioDraft.bodyParts || '',
            locationLight: s.studioDraft.locationLight || '',
            cameraStyle: s.studioDraft.cameraStyle || '',
            negativePrompt: s.studioDraft.negativePrompt || '',
            promptLang: s.studioDraft.promptLang || 'de',
          },
          beforeImageId: s.studioDraft.beforeImageId,
          afterImageId: s.studioDraft.afterImageId,
          createdAt: new Date().toISOString(),
        });
      });
      showToast(`Vorlage „${name}“ gespeichert.`);
    });

    // Load Template / Preset
    main.querySelectorAll('[data-load-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = state.modPresets.find((p) => p.id === btn.dataset.loadPreset);
        if (!preset) return;
        updateState((s) => {
          s.studioDraft.selectedChips = [...(preset.selectedChips || [])];
          s.studioDraft.beforeImageId = preset.beforeImageId || null;
          s.studioDraft.afterImageId = preset.afterImageId || null;
          if (preset.promptSnapshot) {
            Object.assign(s.studioDraft, preset.promptSnapshot);
          } else if (preset.customText) {
            s.studioDraft.bodyParts = preset.customText;
          }
        });
        showToast(`Vorlage „${preset.name}“ geladen.`);
      });
    });

    // Delete Template / Preset
    main.querySelectorAll('[data-delete-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = state.modPresets.find((p) => p.id === btn.dataset.deletePreset);
        if (!preset) return;
        openConfirmModal({
          title: 'Vorlage löschen?',
          message: `Die Vorlage „${preset.name}“ wird dauerhaft entfernt. Nicht mehr benötigte Bilder werden bereinigt.`,
          confirmLabel: 'Löschen',
          onConfirm: async () => {
            updateState((s) => {
              s.modPresets = s.modPresets.filter((p) => p.id !== preset.id);
            });
            await cleanupOrphanedImages(getReferencedImageIds());
            showToast(`Vorlage „${preset.name}“ gelöscht.`);
          },
        });
      });
    });
  };

  paintView();
}
