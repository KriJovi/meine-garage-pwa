const MONTH_LABELS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const FUEL_TYPE_LABELS = {
  super95: 'Super 95',
  super98: 'Super Plus 98',
  ultimate: 'Ultimate 102',
  e10: 'E10',
};

export function fuelTypeLabel(code) {
  return FUEL_TYPE_LABELS[code] || code || 'Super 95';
}

export function fixedCategoryLabel(code) {
  switch (code) {
    case 'versicherung':
      return 'Versicherung';
    case 'steuer':
      return 'Steuer';
    default:
      return 'Sonstiges';
  }
}

export function formatConsumption(val) {
  if (!Number.isFinite(val)) return '–';
  return `${val.toFixed(1).replace('.', ',')} L/100`;
}

export function formatCostPerKm(val) {
  if (!Number.isFinite(val)) return '–';
  return `${val.toFixed(2).replace('.', ',')} €/km`;
}

export function formatLiters(val) {
  if (!Number.isFinite(val)) return '0,00 L';
  return `${val.toFixed(2).replace('.', ',')} L`;
}

export function formatPricePerLiter(val) {
  if (!Number.isFinite(val)) return '–';
  return `${val.toFixed(3).replace('.', ',')} €/L`;
}

/**
 * Berechnet Verbrauchs-Segmente (strikt nur zwischen zwei Vollbetankungen),
 * Kosten pro km, Monats-/Jahressummen sowie die 4-Kategorien-Kostenaufteilung.
 */
export function computeFuelMetrics(fuelEntries = [], logbookEntries = [], fixedCosts = [], today = new Date()) {
  const sortedAsc = [...fuelEntries].sort((a, b) => {
    if (a.km !== b.km) return a.km - b.km;
    return String(a.date).localeCompare(String(b.date));
  });

  const segments = [];
  const segmentByEntryId = new Map();
  let anchor = null;
  let accLiters = 0;
  let accCost = 0;
  let sumSegLiters = 0;
  let sumSegKm = 0;
  let sumSegCost = 0;

  for (const entry of sortedAsc) {
    if (!anchor) {
      if (entry.fullTank) {
        anchor = entry;
        segmentByEntryId.set(entry.id, { kind: 'anchor' });
      } else {
        segmentByEntryId.set(entry.id, { kind: 'partial' });
      }
      continue;
    }

    accLiters += Number(entry.liters) || 0;
    accCost += Number(entry.totalCost) || 0;

    if (entry.fullTank) {
      const deltaKm = entry.km - anchor.km;
      if (deltaKm > 0) {
        const lPer100 = (accLiters / deltaKm) * 100;
        const eurPerKm = accCost / deltaKm;
        const seg = {
          id: entry.id,
          date: entry.date,
          km: entry.km,
          deltaKm,
          liters: Math.round(accLiters * 100) / 100,
          cost: Math.round(accCost * 100) / 100,
          lPer100: Math.round(lPer100 * 100) / 100,
          eurPerKm: Math.round(eurPerKm * 1000) / 1000,
        };
        segments.push(seg);
        segmentByEntryId.set(entry.id, { kind: 'segment', ...seg });
        sumSegLiters += accLiters;
        sumSegKm += deltaKm;
        sumSegCost += accCost;
      } else {
        segmentByEntryId.set(entry.id, { kind: 'anchor' });
      }
      anchor = entry;
      accLiters = 0;
      accCost = 0;
    } else {
      segmentByEntryId.set(entry.id, { kind: 'partial' });
    }
  }

  const avgConsumption = sumSegKm > 0 ? (sumSegLiters / sumSegKm) * 100 : null;
  const latestConsumption = segments.length > 0 ? segments[segments.length - 1].lPer100 : null;
  const fuelCostPerKm = sumSegKm > 0 ? sumSegCost / sumSegKm : null;

  const yearStr = String(today.getFullYear());
  const monthStr = `${yearStr}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  const sumByPrefix = (prefix) => {
    const fuel = fuelEntries
      .filter((e) => String(e.date).startsWith(prefix))
      .reduce((s, e) => s + (Number(e.totalCost) || 0), 0);
    const logs = logbookEntries
      .filter((e) => String(e.date).startsWith(prefix))
      .reduce((s, e) => s + (Number(e.cost) || 0), 0);
    const fixed = fixedCosts
      .filter((e) => String(e.date).startsWith(prefix))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return Math.round((fuel + logs + fixed) * 100) / 100;
  };

  const monthTotal = sumByPrefix(monthStr);
  const yearTotal = sumByPrefix(yearStr);

  // Gesamtkosten-Aufteilung (alle Einträge)
  const fuelTotal = fuelEntries.reduce((s, e) => s + (Number(e.totalCost) || 0), 0);
  const maintRepairTotal = logbookEntries
    .filter((e) => e.category === 'wartung' || e.category === 'reparatur')
    .reduce((s, e) => s + (Number(e.cost) || 0), 0);
  const modsTotal = logbookEntries
    .filter((e) => e.category === 'umbau')
    .reduce((s, e) => s + (Number(e.cost) || 0), 0);
  const fixedTotal = fixedCosts.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const grandTotal = fuelTotal + maintRepairTotal + modsTotal + fixedTotal;

  const pct = (val) => (grandTotal > 0 ? Math.round((val / grandTotal) * 1000) / 10 : 0);

  const costBreakdown = {
    fuel: Math.round(fuelTotal * 100) / 100,
    maintenanceRepair: Math.round(maintRepairTotal * 100) / 100,
    mods: Math.round(modsTotal * 100) / 100,
    fixed: Math.round(fixedTotal * 100) / 100,
    grandTotal: Math.round(grandTotal * 100) / 100,
    shares: {
      fuel: pct(fuelTotal),
      maintenanceRepair: pct(maintRepairTotal),
      mods: pct(modsTotal),
      fixed: pct(fixedTotal),
    },
  };

  // Letzte 6 Monate für Monatskosten-Balkendiagramm
  const monthlySeries = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthlySeries.push({
      key,
      label: MONTH_LABELS[dt.getMonth()],
      total: sumByPrefix(key),
    });
  }

  return {
    segments,
    segmentByEntryId,
    avgConsumption,
    latestConsumption,
    fuelCostPerKm,
    monthTotal,
    yearTotal,
    costBreakdown,
    monthlySeries,
    totalDrivenSegKm: sumSegKm,
  };
}
