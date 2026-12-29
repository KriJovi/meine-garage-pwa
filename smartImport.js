import { parseGermanNumber, todayISO } from './format.js';

const UMBAU_RE = /\b(umbau|tuning|felge|felgen|fahrwerk|federn|gewinde|m-paket|m\s*paket|lippe|spoiler|niere|nieren|auspuff|esd|diffusor|tönung|toenung|getönt|folierung|spurplatten|distanzscheiben|optik|shadowline|scheinwerfer|rückleuchten)\b/i;
const REPARATUR_RE = /\b(reparatur|defekt|kaputt|undicht|leck|geplatzt|gerissen|rost|kühler|kuehler|ausgleichsbehälter|wasserpumpe|thermostat|anlasser|lichtmaschine|kupplung|radlager|querlenker|hydrolager|koppelstange|sensor|nockenwellensensor|kurbelwellensensor|dichtung|vdd|kge|vanos|disa|zms|bremsleitung|getauscht wegen)\b/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function normalizeYear(yStr) {
  const y = Number(yStr);
  if (yStr.length === 2) return y >= 70 ? 1900 + y : 2000 + y;
  return y;
}

function isValidYmd(y, m, d) {
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function stripLeadingBullet(line) {
  let s = line.trim();
  // Remove markdown/note bullets
  s = s.replace(/^[-–—•·*+\u2022\u25CF\u25E6]+\s*/, '');
  // Remove numbered prefix like "1) " or "1. " ONLY when not followed by a date digit group (e.g. "12.04.2026")
  s = s.replace(/^\d{1,2}\)\s+/, '');
  if (!/^\d{1,2}\.\d{1,2}\./.test(s) && !/^\d{1,2}\.\d{4}\b/.test(s)) {
    s = s.replace(/^\d{1,2}\.\s+/, '');
  }
  return s.trim();
}

function extractDate(text) {
  // YYYY-MM-DD
  let m = /\b(19\d{2}|20\d{2}|2100)-(\d{1,2})-(\d{1,2})\b/.exec(text);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidYmd(y, mo, d)) {
      return {
        date: `${y}-${pad2(mo)}-${pad2(d)}`,
        rest: text.replace(m[0], ' '),
        detected: true,
      };
    }
  }

  // DD.MM.YYYY or DD.MM.YY or DD/MM/YYYY
  m = /\b(\d{1,2})[./](\d{1,2})[./](\d{2,4})\b/.exec(text);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = normalizeYear(m[3]);
    if (isValidYmd(y, mo, d)) {
      return {
        date: `${y}-${pad2(mo)}-${pad2(d)}`,
        rest: text.replace(m[0], ' '),
        detected: true,
      };
    }
  }

  // MM.YYYY or MM/YYYY (defaults day to 01)
  m = /\b(\d{1,2})[./](19\d{2}|20\d{2}|2100)\b/.exec(text);
  if (m) {
    const mo = Number(m[1]);
    const y = Number(m[2]);
    if (mo >= 1 && mo <= 12) {
      return {
        date: `${y}-${pad2(mo)}-01`,
        rest: text.replace(m[0], ' '),
        detected: true,
      };
    }
  }

  return { date: todayISO(), rest: text, detected: false };
}

function extractCost(text) {
  // Matches: "95€", "95,50 EUR", "120 €", "1.250,90€", "EUR 89,90", "€ 45"
  const afterCurrency = /(?:€|(?:\b(?:EUR|eur)))\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\b/.exec(text);
  const beforeCurrency = /\b(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|EUR|eur|Euro|euro)(?![A-Za-z])/.exec(text);
  const match = beforeCurrency || afterCurrency;
  if (!match) return { cost: null, rest: text, detected: false };

  const rawNum = match[1];
  const parsed = rawNum.includes(',') ? parseGermanNumber(rawNum) : Number(rawNum.replace(/\.(?=\d{3}\b)/g, ''));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { cost: null, rest: text, detected: false };
  }
  return {
    cost: Math.round(parsed * 100) / 100,
    rest: text.replace(match[0], ' '),
    detected: true,
  };
}

