import { categoryLabel, escapeHtml, formatDateDE, formatEuro, formatKm, todayISO } from './format.js';

export function renderPrintSheet(state) {
  const container = document.getElementById('print-sheet');
  if (!container) return;

  const { vehicle, logbookEntries } = state;
  const sorted = [...logbookEntries].sort((a, b) => {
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

  container.innerHTML = `
    <div class="print-header">
      <div>
        <h1 class="print-title">Digitales Scheckheft — Meine Garage</h1>
        <p class="print-subtitle">${escapeHtml(vehicle.name)} (${vehicle.year})</p>
      </div>
      <div class="print-meta-date">
        Stand: ${formatDateDE(todayISO())}<br>
        ${sorted.length} ${sorted.length === 1 ? 'Eintrag' : 'Einträge'}
      </div>
    </div>

    <div class="print-vehicle-grid">
      <div class="print-vehicle-item">
        <span class="print-label">Kilometerstand</span>
        <span class="print-value">${formatKm(vehicle.mileageKm)}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Motorcode</span>
        <span class="print-value">${escapeHtml(vehicle.engineCode)} (${escapeHtml(vehicle.engineSpec)})</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">HSN / TSN</span>
        <span class="print-value">${escapeHtml(vehicle.hsn)} / ${escapeHtml(vehicle.tsn)}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Lackcode</span>
        <span class="print-value">${escapeHtml(vehicle.paintCode)} · ${escapeHtml(vehicle.paintName)}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Baujahr</span>
        <span class="print-value">${vehicle.year}</span>
      </div>
      <div class="print-vehicle-item">
        <span class="print-label">Karosserie</span>
        <span class="print-value">${escapeHtml(vehicle.bodyStyle)}</span>
      </div>
    </div>

    <h2 class="print-section-title">Chronologische Wartungs- &amp; Umbauhistorie</h2>

    <table class="print-table">
      <thead>
        <tr>
          <th style="width:82px">Datum</th>
          <th style="width:86px">km-Stand</th>
          <th style="width:76px">Kategorie</th>
          <th>Arbeit &amp; Details</th>
          <th class="print-col-right" style="width:92px">Kosten</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.length === 0 ? `
          <tr>
            <td colspan="5">Keine Einträge vorhanden.</td>
          </tr>
        ` : sorted.map((e) => `
          <tr>
            <td class="print-col-num">${formatDateDE(e.date)}</td>
            <td class="print-col-num">${formatKm(e.km)}</td>
            <td>${escapeHtml(categoryLabel(e.category))}</td>
            <td>
              <strong>${escapeHtml(e.title)}</strong>
              ${e.note ? `<div class="print-entry-note">${escapeHtml(e.note)}</div>` : ''}
            </td>
            <td class="print-col-num print-col-right">${formatEuro(e.cost)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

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
        <span>Umbauten &amp; Tuning</span>
        <span class="print-col-num">${formatEuro(totals.umbau)}</span>
      </div>
      <div class="print-total-row is-grand">
        <span>Gesamtsumme</span>
        <span class="print-col-num">${formatEuro(totals.all)}</span>
      </div>
    </div>

    <div class="print-footer">
      <span>Erstellt mit „Meine Garage“ (lokal &amp; offline gespeichert)</span>
      <span>${escapeHtml(vehicle.name)} · ${escapeHtml(vehicle.engineCode)}</span>
    </div>
  `;
}
