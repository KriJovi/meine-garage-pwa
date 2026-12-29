import { formatDateDE, formatKm, formatMonthYearDE } from './format.js';

const WARN_KM = 2000;
const WARN_DAYS = 60;
const MS_PER_DAY = 86400000;

function parseIsoUtc(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function addMonthsISO(iso, months) {
  const parts = parseIsoUtc(iso);
  if (!parts || !Number.isFinite(months)) return null;
  const totalMonths = parts.y * 12 + (parts.m - 1) + Math.round(months);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12; // 0..11
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(parts.d, lastDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

export function diffCalendarDays(fromDate, toIso) {
  const to = parseIsoUtc(toIso);
  if (!to) return null;
  let fromUtc;
  if (typeof fromDate === 'string') {
    const f = parseIsoUtc(fromDate);
    if (!f) return null;
    fromUtc = Date.UTC(f.y, f.m - 1, f.d);
  } else {
    fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  }
  const toUtc = Date.UTC(to.y, to.m - 1, to.d);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Live-Ampel-Logik (was zuerst eintritt: km oder Tage)
 * - OK:   > 2.000 km UND > 60 Tage
 * - Warn: <= 2.000 km ODER <= 60 Tage (beide > 0)
 * - Due:  <= 0 km ODER <= 0 Tage
 */
export function evaluateMaintenanceItem(item, currentKm, today = new Date()) {
  const dueKm = item.intervalKm != null ? item.lastDoneKm + item.intervalKm : null;
  const remainingKm = dueKm != null ? dueKm - currentKm : null;

  const dueDate = item.intervalMonths != null ? addMonthsISO(item.lastDoneDate, item.intervalMonths) : null;
  const remainingDays = dueDate != null ? diffCalendarDays(today, dueDate) : null;

  const isDueKm = remainingKm !== null && remainingKm <= 0;
  const isDueDate = remainingDays !== null && remainingDays <= 0;
  const isWarnKm = remainingKm !== null && remainingKm > 0 && remainingKm <= WARN_KM;
  const isWarnDate = remainingDays !== null && remainingDays > 0 && remainingDays <= WARN_DAYS;

  let status = 'ok';
  let urgencyRank = 2;
  if (isDueKm || isDueDate) {
    status = 'due';
    urgencyRank = 0;
  } else if (isWarnKm || isWarnDate) {
    status = 'warn';
    urgencyRank = 1;
  }

  let badgeText = 'OK';
  let detailText = item.summary || '';

  if (status === 'due') {
    if (isDueKm && remainingKm < 0) {
      badgeText = 'Überfällig';
      detailText = `${formatKm(Math.abs(remainingKm))} über Intervall (bei ${formatKm(dueKm)})`;
    } else if (isDueKm) {
      badgeText = 'Fällig';
      detailText = `Intervall ${formatKm(item.intervalKm)} erreicht (${formatKm(dueKm)})`;
    } else if (remainingDays < 0) {
      badgeText = 'Überfällig';
      detailText = `Seit ${Math.abs(remainingDays)} Tagen fällig (${formatDateDE(dueDate)})`;
    } else {
      badgeText = 'Fällig';
      detailText = `Heute fällig (${formatDateDE(dueDate)})`;
    }
  } else if (status === 'warn') {
    const kmTriggers = isWarnKm && (!isWarnDate || remainingKm / WARN_KM <= remainingDays / WARN_DAYS);
    if (kmTriggers) {
      badgeText = `In ${formatKm(remainingKm)}`;
      detailText = `Fällig bei ${formatKm(dueKm)}${dueDate ? ` · spätestens ${formatDateDE(dueDate)}` : ''}`;
    } else {
      badgeText = remainingDays === 1 ? 'In 1 Tag' : `In ${remainingDays} Tagen`;
      detailText = `Fällig am ${formatDateDE(dueDate)}${dueKm !== null ? ` · oder bei ${formatKm(dueKm)}` : ''}`;
    }
  } else {
    if (item.id === 'tuev' && dueDate) {
      badgeText = 'Gültig';
      const monthsLeft = Math.max(1, Math.round(remainingDays / 30.4));
      detailText = `Plakette gültig bis ${formatMonthYearDE(dueDate)} (noch ca. ${monthsLeft} Mon.)`;
    } else if (remainingKm !== null && dueDate !== null) {
      detailText = `Noch ${formatKm(remainingKm)} · oder bis ${formatDateDE(dueDate)}`;
    } else if (remainingKm !== null) {
      detailText = `Noch ${formatKm(remainingKm)} (bei ${formatKm(dueKm)})`;
    } else if (dueDate !== null) {
      detailText = `Nächster Termin am ${formatDateDE(dueDate)}`;
    }
  }

  return {
    status,
    urgencyRank,
    badgeText,
    detailText,
    dueKm,
    remainingKm,
    dueDate,
    remainingDays,
  };
}

export function sortAndEvaluateItems(items, currentKm, today = new Date()) {
  return items
    .map((item) => ({
      item,
      eval: evaluateMaintenanceItem(item, currentKm, today),
    }))
    .sort((a, b) => {
      if (a.eval.urgencyRank !== b.eval.urgencyRank) {
        return a.eval.urgencyRank - b.eval.urgencyRank;
      }
      const aScore = Math.min(
        a.eval.remainingKm !== null ? a.eval.remainingKm / WARN_KM : Infinity,
        a.eval.remainingDays !== null ? a.eval.remainingDays / WARN_DAYS : Infinity,
      );
      const bScore = Math.min(
        b.eval.remainingKm !== null ? b.eval.remainingKm / WARN_KM : Infinity,
        b.eval.remainingDays !== null ? b.eval.remainingDays / WARN_DAYS : Infinity,
      );
      return aScore - bScore;
    });
}
