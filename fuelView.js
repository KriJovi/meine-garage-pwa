import { icon } from './icons.js';
import {
  escapeHtml,
  formatDateDE,
  formatEuro,
  formatKm,
  parseGermanNumber,
  parseKmInput,
  todayISO,
} from './format.js';
import {
  FUEL_TYPE_LABELS,
  computeFuelMetrics,
  fixedCategoryLabel,
  formatConsumption,
  formatCostPerKm,
  formatLiters,
  formatPricePerLiter,
  fuelTypeLabel,
} from './fuelCalc.js';
import { createId, updateState } from './store.js';
import { openConfirmModal, openModal, showToast } from './uiOverlays.js';
import { voiceButtonHtml, voiceStatusHtml, wireVoiceButtons } from './voiceInput.js';

let chartMode = 'consumption'; // 'consumption' | 'monthly'
let quickFormOpen = false;

export function getFuelHeader(state) {
  const count = (state.fuelEntries || []).length;
  return `
    <div class="header-left">
      <div class="brand-mark">${icon('fuel', 'icon-md')}</div>
      <div class="header-titles">
        <span class="headline-sm header-title">Tank &amp; Kosten</span>
        <span class="header-subtitle">BMW E46 320Ci · ${escapeHtml(state.vehicle.engineCode)}</span>
      </div>
    </div>
    <span class="badge-mono">${count} ${count === 1 ? 'Stopp' : 'Stopps'}</span>
  `;
}

