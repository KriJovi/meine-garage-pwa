import { categoryLabel, escapeHtml, formatDateDE, formatEuro, formatKm, todayISO } from './format.js';

export function renderPrintSheet(state) {
  const container = document.getElementById('print-sheet');
  if (!container) return;

  const v = state.vehicle || {};
  const opts = state.printOptions || { wartung: true, reparatur: true, umbau: true, hideCosts: false };
  const hideCosts = Boolean(opts.hideCosts);

  const sorted = [...(state.logbookEntries || [])]
    .filter((e) => Boolean(opts[e.category]))
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.km - a.km;
    });

  const totals = sorted.reduce(
    (acc, e) => {
      const c = Number(e.cost) || 0;
      acc.all += c;
      if (e.category === 'wartung') acc.wartung += c;
      else if (e.category === 'reparatur') acc.reparatur += c;
      else if (e.category === 'umbau') acc.umbau += c;
      return acc;
    },
    { all: 0, wartung: 0, reparatur: 0, umbau: 0 },
  );

  const titleVehicle = [v.model, v.year ? `(${v.year})` : ''].filter(Boolean).join(' ') || 'Fahrzeug';

  container.innerHTML = `
    <div class="print-header">
      <div>
        <h1 class="print-title">Digitales Scheckheft — Meine Garage</h1>
        <p class="print-subtitle">${escapeHtml(titleVehicle)}</p>
      </div>
      <div class="print-meta-date">
        Stand: ${formatDateDE(todayISO())}<br>
        ${sorted.length} ${sorted.length === 1 ? 'Eintrag' : 'Einträge'}
      </div>
    </div>

    <div class="print-vehicle-grid">
      <div class="print-vehicle-item">
        <span class="print-label">Kilometerstand</span>
        <span class="print-value">${v.mileageKm > 0 ? formatKm(v.mileageKm) : '–'}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Motor</span>
        <span class="print-value">${escapeHtml(v.engine || '–')}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">HSN / TSN</span>
        <span class="print-value">${escapeHtml(v.hsnTsn || '–')}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Lack / Farbe</span>
        <span class="print-value">${escapeHtml(v.paint || '–')}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Kennzeichen</span>
        <span class="print-value">${escapeHtml(v.plate || '–')}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">FIN</span>
        <span class="print-value">${escapeHtml(v.vin || '–')}</span>
      </div>
    </div>

    <h2 class="print-section-title">Chronologische Historie</h2>

    <table class="print-table">
      <thead>
        <tr>
          <th style="width:82px">Datum</th>
          <th style="width:86px">km-Stand</th>
          <th style="width:76px">Kategorie</th>
          <th>Arbeit &amp; Details</th>
          ${hideCosts ? '' : '<th class="print-col-right" style="width:92px">Kosten</th>'}
        </tr>
      </thead>
      <tbody>
        ${sorted.length === 0 ? `
          <tr>
            <td colspan="${hideCosts ? 4 : 5}">Keine Einträge für die gewählten Filter vorhanden.</td>
          </tr>
        ` : sorted.map((e) => `
          <tr>
            <td class="print-col-num">${formatDateDE(e.date)}</td>
            <td class="print-col-num">${e.km > 0 ? formatKm(e.km) : '–'}</td>
            <td>${escapeHtml(categoryLabel(e.category))}</td>
            <td>
              <strong>${escapeHtml(e.title)}</strong>
              ${e.note ? `<div class="print-entry-note">${escapeHtml(e.note)}</div>` : ''}
            </td>
            ${hideCosts ? '' : `<td class="print-col-num print-col-right">${e.cost !== null ? formatEuro(e.cost) : '–'}</td>`}
          </tr>
        `).join('')}
      </tbody>
    </table>

    ${hideCosts ? '' : `
      <div class="print-totals">
        <div class="print-total-row">
          <span>Wartung</span>
          <span class="print-col-num">${formatEuro(totals.wartung)}</span>
        </div>
        <div class="print-total-row">
          <span>Reparatur</span>
          <span class="print-col-num">${formatEuro(totals.reparatur)}</span>
        </div>
        <div class="print-total-row">
          <span>Umbauten</span>
          <span class="print-col-num">${formatEuro(totals.umbau)}</span>
        </div>
        <div class="print-total-row is-grand">
          <span>Gesamtsumme</span>
          <span class="print-col-num">${formatEuro(totals.all)}</span>
        </div>
      </div>
    `}

    <div class="print-footer">
      <span>Erstellt mit „Meine Garage“ (lokal &amp; offline gespeichert)</span>
      <span>${escapeHtml(titleVehicle)}</span>
    </div>
  `;
}
