import { formatDateDE, formatKm } from './format.js';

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
  const targetMonth = totalMonths % 12;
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

export function describeIntervalRule(item) {
  const parts = [];
  if (item.intervalKm != null) parts.push(`alle ${formatKm(item.intervalKm)}`);
  if (item.intervalMonths != null) parts.push(`alle ${item.intervalMonths} Mon.`);
  if (parts.length === 0) return 'Nach Bedarf / Kontrolle';
  return parts.join(' · ');
}

/**
 * 4-stufige Ampel-Engine (was zuerst eintritt: km oder Monate)
 * - open: Keine letzte Durchführung eingetragen (neutral)
 * - due:  <= 0 km ODER <= 0 Tage (rot)
 * - warn: <= warnKm ODER <= warnDays (gelb; max 2.000 km / 60 Tage bzw. 20 % bei kurzen Intervallen)
 * - ok:   darüber (grün)
 */
export function evaluateInterval(item, currentKm, today = new Date()) {
  const hasKmRule = item.intervalKm != null && item.intervalKm > 0;
  const hasMonthRule = item.intervalMonths != null && item.intervalMonths > 0;
  const hasLastKm = typeof item.lastDoneKm === 'number' && Number.isFinite(item.lastDoneKm);
  const hasLastDate = typeof item.lastDoneDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.lastDoneDate);

  const canEvalKm = hasKmRule && hasLastKm && Number.isFinite(currentKm) && currentKm > 0;
  const canEvalDate = hasMonthRule && hasLastDate;

  const ruleText = describeIntervalRule(item);

  if (!canEvalKm && !canEvalDate) {
    let hint = `${ruleText} · Noch nicht eingetragen`;
    if (hasKmRule && hasLastKm && (!currentKm || currentKm <= 0)) {
      hint = `Zuletzt bei ${formatKm(item.lastDoneKm)} · Aktuellen km-Stand oben eintragen`;
    } else if (!hasKmRule && !hasMonthRule) {
      hint = hasLastDate || hasLastKm
        ? `Zuletzt: ${[hasLastDate ? formatDateDE(item.lastDoneDate) : '', hasLastKm ? formatKm(item.lastDoneKm) : ''].filter(Boolean).join(' · ')}`
        : 'Kontrollpunkt · Noch kein Eintrag';
    }
    return {
      status: 'open',
      urgencyRank: 3,
      badgeText: 'Offen',
      detailText: hint,
      dueKm: null,
      remainingKm: null,
      dueDate: null,
      remainingDays: null,
      warnKm: null,
      warnDays: null,
    };
  }

  const dueKm = canEvalKm ? item.lastDoneKm + item.intervalKm : null;
  const remainingKm = dueKm != null ? dueKm - currentKm : null;
  const warnKm = hasKmRule ? Math.min(2000, Math.max(20, Math.round(item.intervalKm * 0.2))) : 2000;

  const dueDate = canEvalDate ? addMonthsISO(item.lastDoneDate, item.intervalMonths) : null;
  const remainingDays = dueDate != null ? diffCalendarDays(today, dueDate) : null;
  const warnDays = hasMonthRule ? Math.min(60, Math.max(5, Math.round(item.intervalMonths * 30 * 0.2))) : 60;

  const isDueKm = remainingKm !== null && remainingKm <= 0;
  const isDueDate = remainingDays !== null && remainingDays <= 0;
  const isWarnKm = remainingKm !== null && remainingKm > 0 && remainingKm <= warnKm;
  const isWarnDate = remainingDays !== null && remainingDays > 0 && remainingDays <= warnDays;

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
  let detailText = ruleText;

  if (status === 'due') {
    if (isDueKm && remainingKm < 0) {
      badgeText = 'Überfällig';
      detailText = `${formatKm(Math.abs(remainingKm))} über Intervall (bei ${formatKm(dueKm)})`;
    } else if (isDueKm) {
      badgeText = 'Fällig';
      detailText = `Fällig bei ${formatKm(dueKm)}`;
    } else if (remainingDays < 0) {
      badgeText = 'Überfällig';
      detailText = `Seit ${Math.abs(remainingDays)} Tagen überfällig (${formatDateDE(dueDate)})`;
    } else {
      badgeText = 'Fällig';
      detailText = `Heute fällig (${formatDateDE(dueDate)})`;
    }
  } else if (status === 'warn') {
    const kmTriggers = isWarnKm && (!isWarnDate || remainingKm / warnKm <= remainingDays / warnDays);
    if (kmTriggers) {
      badgeText = `In ${formatKm(remainingKm)}`;
      detailText = `Fällig bei ${formatKm(dueKm)}${dueDate ? ` · spätestens ${formatDateDE(dueDate)}` : ''}`;
    } else {
      badgeText = remainingDays === 1 ? 'In 1 Tag' : `In ${remainingDays} Tagen`;
      detailText = `Fällig am ${formatDateDE(dueDate)}${dueKm !== null ? ` · oder bei ${formatKm(dueKm)}` : ''}`;
    }
  } else {
    if (remainingKm !== null && dueDate !== null) {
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
    warnKm,
    warnDays,
  };
}

export function sortAndEvaluateIntervals(items, currentKm, today = new Date()) {
  return items
    .map((item) => ({
      item,
      eval: evaluateInterval(item, currentKm, today),
    }))
    .sort((a, b) => {
      if (a.eval.urgencyRank !== b.eval.urgencyRank) {
        return a.eval.urgencyRank - b.eval.urgencyRank;
      }
      if (a.eval.urgencyRank === 3) {
        return String(a.item.title).localeCompare(String(b.item.title), 'de');
      }
      const aScore = Math.min(
        a.eval.remainingKm !== null && a.eval.warnKm ? a.eval.remainingKm / a.eval.warnKm : Infinity,
        a.eval.remainingDays !== null && a.eval.warnDays ? a.eval.remainingDays / a.eval.warnDays : Infinity,
      );
      const bScore = Math.min(
        b.eval.remainingKm !== null && b.eval.warnKm ? b.eval.remainingKm / b.eval.warnKm : Infinity,
        b.eval.remainingDays !== null && b.eval.warnDays ? b.eval.remainingDays / b.eval.warnDays : Infinity,
      );
      return aScore - bScore;
    });
}
