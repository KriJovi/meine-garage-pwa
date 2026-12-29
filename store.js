import { INTERVAL_CATEGORY_MAP } from './e46Catalog.js';

export const STORAGE_KEY = 'meine_garage_state_v4';
export const SCHEMA_VERSION = 2;

const VALID_LOG_CATEGORIES = new Set(['wartung', 'reparatur', 'umbau']);
const VALID_TUTORIAL_CATEGORIES = new Set(['wartung', 'optik', 'innenraum', 'technik']);
const VALID_DIFFICULTIES = new Set(['leicht', 'mittel', 'anspruchsvoll']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let state = null;
const listeners = new Set();
let errorHandler = null;

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidIsoDate(str) {
  if (typeof str !== 'string' || !ISO_DATE_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidNum(v, min = 0) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min;
}

function strOr(v, fallback = '') {
  return typeof v === 'string' ? v : fallback;
}

/**
 * Komplett leerer Startzustand — KEINE Fake-, Demo- oder Beispiel-Daten!
 */
export function createEmptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    vehicle: {
      model: '',
      year: '',
      engine: '',
      mileageKm: 0,
      plate: '',
      vin: '',
      hsnTsn: '',
      paint: '',
    },
    intervals: [],
    tutorials: [],
    logbookEntries: [],
    printOptions: {
      wartung: true,
      reparatur: true,
      umbau: true,
      hideCosts: false,
    },
  };
}

