import { icon } from './icons.js';
import {
  escapeHtml,
  formatBytes,
  formatDateDE,
  formatEuro,
  parseGermanNumber,
  todayISO,
} from './format.js';
import { compressImageFile } from './imageCompress.js';
import { cleanupOrphanedImages, getImageUrl, putImage } from './imageDb.js';
import { createId, getReferencedImageIds, updateState } from './store.js';
import { closeModal, openConfirmModal, openImageLightbox, openModal, showToast } from './uiOverlays.js';
import { voiceButtonHtml, voiceStatusHtml, wireVoiceButtons } from './voiceInput.js';

let docFilter = 'alle';

const DOC_CATEGORIES = {
  rechnung: 'Rechnung',
  abe: 'ABE / Gutachten',
  umbau: 'Umbau',
  sonstiges: 'Sonstiges',
};

function docCategoryLabel(cat) {
  return DOC_CATEGORIES[cat] || 'Sonstiges';
}

function docBadgeClass(cat) {
  if (cat === 'abe') return 'badge-cat-umbau';
  if (cat === 'rechnung') return 'badge-cat-wartung';
  return 'badge-cat-reparatur';
}

export function getVaultHeader(state) {
  const count = (state.documents || []).length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('folder', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Belege-Tresor</span>
        <span class="header-subtitle">Rechnungen, ABE &amp; Gutachten</span>
      </div>
    </div>
    <span class="badge-mono">${count} ${count === 1 ? 'Datei' : 'Dateien'}</span>
  `;
}

function openDocumentModal(existing = null, onSaved) {
  const isEdit = Boolean(existing);
  let pendingFile = null;

  openModal({
    title: isEdit ? 'Beleg bearbeiten' : 'Neuer Beleg / Gutachten',
    subtitle: 'Foto wird automatisch komprimiert & lokal in IndexedDB gespeichert',
    bodyHtml: `
      <form id="doc-form" class="stack-md" novalidate>
        <div class="field">
          <label for="doc-file" class="upload-zone">
            <span class="text-primary">${icon('camera', 'icon-md')}</span>
            <span class="label-md" id="doc-file-label">${isEdit && existing.imageId ? 'Neues Foto wählen (optional)' : 'Foto / Scan auswählen'}</span>
            <span class="body-sm text-muted">JPG, PNG oder WebP · max. 1440 px lokal</span>
          </label>
          <input id="doc-file" type="file" accept="image/*" hidden>
        </div>

        <div class="field">
          <label for="doc-title" class="label-md text-muted">Titel</label>
          <input id="doc-title" type="text" class="input" value="${escapeHtml(isEdit ? existing.title : '')}" placeholder="z. B. ABE Avus MB4 oder Rechnung Öl" required>
        </div>

        <div class="field-grid-2">
          <div class="field">
            <label for="doc-cat" class="label-md text-muted">Kategorie</label>
            <select id="doc-cat" class="select">
              ${Object.entries(DOC_CATEGORIES).map(([k, lbl]) => `
                <option value="${k}" ${existing?.category === k || (!isEdit && k === 'rechnung') ? 'selected' : ''}>${escapeHtml(lbl)}</option>
              `).join('')}
            </select>
          </div>
          <div class="field">
            <label for="doc-date" class="label-md text-muted">Datum</label>
            <input id="doc-date" type="date" class="input input-mono" value="${escapeHtml(isEdit ? existing.date : todayISO())}" required>
          </div>
        </div>

        <div class="field">
          <label for="doc-amount" class="label-md text-muted">Betrag in € (optional)</label>
          <input id="doc-amount" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(isEdit && existing.amount !== null ? existing.amount.toFixed(2).replace('.', ',') : '')}" placeholder="z. B. 89,50">
        </div>

        <div class="field">
          <div class="field-label-row">
            <label for="doc-note" class="label-md text-muted">Notiz (optional)</label>
            ${voiceButtonHtml('doc-note', 'Diktieren')}
          </div>
          <textarea id="doc-note" rows="2" class="textarea" placeholder="z. B. Prüfnummer, KBA-Nr., Werkstatt…">${escapeHtml(isEdit ? existing.note : '')}</textarea>
          ${voiceStatusHtml('doc-note')}
        </div>

        <p id="doc-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="doc-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      wireVoiceButtons(dialog);
      const fileInput = dialog.querySelector('#doc-file');
      const fileLabel = dialog.querySelector('#doc-file-label');
      const errEl = dialog.querySelector('#doc-error');
      const saveBtn = dialog.querySelector('#doc-save-btn');

      fileInput?.addEventListener('change', () => {
        const f = fileInput.files?.[0];
        if (!f) return;
        pendingFile = f;
        fileLabel.textContent = `Ausgewählt: ${f.name}`;
      });

      const submit = async () => {
        const title = dialog.querySelector('#doc-title').value.trim();
        const category = dialog.querySelector('#doc-cat').value;
        const date = dialog.querySelector('#doc-date').value.trim();
        const amountRaw = dialog.querySelector('#doc-amount').value.trim();
        const note = dialog.querySelector('#doc-note').value.trim();

        if (!title) {
          errEl.textContent = 'Bitte einen Titel eingeben.';
          errEl.hidden = false;
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          errEl.textContent = 'Bitte ein gültiges Datum wählen.';
          errEl.hidden = false;
          return;
        }
        let amount = null;
        if (amountRaw) {
          const parsed = parseGermanNumber(amountRaw);
          if (!Number.isFinite(parsed) || parsed < 0) {
            errEl.textContent = 'Bitte einen gültigen Betrag eingeben.';
            errEl.hidden = false;
            return;
          }
          amount = Math.round(parsed * 100) / 100;
        }

        if (!isEdit && !pendingFile) {
          errEl.textContent = 'Bitte ein Foto oder einen Scan auswählen.';
          errEl.hidden = false;
          return;
        }

        saveBtn.disabled = true;
        errEl.hidden = true;
        try {
          let imageMeta = isEdit
            ? {
                imageId: existing.imageId || null,
                width: existing.width || null,
                height: existing.height || null,
                size: existing.size || null,
              }
            : { imageId: null, width: null, height: null, size: null };

          if (pendingFile) {
            const compressed = await compressImageFile(pendingFile, { maxEdge: 1440, quality: 0.82 });
            const stored = await putImage(compressed.blob, {
              width: compressed.width,
              height: compressed.height,
              role: 'vault',
            });
            imageMeta = {
              imageId: stored.id,
              width: stored.width,
              height: stored.height,
              size: stored.size,
            };
          }

          closeModal();
          onSaved({ title, category, date, amount, note, ...imageMeta });
        } catch (err) {
          errEl.textContent = err?.message || 'Datei konnte nicht gespeichert werden.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      };

      saveBtn.addEventListener('click', submit);
      dialog.querySelector('#doc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function renderVaultView(main, state, { openNew = false } = {}) {
  const docs = [...(state.documents || [])].sort((a, b) => b.date.localeCompare(a.date));
  const filtered = docFilter === 'alle' ? docs : docs.filter((d) => d.category === docFilter);

  const paintView = async () => {
    const thumbUrls = await Promise.all(
      filtered.map((d) => (d.imageId ? getImageUrl(d.imageId) : Promise.resolve(null))),
    );

    main.innerHTML = `
      <div class="stack-lg view-enter">
        <section class="card card-pad stack-md">
          <div class="row-between">
            <div class="stack-sm" style="gap:2px">
              <h1 class="headline-md">Belege &amp; Gutachten</h1>
              <span class="body-sm text-muted">Griffbereit für Kontrolle, TÜV &amp; Verkauf</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="add-doc-btn">
              ${icon('plus', 'icon-sm')}<span>Beleg</span>
            </button>
          </div>
          <p class="body-sm text-outline">
            Hinweis: Bilder werden komprimiert in IndexedDB gespeichert und sind nicht Teil des JSON-Backups.
          </p>
        </section>

        <!-- Kategorie-Filter -->
        <section aria-label="Beleg-Filter" class="chip-row">
          ${[
            ['alle', 'Alle', docs.length],
            ['rechnung', 'Rechnung', docs.filter((d) => d.category === 'rechnung').length],
            ['abe', 'ABE', docs.filter((d) => d.category === 'abe').length],
            ['umbau', 'Umbau', docs.filter((d) => d.category === 'umbau').length],
            ['sonstiges', 'Sonst.', docs.filter((d) => d.category === 'sonstiges').length],
          ].map(([k, lbl, cnt]) => `
            <button type="button" class="chip chip-solid" data-doc-filter="${k}" aria-pressed="${docFilter === k}">
              <span>${lbl}</span>
              <span class="mono-sm" style="opacity:0.8">${cnt}</span>
            </button>
          `).join('')}
        </section>

        <!-- Beleg-Liste -->
        <section class="stack-md">
          ${filtered.length === 0 ? `
            <div class="empty-state">
              <span class="text-secondary">${icon('shield', 'icon-xl')}</span>
              <p class="body-md">${docs.length === 0 ? 'Noch keine Belege oder Gutachten abgelegt.' : 'Keine Belege in dieser Kategorie.'}</p>
              <button type="button" class="btn btn-secondary btn-sm" id="empty-add-doc-btn">Ersten Beleg hochladen</button>
            </div>
          ` : filtered.map((doc, idx) => {
            const url = thumbUrls[idx];
            return `
              <article class="doc-card">
                <button type="button" class="doc-thumb-btn" data-view-doc="${escapeHtml(doc.id)}" ${url ? '' : 'disabled'} aria-label="${escapeHtml(doc.title)} im Vollbild öffnen">
                  ${url
                    ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(doc.title)}" class="doc-thumb">`
                    : `<span class="text-outline">${icon('folder', 'icon-lg')}</span>`
                  }
                </button>
                <div class="doc-info">
                  <div class="row-between" style="gap:6px">
                    <span class="badge ${docBadgeClass(doc.category)}">${escapeHtml(docCategoryLabel(doc.category))}</span>
                    <span class="mono-sm text-muted">${formatDateDE(doc.date)}</span>
                  </div>
                  <h2 class="title-md" style="font-size:15px">${escapeHtml(doc.title)}</h2>
                  <span class="mono-sm text-secondary">
                    ${doc.amount !== null ? formatEuro(doc.amount) : 'Ohne Betrag'}${doc.size ? ` · ${formatBytes(doc.size)}` : ''}
                  </span>
                  ${doc.note ? `<p class="body-sm text-muted">${escapeHtml(doc.note)}</p>` : ''}
                  <div class="row-center" style="margin-top:4px;gap:6px;flex-wrap:wrap">
                    <button type="button" class="btn btn-secondary btn-sm" data-view-doc="${escapeHtml(doc.id)}" ${url ? '' : 'disabled'}>
                      ${icon('zoomIn', 'icon-sm')}<span>Vollbild</span>
                    </button>
                    ${url ? `
                      <a href="${escapeHtml(url)}" download="${escapeHtml(`${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.jpg`)}" class="btn-icon btn-icon-sm" aria-label="Download">
                        ${icon('download', 'icon-sm')}
                      </a>
                    ` : ''}
                    <button type="button" class="btn-icon btn-icon-sm" data-edit-doc="${escapeHtml(doc.id)}" aria-label="Beleg bearbeiten">
                      ${icon('edit', 'icon-sm')}
                    </button>
                    <button type="button" class="btn-icon btn-icon-sm" data-del-doc="${escapeHtml(doc.id)}" aria-label="Beleg löschen">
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

    const handleAdd = () => {
      openDocumentModal(null, async (payload) => {
        updateState((s) => {
          s.documents.push({ id: createId('doc'), ...payload });
        });
        showToast('Beleg im Tresor gespeichert.');
      });
    };

    main.querySelector('#add-doc-btn')?.addEventListener('click', handleAdd);
    main.querySelector('#empty-add-doc-btn')?.addEventListener('click', handleAdd);

    main.querySelectorAll('[data-doc-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        docFilter = btn.dataset.docFilter;
        paintView();
      });
    });

    main.querySelectorAll('[data-view-doc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const doc = docs.find((d) => d.id === btn.dataset.viewDoc);
        if (!doc || !doc.imageId) return;
        const url = await getImageUrl(doc.imageId);
        if (!url) {
          showToast('Bild konnte aus IndexedDB nicht geladen werden.', 'error');
          return;
        }
        openImageLightbox({
          src: url,
          title: doc.title,
          subtitle: `${docCategoryLabel(doc.category)} · ${formatDateDE(doc.date)}${doc.amount !== null ? ` · ${formatEuro(doc.amount)}` : ''}`,
          filename: `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.jpg`,
        });
      });
    });

    main.querySelectorAll('[data-edit-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const doc = docs.find((d) => d.id === btn.dataset.editDoc);
        if (!doc) return;
        openDocumentModal(doc, async (payload) => {
          updateState((s) => {
            const idx = s.documents.findIndex((i) => i.id === doc.id);
            if (idx >= 0) s.documents[idx] = { ...s.documents[idx], ...payload };
          });
          await cleanupOrphanedImages(getReferencedImageIds());
          showToast('Beleg aktualisiert.');
        });
      });
    });

    main.querySelectorAll('[data-del-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const doc = docs.find((d) => d.id === btn.dataset.delDoc);
        if (!doc) return;
        openConfirmModal({
          title: 'Beleg löschen?',
          message: `„${doc.title}“ und das zugehörige Bild werden dauerhaft entfernt.`,
          confirmLabel: 'Löschen',
          onConfirm: async () => {
            updateState((s) => {
              s.documents = s.documents.filter((i) => i.id !== doc.id);
            });
            await cleanupOrphanedImages(getReferencedImageIds());
            showToast('Beleg gelöscht.');
          },
        });
      });
    });

    if (openNew) {
      window.requestAnimationFrame(handleAdd);
    }
  };

  paintView();
}