function extractKm(text) {
  // Matches: "180.000 km", "180000km", "180k", "180,5k km", "180.5 tkm"
  let m = /\b(\d{1,3}(?:\.\d{3})+|\d{3,7})\s*km\b/i.exec(text);
  if (m) {
    const val = Number(m[1].replace(/\./g, ''));
    if (Number.isFinite(val) && val >= 0 && val <= 9999999) {
      return { km: Math.round(val), rest: text.replace(m[0], ' '), detected: true };
    }
  }

  m = /\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:k\s*(?:km)?|tkm)\b/i.exec(text);
  if (m) {
    const val = Number(m[1].replace(',', '.')) * 1000;
    if (Number.isFinite(val) && val >= 0 && val <= 9999999) {
      return { km: Math.round(val), rest: text.replace(m[0], ' '), detected: true };
    }
  }

  return { km: null, rest: text, detected: false };
}

function detectCategory(text) {
  if (UMBAU_RE.test(text)) return 'umbau';
  if (REPARATUR_RE.test(text)) return 'reparatur';
  return 'wartung';
}

function splitTitleAndNote(cleaned) {
  // Split on explicit delimiters while keeping everything (nothing discarded)
  const segments = cleaned
    .split(/\s*(?:\||;|\t|·|–|—|\s-\s)\s*/)
    .map((s) => s.replace(/^[,.\s]+|[,.\s]+$/g, '').trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { title: '', note: '' };
  }
  return {
    title: segments[0],
    note: segments.slice(1).join(' · '),
  };
}

/**
 * Parst mehrzeiligen Freitext (z. B. aus Apple Notizen / WhatsApp) 100 % offline.
 * Gibt Array von Vorschau-Objekten zurück; keine Daten gehen verloren.
 */
export function parseMaintenanceText(rawText, defaultKm = 0) {
  const lines = String(rawText || '').split(/\r?\n/);
  const results = [];

  for (const rawLine of lines) {
    const stripped = stripLeadingBullet(rawLine);
    if (!stripped) continue;

    let working = stripped;
    const dRes = extractDate(working);
    working = dRes.rest;

    const cRes = extractCost(working);
    working = cRes.rest;

    const kRes = extractKm(working);
    working = kRes.rest;

    const category = detectCategory(stripped);
    const { title, note } = splitTitleAndNote(working);

    const finalTitle = title || stripped;
    const finalNote = title ? note : '';

    results.push({
      selected: true,
      date: dRes.date,
      dateDetected: dRes.detected,
      km: kRes.km !== null ? kRes.km : (Number.isFinite(defaultKm) ? Math.round(defaultKm) : 0),
      kmDetected: kRes.detected,
      category,
      title: finalTitle,
      cost: cRes.cost,
      costDetected: cRes.detected,
      note: finalNote,
      raw: rawLine.trim(),
    });
  }

  return results;
}

/**
 * Parst Mehrzeilen-Teileliste für Tutorials:
 * Unterstützt "Teilename | Menge | Teilenummer" oder einfach eine Zeile = ein Teil.
 */
export function parseTutorialPartsText(rawText, makeId = (i) => `part-${i}`) {
  const lines = String(rawText || '').split(/\r?\n/);
  const parts = [];
  let idx = 0;

  for (const rawLine of lines) {
    const cleaned = stripLeadingBullet(rawLine);
    if (!cleaned) continue;
    const segs = cleaned.split(/\s*(?:\||;|\t)\s*/).map((s) => s.trim());
    parts.push({
      id: makeId(idx),
      name: segs[0] || cleaned,
      qty: segs[1] || '',
      partNo: segs[2] || '',
      checked: false,
    });
    idx += 1;
  }

  return parts;
}

/**
 * Parst Mehrzeilen-Liste für Werkzeuge oder Arbeitsschritte (eine Zeile = ein Eintrag).
 */
export function parseTutorialLines(rawText) {
  return String(rawText || '')
    .split(/\r?\n/)
    .map((line) => stripLeadingBullet(line))
    .filter(Boolean);
}