function renderBarChartSvg(items, { valueKey, formatValue, avgValue = null, emptyText }) {
  if (!items || items.length === 0) {
    return `<div class="chart-empty body-sm text-muted">${escapeHtml(emptyText)}</div>`;
  }
  const width = 340;
  const height = 158;
  const padTop = 26;
  const padBottom = 28;
  const padX = 12;
  const plotH = height - padTop - padBottom;
  const plotW = width - padX * 2;
  const maxVal = Math.max(
    1,
    ...items.map((d) => Number(d[valueKey]) || 0),
    avgValue || 0,
  ) * 1.15;

  const slotW = plotW / items.length;
  const barW = Math.min(38, Math.max(18, slotW * 0.62));

  const barsHtml = items.map((d, idx) => {
    const val = Math.max(0, Number(d[valueKey]) || 0);
    const barH = Math.max(val > 0 ? 4 : 2, (val / maxVal) * plotH);
    const x = padX + idx * slotW + (slotW - barW) / 2;
    const y = padTop + (plotH - barH);
    const cx = x + barW / 2;
    const fill = val > 0 ? 'var(--primary-container)' : 'var(--surface-container-highest)';
    return `
      <g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${fill}" />
        <text x="${cx.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" fill="var(--on-surface)" font-family="Red Hat Mono, monospace" font-size="9.5" font-weight="600">${escapeHtml(formatValue(val))}</text>
        <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="var(--on-surface-variant)" font-family="Commissioner, sans-serif" font-size="10" font-weight="600">${escapeHtml(d.label)}</text>
      </g>
    `;
  }).join('');

  let avgLineHtml = '';
  if (Number.isFinite(avgValue) && avgValue > 0) {
    const ay = padTop + (plotH - (avgValue / maxVal) * plotH);
    avgLineHtml = `
      <line x1="${padX}" y1="${ay.toFixed(1)}" x2="${width - padX}" y2="${ay.toFixed(1)}" stroke="var(--tertiary)" stroke-width="1.4" stroke-dasharray="4 3" />
      <text x="${width - padX}" y="${Math.max(11, ay - 4).toFixed(1)}" text-anchor="end" fill="var(--tertiary)" font-family="Red Hat Mono, monospace" font-size="9">Ø ${escapeHtml(formatValue(avgValue))}</text>
    `;
  }

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Balkendiagramm">
      <line x1="${padX}" y1="${padTop + plotH}" x2="${width - padX}" y2="${padTop + plotH}" stroke="var(--outline-variant)" stroke-width="1" />
      ${avgLineHtml}
      ${barsHtml}
    </svg>
  `;
}

function buildFuelFormFields(idPrefix, values, priceMode = 'total') {
  return `
    <div class="field-grid-2">
      <div class="field">
        <label for="${idPrefix}-date" class="label-md text-muted">Datum</label>
        <input id="${idPrefix}-date" name="date" type="date" class="input input-mono" value="${escapeHtml(values.date)}" required>
      </div>
      <div class="field">
        <label for="${idPrefix}-km" class="label-md text-muted">Kilometerstand</label>
        <input id="${idPrefix}-km" name="km" type="text" inputmode="numeric" class="input input-mono" value="${escapeHtml(values.km)}" required>
      </div>
    </div>

    <div class="field-grid-2">
      <div class="field">
        <label for="${idPrefix}-liters" class="label-md text-muted">Liter</label>
        <input id="${idPrefix}-liters" name="liters" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(values.liters)}" placeholder="55,00" required>
      </div>
      <div class="field">
        <label for="${idPrefix}-type" class="label-md text-muted">Spritsorte</label>
        <select id="${idPrefix}-type" name="fuelType" class="select">
          ${Object.entries(FUEL_TYPE_LABELS).map(([k, lbl]) => `
            <option value="${k}" ${values.fuelType === k ? 'selected' : ''}>${escapeHtml(lbl)}</option>
          `).join('')}
        </select>
      </div>
    </div>

    <div class="field">
      <div class="row-between">
        <label for="${idPrefix}-price" class="label-md text-muted" id="${idPrefix}-price-label">
          ${priceMode === 'perLiter' ? 'Preis pro Liter (€/L)' : 'Gesamtpreis (€)'}
        </label>
        <div class="seg-mini" role="group" aria-label="Preiseingabe-Modus">
          <button type="button" class="seg-mini-btn" data-price-mode="total" aria-pressed="${priceMode === 'total'}">Gesamt €</button>
          <button type="button" class="seg-mini-btn" data-price-mode="perLiter" aria-pressed="${priceMode === 'perLiter'}">€/Liter</button>
        </div>
      </div>
      <input id="${idPrefix}-price" name="price" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(values.priceInput)}" placeholder="${priceMode === 'perLiter' ? '1,859' : '102,40'}" required>
      <span class="mono-sm text-secondary" id="${idPrefix}-calc-hint"></span>
    </div>

    <label class="toggle-row" for="${idPrefix}-full">
      <span class="body-md">Vollgetankt (für L/100 km Berechnung)</span>
      <input id="${idPrefix}-full" name="fullTank" type="checkbox" class="step-checkbox" ${values.fullTank ? 'checked' : ''}>
    </label>

    <div class="field">
      <div class="field-label-row">
        <label for="${idPrefix}-note" class="label-md text-muted">Notiz (optional)</label>
        ${voiceButtonHtml(`${idPrefix}-note`, 'Diktieren')}
      </div>
      <input id="${idPrefix}-note" name="note" type="text" class="input" value="${escapeHtml(values.note)}" placeholder="z. B. Aral, Autobahn, Winterreifen">
      ${voiceStatusHtml(`${idPrefix}-note`)}
    </div>
  `;
}

function wireFuelForm(container, idPrefix, initialMode = 'total') {
  wireVoiceButtons(container);
  let mode = initialMode;
  const litersInput = container.querySelector(`#${idPrefix}-liters`);
  const priceInput = container.querySelector(`#${idPrefix}-price`);
  const priceLabel = container.querySelector(`#${idPrefix}-price-label`);
  const hint = container.querySelector(`#${idPrefix}-calc-hint`);

  const updateHint = () => {
    const l = parseGermanNumber(litersInput.value);
    const p = parseGermanNumber(priceInput.value);
    if (!Number.isFinite(l) || l <= 0 || !Number.isFinite(p) || p < 0) {
      hint.textContent = '';
      return;
    }
    if (mode === 'total') {
      hint.textContent = `≈ ${formatPricePerLiter(p / l)}`;
    } else {
      hint.textContent = `≈ Gesamt ${formatEuro(p * l)}`;
    }
  };

  container.querySelectorAll('[data-price-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.priceMode;
      if (nextMode === mode) return;
      const l = parseGermanNumber(litersInput.value);
      const p = parseGermanNumber(priceInput.value);
      mode = nextMode;
      container.querySelectorAll('[data-price-mode]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.priceMode === mode));
      });
      priceLabel.textContent = mode === 'perLiter' ? 'Preis pro Liter (€/L)' : 'Gesamtpreis (€)';
      priceInput.placeholder = mode === 'perLiter' ? '1,859' : '102,40';
      if (Number.isFinite(l) && l > 0 && Number.isFinite(p) && p >= 0) {
        priceInput.value = mode === 'perLiter'
          ? (p / l).toFixed(3).replace('.', ',')
          : (p * l).toFixed(2).replace('.', ',');
      }
      updateHint();
    });
  });

  litersInput.addEventListener('input', updateHint);
  priceInput.addEventListener('input', updateHint);
  updateHint();

  return {
    readValues() {
      const dateVal = container.querySelector(`#${idPrefix}-date`).value.trim();
      const kmVal = parseKmInput(container.querySelector(`#${idPrefix}-km`).value);
      const litersVal = parseGermanNumber(litersInput.value);
      const rawPrice = parseGermanNumber(priceInput.value);
      const fuelType = container.querySelector(`#${idPrefix}-type`).value;
      const fullTank = container.querySelector(`#${idPrefix}-full`).checked;
      const note = container.querySelector(`#${idPrefix}-note`).value.trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) return { error: 'Bitte ein gültiges Datum wählen.' };
      if (!Number.isFinite(kmVal) || kmVal < 0 || kmVal > 9999999) return { error: 'Bitte einen gültigen Kilometerstand eingeben.' };
      if (!Number.isFinite(litersVal) || litersVal <= 0 || litersVal > 500) return { error: 'Bitte eine gültige Litermenge eingeben.' };
      if (!Number.isFinite(rawPrice) || rawPrice < 0) return { error: 'Bitte einen gültigen Preis eingeben.' };

      const totalCost = mode === 'total' ? rawPrice : rawPrice * litersVal;
      const pricePerLiter = mode === 'total' ? rawPrice / litersVal : rawPrice;
      return {
        data: {
          date: dateVal,
          km: Math.round(kmVal),
          liters: Math.round(litersVal * 100) / 100,
          totalCost: Math.round(totalCost * 100) / 100,
          pricePerLiter: Math.round(pricePerLiter * 1000) / 1000,
          fuelType,
          fullTank,
          note,
        },
      };
    },
  };
}