export function validateBackupPayload(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Die JSON-Datei enthält kein gültiges Objekt.' };
  }

  // Manueller Rettungspfad für ältere exportierte v1-Backups
  if (raw.schemaVersion === 1 && isPlainObject(raw.vehicle) && Array.isArray(raw.logbookEntries)) {
    const legacy = createEmptyState();
    legacy.vehicle = {
      model: strOr(raw.vehicle.name),
      year: raw.vehicle.year ? String(raw.vehicle.year) : '',
      engine: strOr(raw.vehicle.engineCode),
      mileageKm: isValidNum(raw.vehicle.mileageKm, 0) ? Math.round(raw.vehicle.mileageKm) : 0,
      plate: '',
      vin: '',
      hsnTsn: [raw.vehicle.hsn, raw.vehicle.tsn].filter(Boolean).join(' / '),
      paint: [raw.vehicle.paintCode, raw.vehicle.paintName].filter(Boolean).join(' '),
    };
    legacy.logbookEntries = raw.logbookEntries
      .filter((e) => isPlainObject(e) && isValidIsoDate(e.date) && typeof e.title === 'string' && e.title.trim())
      .map((e) => ({
        id: strOr(e.id) || createId('log'),
        date: e.date,
        km: isValidNum(e.km, 0) ? Math.round(e.km) : 0,
        category: VALID_LOG_CATEGORIES.has(e.category) ? e.category : 'wartung',
        title: e.title.trim(),
        cost: isValidNum(e.cost, 0) ? Math.round(e.cost * 100) / 100 : null,
        note: strOr(e.note),
        intervalId: null,
      }));
    return { ok: true, state: legacy, migratedFromV1: true };
  }

  if (raw.schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Nicht unterstützte Schema-Version (${String(raw.schemaVersion)}). Erwartet: ${SCHEMA_VERSION}.`,
    };
  }

  if (!isPlainObject(raw.vehicle)) {
    return { ok: false, error: 'Pflichtbereich „vehicle“ fehlt oder ist ungültig.' };
  }
  const v = raw.vehicle;
  const vehicle = {
    model: strOr(v.model),
    year: strOr(v.year),
    engine: strOr(v.engine),
    mileageKm: isValidNum(v.mileageKm, 0) ? Math.round(v.mileageKm) : 0,
    plate: strOr(v.plate),
    vin: strOr(v.vin),
    hsnTsn: strOr(v.hsnTsn),
    paint: strOr(v.paint),
  };

  if (!Array.isArray(raw.intervals)) {
    return { ok: false, error: 'Bereich „intervals“ muss eine Liste sein.' };
  }
  const intervals = [];
  for (const it of raw.intervals) {
    if (!isPlainObject(it) || typeof it.id !== 'string' || !it.id.trim() || typeof it.title !== 'string' || !it.title.trim()) {
      return { ok: false, error: 'Mindestens ein Intervall ist ungültig formatiert.' };
    }
    const category = INTERVAL_CATEGORY_MAP[it.category] ? it.category : 'motor';
    intervals.push({
      id: it.id,
      templateKey: strOr(it.templateKey, '') || null,
      title: it.title.trim(),
      category,
      intervalKm: isValidNum(it.intervalKm, 1) ? Math.round(it.intervalKm) : null,
      intervalMonths: isValidNum(it.intervalMonths, 1) ? Math.round(it.intervalMonths) : null,
      kind: it.kind === 'kontrolle' ? 'kontrolle' : 'wechsel',
      note: strOr(it.note),
      lastDoneDate: isValidIsoDate(it.lastDoneDate) ? it.lastDoneDate : null,
      lastDoneKm: isValidNum(it.lastDoneKm, 0) ? Math.round(it.lastDoneKm) : null,
    });
  }

  if (!Array.isArray(raw.tutorials)) {
    return { ok: false, error: 'Bereich „tutorials“ muss eine Liste sein.' };
  }
  const tutorials = [];
  for (const tut of raw.tutorials) {
    if (!isPlainObject(tut) || typeof tut.id !== 'string' || !tut.id.trim() || typeof tut.title !== 'string' || !tut.title.trim()) {
      return { ok: false, error: 'Mindestens ein Tutorial ist ungültig formatiert.' };
    }
    tutorials.push({
      id: tut.id,
      title: tut.title.trim(),
      category: VALID_TUTORIAL_CATEGORIES.has(tut.category) ? tut.category : 'wartung',
      difficulty: VALID_DIFFICULTIES.has(tut.difficulty) ? tut.difficulty : 'mittel',
      estimatedTime: strOr(tut.estimatedTime),
      parts: Array.isArray(tut.parts)
        ? tut.parts
            .filter((p) => isPlainObject(p) && typeof p.name === 'string' && p.name.trim())
            .map((p) => ({
              id: strOr(p.id) || createId('part'),
              name: p.name.trim(),
              qty: strOr(p.qty),
              partNo: strOr(p.partNo),
              checked: Boolean(p.checked),
            }))
        : [],
      tools: Array.isArray(tut.tools) ? tut.tools.filter((t) => typeof t === 'string' && t.trim()) : [],
      steps: Array.isArray(tut.steps)
        ? tut.steps
            .filter((s) => isPlainObject(s) && typeof s.text === 'string' && s.text.trim())
            .map((s) => ({
              id: strOr(s.id) || createId('step'),
              text: s.text.trim(),
              checked: Boolean(s.checked),
            }))
        : [],
      createdAt: strOr(tut.createdAt, new Date().toISOString()),
    });
  }

  if (!Array.isArray(raw.logbookEntries)) {
    return { ok: false, error: 'Bereich „logbookEntries“ muss eine Liste sein.' };
  }
  const logbookEntries = [];
  for (const e of raw.logbookEntries) {
    if (
      !isPlainObject(e) ||
      typeof e.id !== 'string' || !e.id.trim() ||
      !isValidIsoDate(e.date) ||
      !VALID_LOG_CATEGORIES.has(e.category) ||
      typeof e.title !== 'string' || !e.title.trim()
    ) {
      return { ok: false, error: 'Mindestens ein Wartungseintrag enthält ungültige Felder (Datum, Kategorie oder Titel).' };
    }
    logbookEntries.push({
      id: e.id,
      date: e.date,
      km: isValidNum(e.km, 0) ? Math.round(e.km) : 0,
      category: e.category,
      title: e.title.trim(),
      cost: e.cost === null || e.cost === undefined || e.cost === ''
        ? null
        : (isValidNum(e.cost, 0) ? Math.round(e.cost * 100) / 100 : null),
      note: strOr(e.note),
      intervalId: typeof e.intervalId === 'string' && e.intervalId ? e.intervalId : null,
    });
  }

  const printOptions = isPlainObject(raw.printOptions)
    ? {
        wartung: raw.printOptions.wartung !== false,
        reparatur: raw.printOptions.reparatur !== false,
        umbau: raw.printOptions.umbau !== false,
        hideCosts: Boolean(raw.printOptions.hideCosts),
      }
    : createEmptyState().printOptions;

  return {
    ok: true,
    state: {
      schemaVersion: SCHEMA_VERSION,
      vehicle,
      intervals,
      tutorials,
      logbookEntries,
      printOptions,
    },
  };
}

export function setStoreErrorHandler(fn) {
  errorHandler = fn;
}

function reportError(message) {
  if (typeof errorHandler === 'function') errorHandler(message);
}

export function initStore() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const checked = validateBackupPayload(parsed);
      if (checked.ok) {
        state = checked.state;
        return state;
      }
      reportError(`Gespeicherter Zustand ungültig – leerer Startzustand geladen (${checked.error})`);
    }
  } catch {
    reportError('Lokaler Speicher konnte nicht gelesen werden – leerer Zustand aktiv.');
  }
  // Bewusst KEINE automatische Übernahme alter Demo-Daten aus meine_garage_state_v1!
  state = createEmptyState();
  saveState(false);
  return state;
}

export function getState() {
  if (!state) initStore();
  return state;
}

export function saveState(notify = true) {
  if (!state) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
    reportError(
      isQuota
        ? 'Speicher voll (localStorage Quota). Bitte JSON-Backup exportieren oder Einträge löschen.'
        : 'Änderungen konnten nicht im Browser gespeichert werden.',
    );
    if (notify) emit();
    return false;
  }
  if (notify) emit();
  return true;
}

export function updateState(mutator, { notify = true } = {}) {
  const current = getState();
  mutator(current);
  return saveState(notify);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

export function exportBackupJson() {
  return JSON.stringify(getState(), null, 2);
}

export function importBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Die Datei enthält kein gültiges JSON.' };
  }
  const checked = validateBackupPayload(parsed);
  if (!checked.ok) return checked;
  state = checked.state;
  const saved = saveState(true);
  if (!saved) {
    return { ok: false, error: 'Backup konnte wegen Speicherlimit nicht gespeichert werden.' };
  }
  return { ok: true, state, migratedFromV1: Boolean(checked.migratedFromV1) };
}

export function exportCsv(entries = getState().logbookEntries) {
  const esc = (val) => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ');
    if (/[";]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = ['Datum', 'Kilometerstand', 'Kategorie', 'Titel', 'Kosten_EUR', 'Notiz'].join(';');
  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.km - a.km;
  });
  const rows = sorted.map((e) => [
    e.date,
    e.km,
    e.category,
    e.title,
    e.cost !== null && e.cost !== undefined ? e.cost.toFixed(2).replace('.', ',') : '',
    e.note || '',
  ].map(esc).join(';'));
  return '\uFEFF' + [header, ...rows].join('\n');
}

export function resetAllData() {
  state = createEmptyState();
  return saveState(true);
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
