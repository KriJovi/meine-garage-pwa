import { icon } from './icons.js';
import { copyToClipboard } from './clipboard.js';
import { escapeHtml } from './format.js';
import { parseTutorialLines, parseTutorialPartsText } from './smartImport.js';
import { createId, updateState } from './store.js';
import {
  closeModal,
  openConfirmModal,
  openMaintenanceEntryModal,
  openModal,
  openSettingsModal,
  showToast,
} from './uiOverlays.js';

const TUTORIAL_CATEGORIES = [
  { id: 'wartung', label: 'Wartung' },
  { id: 'optik', label: 'Außen/Optik' },
  { id: 'innenraum', label: 'Innenraum' },
  { id: 'technik', label: 'Technik' },
];

const DIFFICULTY_LABELS = {
  leicht: 'Leicht',
  mittel: 'Mittel',
  anspruchsvoll: 'Anspruchsvoll',
};

let catFilter = 'alle';
let expandedId = null;

function tutorialCatLabel(id) {
  return TUTORIAL_CATEGORIES.find((c) => c.id === id)?.label || id || 'Wartung';
}

export function getTutorialsHeader(state) {
  const count = state.tutorials.length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('tutorials', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Tutorials</span>
        <span class="header-subtitle">${count} ${count === 1 ? 'Anleitung' : 'Anleitungen'}</span>
      </div>
    </div>
    <div class="header-actions">
      <button type="button" class="btn-icon" id="hdr-settings-btn" aria-label="Einstellungen und Daten">
        ${icon('settings', 'icon-md')}
      </button>
    </div>
  `;
}

function openTutorialModal(existing = null) {
  const isEdit = Boolean(existing);
  const partsText = isEdit
    ? existing.parts.map((p) => [p.name, p.qty, p.partNo].filter(Boolean).join(' | ')).join('\n')
    : '';
  const toolsText = isEdit ? existing.tools.join('\n') : '';
  const stepsText = isEdit ? existing.steps.map((s) => s.text).join('\n') : '';

  openModal({
    title: isEdit ? 'Tutorial bearbeiten' : 'Neues Tutorial anlegen',
    subtitle: 'Eine Zeile = ein Teil, Werkzeug oder Arbeitsschritt',
    wide: true,
    bodyHtml: `
      <form id="tut-form" class="stack-md" novalidate>
        <div class="field">
          <label for="t-title" class="label-sm text-muted">Titel</label>
          <input id="t-title" type="text" class="input" value="${escapeHtml(isEdit ? existing.title : '')}" placeholder="z. B. Ausgleichsbehälter wechseln" required>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="t-cat" class="label-sm text-muted">Kategorie</label>
            <select id="t-cat" class="select">
              ${TUTORIAL_CATEGORIES.map((c) => `
                <option value="${c.id}" ${existing?.category === c.id || (!isEdit && c.id === 'wartung') ? 'selected' : ''}>${escapeHtml(c.label)}</option>
              `).join('')}
            </select>
          </div>
          <div class="field">
            <label for="t-diff" class="label-sm text-muted">Schwierigkeit</label>
            <select id="t-diff" class="select">
              <option value="leicht" ${existing?.difficulty === 'leicht' ? 'selected' : ''}>Leicht</option>
              <option value="mittel" ${!isEdit || existing?.difficulty === 'mittel' ? 'selected' : ''}>Mittel</option>
              <option value="anspruchsvoll" ${existing?.difficulty === 'anspruchsvoll' ? 'selected' : ''}>Anspruchsvoll</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="t-time" class="label-sm text-muted">Geschätzte Zeit (optional)</label>
          <input id="t-time" type="text" class="input" value="${escapeHtml(isEdit ? existing.estimatedTime : '')}" placeholder="z. B. ~ 45 Min.">
        </div>
        <div class="field">
          <label for="t-parts" class="label-sm text-muted">Teileliste (Smart-Import: Name | Menge | Teilenr.)</label>
          <textarea id="t-parts" rows="4" class="textarea input-mono" style="font-size:12px" placeholder="Eine Zeile pro Teil, z. B.&#10;Ölfilter | 1× | HU 925/4 x&#10;Kupferring M12 | 1×">${escapeHtml(partsText)}</textarea>
        </div>
        <div class="field">
          <label for="t-tools" class="label-sm text-muted">Werkzeugliste (eine Zeile pro Werkzeug)</label>
          <textarea id="t-tools" rows="3" class="textarea" placeholder="Drehmomentschlüssel 10–50 Nm&#10;36 mm Nuss">${escapeHtml(toolsText)}</textarea>
        </div>
        <div class="field">
          <label for="t-steps" class="label-sm text-muted">Arbeitsschritte (eine Zeile = ein Schritt)</label>
          <textarea id="t-steps" rows="5" class="textarea" placeholder="1. Batterie abklemmen&#10;2. Verkleidung lösen">${escapeHtml(stepsText)}</textarea>
        </div>
        <p id="t-err" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="t-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const errEl = dialog.querySelector('#t-err');
      const submit = () => {
        const title = dialog.querySelector('#t-title').value.trim();
        if (!title) {
          errEl.textContent = 'Bitte einen Titel eingeben.';
          errEl.hidden = false;
          return;
        }
        const parsedParts = parseTutorialPartsText(dialog.querySelector('#t-parts').value, () => createId('part'));
        const tools = parseTutorialLines(dialog.querySelector('#t-tools').value);
        const stepLines = parseTutorialLines(dialog.querySelector('#t-steps').value);

        const prevPartChecked = new Map((existing?.parts || []).map((p) => [p.name.toLowerCase(), p.checked]));
        const parts = parsedParts.map((p) => ({
          ...p,
          checked: prevPartChecked.get(p.name.toLowerCase()) || false,
        }));
        const prevStepChecked = new Map((existing?.steps || []).map((s) => [s.text.toLowerCase(), s.checked]));
        const steps = stepLines.map((text) => ({
          id: createId('step'),
          text,
          checked: prevStepChecked.get(text.toLowerCase()) || false,
        }));

        const payload = {
          title,
          category: dialog.querySelector('#t-cat').value,
          difficulty: dialog.querySelector('#t-diff').value,
          estimatedTime: dialog.querySelector('#t-time').value.trim(),
          parts,
          tools,
          steps,
        };

        let savedId = existing?.id;
        updateState((s) => {
          if (isEdit) {
            const idx = s.tutorials.findIndex((t) => t.id === existing.id);
            if (idx >= 0) s.tutorials[idx] = { ...s.tutorials[idx], ...payload };
          } else {
            savedId = createId('tut');
            s.tutorials.unshift({ id: savedId, ...payload, createdAt: new Date().toISOString() });
          }
        });
        expandedId = savedId;
        closeModal();
        showToast(isEdit ? 'Tutorial aktualisiert.' : 'Tutorial gespeichert.');
      };
      dialog.querySelector('#t-save-btn').addEventListener('click', submit);
      dialog.querySelector('#tut-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function renderTutorialsView(main, state) {
  const all = state.tutorials;
  const filtered = catFilter === 'alle' ? all : all.filter((t) => t.category === catFilter);

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <div class="row-between">
        <div class="chip-row" aria-label="Tutorial-Kategorie">
          <button type="button" class="chip chip-solid" data-tut-cat="alle" aria-pressed="${catFilter === 'alle'}">Alle</button>
          ${TUTORIAL_CATEGORIES.map((c) => `
            <button type="button" class="chip chip-solid" data-tut-cat="${c.id}" aria-pressed="${catFilter === c.id}">${escapeHtml(c.label)}</button>
          `).join('')}
        </div>
      </div>

      ${all.length > 0 ? `
        <div class="row-between">
          <span class="mono-sm text-muted">${filtered.length} angezeigt</span>
          <button type="button" class="btn btn-primary btn-sm" id="add-tut-btn">
            ${icon('plus', 'icon-sm')}<span>Tutorial</span>
          </button>
        </div>
      ` : ''}

      <section class="stack-md" aria-label="Eigene Tutorials">
        ${all.length === 0 ? `
          <div class="empty-state">
            <span class="text-secondary">${icon('tutorials', 'icon-xl')}</span>
            <h2 class="headline-sm">Keine eigenen Tutorials</h2>
            <p class="body-sm text-muted">
              Lege eigene Anleitungen, Umbauten und Teilelisten an. Mehrzeiliger Text wird automatisch in abhakbare Punkte zerlegt.
            </p>
            <button type="button" class="btn btn-primary" id="empty-add-tut-btn">
              ${icon('plus', 'icon-sm')}<span>Tutorial anlegen</span>
            </button>
          </div>
        ` : filtered.length === 0 ? `
          <div class="empty-state">
            <p class="body-md">Keine Tutorials in dieser Kategorie.</p>
          </div>
        ` : filtered.map((tut) => {
          const isOpen = expandedId === tut.id;
          const partsDone = tut.parts.filter((p) => p.checked).length;
          const stepsDone = tut.steps.filter((s) => s.checked).length;
          return `
            <article class="card">
              <button type="button" class="tut-head-btn" data-toggle-tut="${escapeHtml(tut.id)}" aria-expanded="${isOpen}">
                <div class="stack-xs" style="min-width:0;text-align:left">
                  <div class="row-center" style="gap:6px;flex-wrap:wrap">
                    <span class="badge badge-cat-wartung">${escapeHtml(tutorialCatLabel(tut.category))}</span>
                    <span class="badge badge-mono">${escapeHtml(DIFFICULTY_LABELS[tut.difficulty] || tut.difficulty)}</span>
                    ${tut.estimatedTime ? `<span class="mono-sm text-outline">${escapeHtml(tut.estimatedTime)}</span>` : ''}
                  </div>
                  <h2 class="title-md">${escapeHtml(tut.title)}</h2>
                  <span class="mono-sm text-muted">
                    Teile ${partsDone}/${tut.parts.length} · Schritte ${stepsDone}/${tut.steps.length}
                  </span>
                </div>
                <span class="text-secondary">${icon(isOpen ? 'chevronDown' : 'chevronRight', 'icon-md')}</span>
              </button>

              ${isOpen ? `
                <div class="tut-body stack-md">
                  ${tut.parts.length > 0 ? `
                    <div class="stack-sm">
                      <span class="label-sm text-muted">Teileliste</span>
                      <ul class="list-card">
                        ${tut.parts.map((p) => `
                          <li class="step-row ${p.checked ? 'is-done' : ''}">
                            <input type="checkbox" class="step-checkbox" data-part-tut="${escapeHtml(tut.id)}" data-part-id="${escapeHtml(p.id)}" ${p.checked ? 'checked' : ''} aria-label="${escapeHtml(p.name)} abhaken">
                            <div class="stack-xs" style="flex:1;min-width:0">
                              <span class="body-md step-title">${escapeHtml(p.name)}</span>
                              ${(p.qty || p.partNo) ? `<span class="mono-sm text-outline">${escapeHtml([p.qty, p.partNo].filter(Boolean).join(' · '))}</span>` : ''}
                            </div>
                          </li>
                        `).join('')}
                      </ul>
                    </div>
                  ` : ''}

                  ${tut.tools.length > 0 ? `
                    <div class="stack-sm">
                      <span class="label-sm text-muted">Werkzeuge</span>
                      <ul class="list-card">
                        ${tut.tools.map((tool) => `
                          <li class="list-row">
                            <span class="text-secondary">${icon('build', 'icon-sm')}</span>
                            <span class="body-md">${escapeHtml(tool)}</span>
                          </li>
                        `).join('')}
                      </ul>
                    </div>
                  ` : ''}

                  ${tut.steps.length > 0 ? `
                    <div class="stack-sm">
                      <span class="label-sm text-muted">Arbeitsschritte</span>
                      <ol class="list-card">
                        ${tut.steps.map((st, idx) => `
                          <li class="step-row ${st.checked ? 'is-done' : ''}">
                            <input type="checkbox" class="step-checkbox" data-step-tut="${escapeHtml(tut.id)}" data-step-id="${escapeHtml(st.id)}" ${st.checked ? 'checked' : ''} aria-label="Schritt ${idx + 1} abhaken">
                            <span class="body-md step-title"><strong>${idx + 1}.</strong> ${escapeHtml(st.text)}</span>
                          </li>
                        `).join('')}
                      </ol>
                    </div>
                  ` : ''}

                  <div class="stack-sm">
                    <div class="field-grid-2">
                      <button type="button" class="btn btn-secondary btn-sm" data-copy-parts="${escapeHtml(tut.id)}" ${tut.parts.length === 0 ? 'disabled' : ''}>
                        ${icon('copy', 'icon-sm')}<span>Teileliste kopieren</span>
                      </button>
                      <button type="button" class="btn btn-primary btn-sm" data-tut-to-log="${escapeHtml(tut.id)}">
                        ${icon('checkCircle', 'icon-sm')}<span>Als Wartung</span>
                      </button>
                    </div>
                    <div class="row-between" style="justify-content:flex-end;gap:6px">
                      <button type="button" class="btn btn-ghost btn-sm" data-edit-tut="${escapeHtml(tut.id)}">
                        ${icon('edit', 'icon-sm')}<span>Bearbeiten</span>
                      </button>
                      <button type="button" class="btn-icon btn-icon-sm" data-del-tut="${escapeHtml(tut.id)}" aria-label="Tutorial löschen">
                        ${icon('trash', 'icon-sm')}
                      </button>
                    </div>
                  </div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </section>
    </div>
  `;

  document.getElementById('hdr-settings-btn')?.addEventListener('click', openSettingsModal);

  main.querySelectorAll('[data-tut-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      catFilter = btn.dataset.tutCat;
      renderTutorialsView(main, state);
    });
  });

  main.querySelector('#add-tut-btn')?.addEventListener('click', () => openTutorialModal(null));
  main.querySelector('#empty-add-tut-btn')?.addEventListener('click', () => openTutorialModal(null));

  main.querySelectorAll('[data-toggle-tut]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleTut;
      expandedId = expandedId === id ? null : id;
      renderTutorialsView(main, state);
    });
  });

  main.querySelectorAll('[data-part-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      updateState((s) => {
        const tut = s.tutorials.find((t) => t.id === cb.dataset.partTut);
        const part = tut?.parts.find((p) => p.id === cb.dataset.partId);
        if (part) part.checked = cb.checked;
      });
    });
  });

  main.querySelectorAll('[data-step-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      updateState((s) => {
        const tut = s.tutorials.find((t) => t.id === cb.dataset.stepTut);
        const step = tut?.steps.find((st) => st.id === cb.dataset.stepId);
        if (step) step.checked = cb.checked;
      });
    });
  });

  main.querySelectorAll('[data-copy-parts]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tut = state.tutorials.find((t) => t.id === btn.dataset.copyParts);
      if (!tut) return;
      const lines = tut.parts.map((p) => {
        const meta = [p.qty, p.partNo].filter(Boolean).join(' · ');
        return `- ${p.name}${meta ? ` (${meta})` : ''}`;
      });
      const res = await copyToClipboard(`${tut.title} — Teileliste:\n${lines.join('\n')}`);
      if (res.ok) showToast('Teileliste kopiert.');
      else showToast(res.error, 'error', 4000);
    });
  });

  main.querySelectorAll('[data-tut-to-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tut = state.tutorials.find((t) => t.id === btn.dataset.tutToLog);
      if (!tut) return;
      const partsNote = tut.parts.map((p) => p.name).join(', ');
      openMaintenanceEntryModal({
        prefill: {
          title: tut.title,
          category: tut.category === 'optik' || tut.category === 'innenraum' ? 'umbau' : 'wartung',
          note: partsNote ? `Teile: ${partsNote}` : '',
        },
      });
    });
  });

  main.querySelectorAll('[data-edit-tut]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tut = state.tutorials.find((t) => t.id === btn.dataset.editTut);
      if (tut) openTutorialModal(tut);
    });
  });

  main.querySelectorAll('[data-del-tut]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tut = state.tutorials.find((t) => t.id === btn.dataset.delTut);
      if (!tut) return;
      openConfirmModal({
        title: 'Tutorial löschen?',
        message: `„${tut.title}“ wird dauerhaft entfernt.`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.tutorials = s.tutorials.filter((t) => t.id !== tut.id);
          });
          if (expandedId === tut.id) expandedId = null;
          showToast('Tutorial gelöscht.');
        },
      });
    });
  });
}