function openFuelEditModal(entry, onSave) {
  openModal({
    title: 'Tankstopp bearbeiten',
    bodyHtml: `
      <form id="fuel-edit-form" class="stack-md" novalidate>
        ${buildFuelFormFields('fe', {
          date: entry.date,
          km: entry.km,
          liters: entry.liters.toFixed(2).replace('.', ','),
          fuelType: entry.fuelType,
          priceInput: entry.totalCost.toFixed(2).replace('.', ','),
          fullTank: entry.fullTank,
          note: entry.note || '',
        }, 'total')}
        <p id="fe-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="fe-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const form = dialog.querySelector('#fuel-edit-form');
      const errEl = dialog.querySelector('#fe-error');
      const reader = wireFuelForm(form, 'fe', 'total');
      const submit = () => {
        const res = reader.readValues();
        if (res.error) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        onSave(res.data);
      };
      dialog.querySelector('#fe-save-btn').addEventListener('click', submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

function openFixedCostModal(existing = null, onSave) {
  const isEdit = Boolean(existing);
  openModal({
    title: isEdit ? 'Fixkosten bearbeiten' : 'Fixkosten hinzufügen',
    subtitle: 'Versicherung, Steuer oder sonstige laufende Kosten',
    bodyHtml: `
      <form id="fixed-cost-form" class="stack-md" novalidate>
        <div class="field-grid-2">
          <div class="field">
            <label for="fc-date" class="label-md text-muted">Datum</label>
            <input id="fc-date" name="date" type="date" class="input input-mono" value="${escapeHtml(isEdit ? existing.date : todayISO())}" required>
          </div>
          <div class="field">
            <label for="fc-cat" class="label-md text-muted">Kategorie</label>
            <select id="fc-cat" name="category" class="select">
              <option value="versicherung" ${existing?.category === 'versicherung' ? 'selected' : ''}>Versicherung</option>
              <option value="steuer" ${existing?.category === 'steuer' ? 'selected' : ''}>Steuer</option>
              <option value="sonstiges" ${!isEdit || existing?.category === 'sonstiges' ? 'selected' : ''}>Sonstiges</option>
            </select>
          </div>
        </div>
        <div class="field-grid-2">
          <div class="field">
            <label for="fc-title" class="label-md text-muted">Bezeichnung</label>
            <input id="fc-title" name="title" type="text" class="input" value="${escapeHtml(isEdit ? existing.title : '')}" placeholder="z. B. Kfz-Steuer 2027" required>
          </div>
          <div class="field">
            <label for="fc-amount" class="label-md text-muted">Betrag (€)</label>
            <input id="fc-amount" name="amount" type="text" inputmode="decimal" class="input input-mono" value="${escapeHtml(isEdit ? existing.amount.toFixed(2).replace('.', ',') : '')}" placeholder="148,00" required>
          </div>
        </div>
        <div class="field">
          <label for="fc-note" class="label-md text-muted">Notiz (optional)</label>
          <input id="fc-note" name="note" type="text" class="input" value="${escapeHtml(isEdit ? existing.note : '')}" placeholder="z. B. SF-Klasse, Anbieter">
        </div>
        <p id="fc-error" class="form-error" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Abbrechen</button>
      <button type="button" class="btn btn-primary btn-sm" id="fc-save-btn">${icon('save', 'icon-sm')}<span>Speichern</span></button>
    `,
    onMount(dialog) {
      const form = dialog.querySelector('#fixed-cost-form');
      const errEl = dialog.querySelector('#fc-error');
      const submit = () => {
        const dateVal = form.date.value.trim();
        const catVal = form.category.value;
        const titleVal = form.title.value.trim();
        const amountVal = parseGermanNumber(form.amount.value);
        const noteVal = form.note.value.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
          errEl.textContent = 'Bitte ein gültiges Datum wählen.';
          errEl.hidden = false;
          return;
        }
        if (!titleVal) {
          errEl.textContent = 'Bitte eine Bezeichnung eingeben.';
          errEl.hidden = false;
          return;
        }
        if (!Number.isFinite(amountVal) || amountVal < 0) {
          errEl.textContent = 'Bitte einen gültigen Betrag eingeben.';
          errEl.hidden = false;
          return;
        }
        onSave({
          date: dateVal,
          category: catVal,
          title: titleVal,
          amount: Math.round(amountVal * 100) / 100,
          note: noteVal,
        });
      };
      dialog.querySelector('#fc-save-btn').addEventListener('click', submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

export function renderFuelView(main, state, { openNew = false } = {}) {
  if (openNew) quickFormOpen = true;

  const fuelEntries = state.fuelEntries || [];
  const fixedCosts = state.fixedCosts || [];
  const metrics = computeFuelMetrics(fuelEntries, state.logbookEntries || [], fixedCosts);

  const sortedDesc = [...fuelEntries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.km - a.km;
  });

  const sortedFixed = [...fixedCosts].sort((a, b) => b.date.localeCompare(a.date));

  const consumptionSeries = metrics.segments.slice(-6).map((seg) => ({
    label: formatDateDE(seg.date).slice(0, 5),
    value: seg.lPer100,
  }));
  const monthlySeries = metrics.monthlySeries.map((m) => ({
    label: m.label,
    value: m.total,
  }));

  const chartSvg = chartMode === 'consumption'
    ? renderBarChartSvg(consumptionSeries, {
        valueKey: 'value',
        formatValue: (v) => `${v.toFixed(1).replace('.', ',')}`,
        avgValue: metrics.avgConsumption,
        emptyText: 'Mindestens zwei Vollbetankungen nötig, um Verbrauch zu berechnen.',
      })
    : renderBarChartSvg(monthlySeries, {
        valueKey: 'value',
        formatValue: (v) => `${Math.round(v)}€`,
        avgValue: null,
        emptyText: 'Keine Monatskosten vorhanden.',
      });

  const bd = metrics.costBreakdown;
  const breakdownRows = [
    { key: 'fuel', label: 'Tanken', value: bd.fuel, share: bd.shares.fuel, color: 'var(--primary)' },
    { key: 'maint', label: 'Wartung & Reparatur', value: bd.maintenanceRepair, share: bd.shares.maintenanceRepair, color: 'var(--secondary)' },
    { key: 'mods', label: 'Umbau & Tuning', value: bd.mods, share: bd.shares.mods, color: 'var(--primary-container)' },
    { key: 'fixed', label: 'Fixkosten (Steuer/Vers.)', value: bd.fixed, share: bd.shares.fixed, color: 'var(--tertiary)' },
  ];

  main.innerHTML = `
    <div class="stack-lg view-enter">
      <!-- KPI-Übersicht -->
      <section class="kpi-grid-2" aria-label="Verbrauchs- und Kosten-Kennzahlen">
        <div class="card card-pad stack-sm" style="gap:4px">
          <span class="label-sm text-muted">Ø Verbrauch</span>
          <span class="mono-lg text-primary tabular-nums">${formatConsumption(metrics.avgConsumption)}</span>
          <span class="body-sm text-outline">${metrics.latestConsumption ? `Letzter: ${formatConsumption(metrics.latestConsumption)}` : '2 Vollbetankungen nötig'}</span>
        </div>
        <div class="card card-pad stack-sm" style="gap:4px">
          <span class="label-sm text-muted">Kraftstoff / km</span>
          <span class="mono-lg tabular-nums">${formatCostPerKm(metrics.fuelCostPerKm)}</span>
          <span class="body-sm text-outline">${metrics.totalDrivenSegKm > 0 ? `Basis: ${formatKm(metrics.totalDrivenSegKm)}` : 'Noch keine Spanne'}</span>
        </div>
        <div class="card card-pad stack-sm" style="gap:4px">
          <span class="label-sm text-muted">Monatskosten</span>
          <span class="mono-lg tabular-nums">${formatEuro(metrics.monthTotal)}</span>
          <span class="body-sm text-outline">Aktueller Monat</span>
        </div>
        <div class="card card-pad stack-sm" style="gap:4px">
          <span class="label-sm text-muted">Jahreskosten</span>
          <span class="mono-lg tabular-nums">${formatEuro(metrics.yearTotal)}</span>
          <span class="body-sm text-outline">${new Date().getFullYear()} gesamt</span>
        </div>
      </section>

      <!-- Schnelleingabe Tankstopp -->
      <section class="card card-pad stack-md" aria-labelledby="quick-fuel-heading">
        <div class="row-between">
          <h2 id="quick-fuel-heading" class="headline-sm">Schnelleingabe Tankstopp</h2>
          <button type="button" class="btn ${quickFormOpen ? 'btn-secondary' : 'btn-primary'} btn-sm" id="toggle-fuel-form-btn">
            ${icon(quickFormOpen ? 'close' : 'plus', 'icon-sm')}
            <span>${quickFormOpen ? 'Ausblenden' : 'Neuer Stopp'}</span>
          </button>
        </div>

        ${quickFormOpen ? `
          <form id="fuel-quick-form" class="stack-md" novalidate>
            ${buildFuelFormFields('fq', {
              date: todayISO(),
              km: state.vehicle.mileageKm,
              liters: '',
              fuelType: 'super98',
              priceInput: '',
              fullTank: true,
              note: '',
            }, 'total')}
            <p id="fq-error" class="form-error" hidden></p>
            <button type="submit" class="btn btn-primary btn-full">
              ${icon('fuel', 'icon-sm')}
              <span>Tankstopp speichern</span>
            </button>
          </form>
        ` : ''}
      </section>

      <!-- Balkendiagramm (Inline SVG, keine Library) -->
      <section class="card card-pad stack-md" aria-labelledby="chart-heading">
        <div class="section-header">
          <h2 id="chart-heading" class="headline-sm">Auswertung</h2>
          <div class="seg-mini" role="group" aria-label="Diagramm-Ansicht">
            <button type="button" class="seg-mini-btn" data-chart-mode="consumption" aria-pressed="${chartMode === 'consumption'}">L/100</button>
            <button type="button" class="seg-mini-btn" data-chart-mode="monthly" aria-pressed="${chartMode === 'monthly'}">Monat €</button>
          </div>
        </div>
        ${chartSvg}
      </section>

      <!-- Kosten-Aufteilung -->
      <section class="card card-pad stack-md" aria-labelledby="breakdown-heading">
        <div class="section-header">
          <h2 id="breakdown-heading" class="headline-sm">Kosten-Aufteilung</h2>
          <span class="mono-md text-primary tabular-nums">${formatEuro(bd.grandTotal)}</span>
        </div>

        <div class="stack-sm">
          ${breakdownRows.map((row) => `
            <div class="breakdown-row">
              <div class="row-between">
                <span class="body-sm">${escapeHtml(row.label)}</span>
                <span class="mono-sm tabular-nums">${formatEuro(row.value)} · ${row.share.toFixed(0)} %</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${Math.min(100, row.share)}%;background:${row.color}"></div>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="row-between" style="padding-top:4px;border-top:1px solid var(--outline-variant)">
          <span class="label-sm text-muted">Fixkosten (${sortedFixed.length})</span>
          <button type="button" class="btn btn-secondary btn-sm" id="add-fixed-cost-btn">
            ${icon('plus', 'icon-sm')}<span>Fixkosten</span>
          </button>
        </div>

        ${sortedFixed.length > 0 ? `
          <div class="stack-sm">
            ${sortedFixed.map((fc) => `
              <div class="card-sub row-between" style="align-items:flex-start">
                <div class="stack-sm" style="gap:2px;min-width:0">
                  <span class="body-md" style="font-weight:600">${escapeHtml(fc.title)}</span>
                  <span class="mono-sm text-muted">${formatDateDE(fc.date)} · ${escapeHtml(fixedCategoryLabel(fc.category))}${fc.note ? ` · ${escapeHtml(fc.note)}` : ''}</span>
                </div>
                <div class="row-center" style="gap:6px;flex-shrink:0">
                  <span class="mono-sm text-tertiary tabular-nums">${formatEuro(fc.amount)}</span>
                  <button type="button" class="btn-icon btn-icon-sm" data-edit-fixed="${escapeHtml(fc.id)}" aria-label="Fixkosten bearbeiten">${icon('edit', 'icon-sm')}</button>
                  <button type="button" class="btn-icon btn-icon-sm" data-del-fixed="${escapeHtml(fc.id)}" aria-label="Fixkosten löschen">${icon('trash', 'icon-sm')}</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <!-- Verlaufsliste Tankstopps -->
      <section class="section" aria-labelledby="fuel-history-heading">
        <div class="section-header">
          <h2 id="fuel-history-heading" class="headline-md">Tankverlauf</h2>
          <span class="mono-sm text-muted">${sortedDesc.length} Einträge</span>
        </div>

        <div class="stack-sm">
          ${sortedDesc.length === 0 ? `
            <div class="empty-state">
              <p class="body-md">Noch keine Tankstopps gespeichert.</p>
            </div>
          ` : sortedDesc.map((entry) => {
            const seg = metrics.segmentByEntryId.get(entry.id);
            let badgeText = 'Startwert';
            let badgeClass = 'badge-cat-reparatur';
            if (seg?.kind === 'segment') {
              badgeText = formatConsumption(seg.lPer100);
              badgeClass = 'badge-cat-umbau';
            } else if (seg?.kind === 'partial') {
              badgeText = 'Teilbetankung';
              badgeClass = 'badge-cat-wartung';
            }
            return `
              <article class="log-card">
                <div class="row-between">
                  <div class="row-center" style="gap:6px">
                    <span class="mono-sm text-muted">${formatDateDE(entry.date)}</span>
                    <span class="mono-sm text-secondary">· ${formatKm(entry.km)}</span>
                  </div>
                  <span class="badge ${badgeClass} tabular-nums">${escapeHtml(badgeText)}</span>
                </div>
                <div class="row-between" style="align-items:flex-start">
                  <div class="stack-sm" style="gap:2px">
                    <span class="title-md">${escapeHtml(fuelTypeLabel(entry.fuelType))} · ${formatLiters(entry.liters)}</span>
                    <span class="mono-sm text-muted">${formatPricePerLiter(entry.pricePerLiter)}${seg?.kind === 'segment' ? ` · ${formatKm(seg.deltaKm)} · ${formatCostPerKm(seg.eurPerKm)}` : ''}</span>
                  </div>
                  <span class="mono-md text-primary tabular-nums">${formatEuro(entry.totalCost)}</span>
                </div>
                ${entry.note ? `<p class="body-sm text-muted">${escapeHtml(entry.note)}</p>` : ''}
                <div class="log-card-footer">
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-fuel="${escapeHtml(entry.id)}">
                    ${icon('edit', 'icon-sm')}<span>Bearbeiten</span>
                  </button>
                  <button type="button" class="btn-icon btn-icon-sm" data-del-fuel="${escapeHtml(entry.id)}" aria-label="Tankstopp löschen">
                    ${icon('trash', 'icon-sm')}
                  </button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    </div>
  `;

  // Toggle Quick Form
  main.querySelector('#toggle-fuel-form-btn')?.addEventListener('click', () => {
    quickFormOpen = !quickFormOpen;
    renderFuelView(main, state);
  });

  if (quickFormOpen) {
    const form = main.querySelector('#fuel-quick-form');
    const errEl = main.querySelector('#fq-error');
    const reader = wireFuelForm(form, 'fq', 'total');
    if (openNew) {
      window.requestAnimationFrame(() => main.querySelector('#fq-liters')?.focus());
    }
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = reader.readValues();
      if (res.error) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      quickFormOpen = false;
      updateState((s) => {
        s.fuelEntries.push({ id: createId('fuel'), ...res.data });
        if (res.data.km > s.vehicle.mileageKm) {
          s.vehicle.mileageKm = res.data.km;
        }
      });
      showToast(`Tankstopp gespeichert (${formatEuro(res.data.totalCost)}).`);
    });
  }

  // Chart Mode Switch
  main.querySelectorAll('[data-chart-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chartMode = btn.dataset.chartMode;
      renderFuelView(main, state);
    });
  });

  // Fuel Edit / Delete
  main.querySelectorAll('[data-edit-fuel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = fuelEntries.find((e) => e.id === btn.dataset.editFuel);
      if (!target) return;
      openFuelEditModal(target, (updated) => {
        updateState((s) => {
          const idx = s.fuelEntries.findIndex((e) => e.id === target.id);
          if (idx >= 0) s.fuelEntries[idx] = { ...s.fuelEntries[idx], ...updated };
          if (updated.km > s.vehicle.mileageKm) s.vehicle.mileageKm = updated.km;
        });
        showToast('Tankstopp aktualisiert.');
      });
    });
  });

  main.querySelectorAll('[data-del-fuel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = fuelEntries.find((e) => e.id === btn.dataset.delFuel);
      if (!target) return;
      openConfirmModal({
        title: 'Tankstopp löschen?',
        message: `${formatDateDE(target.date)} · ${formatLiters(target.liters)} (${formatEuro(target.totalCost)}) entfernen?`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.fuelEntries = s.fuelEntries.filter((e) => e.id !== target.id);
          });
          showToast('Tankstopp gelöscht.');
        },
      });
    });
  });

  // Fixed Costs CRUD
  main.querySelector('#add-fixed-cost-btn')?.addEventListener('click', () => {
    openFixedCostModal(null, (payload) => {
      updateState((s) => {
        s.fixedCosts.push({ id: createId('fix'), ...payload });
      });
      showToast('Fixkosten hinzugefügt.');
    });
  });

  main.querySelectorAll('[data-edit-fixed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = fixedCosts.find((e) => e.id === btn.dataset.editFixed);
      if (!target) return;
      openFixedCostModal(target, (payload) => {
        updateState((s) => {
          const idx = s.fixedCosts.findIndex((e) => e.id === target.id);
          if (idx >= 0) s.fixedCosts[idx] = { ...s.fixedCosts[idx], ...payload };
        });
        showToast('Fixkosten aktualisiert.');
      });
    });
  });

  main.querySelectorAll('[data-del-fixed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = fixedCosts.find((e) => e.id === btn.dataset.delFixed);
      if (!target) return;
      openConfirmModal({
        title: 'Fixkosten löschen?',
        message: `„${target.title}“ (${formatEuro(target.amount)}) entfernen?`,
        confirmLabel: 'Löschen',
        onConfirm() {
          updateState((s) => {
            s.fixedCosts = s.fixedCosts.filter((e) => e.id !== target.id);
          });
          showToast('Fixkosten gelöscht.');
        },
      });
    });
  });
}
