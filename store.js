import { SCHEMA_VERSION, createDefaultState } from './defaultState.js';

export const STORAGE_KEY = 'meine_garage_state_v1';

const VALID_CATEGORIES = new Set(['wartung', 'reparatur', 'umbau']);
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

function isValidNumber(v, min = 0) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function validateBackupPayload(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Die JSON-Datei enthält kein gültiges Objekt.' };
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
  if (
    typeof v.name !== 'string' || !v.name.trim() ||
    !isValidNumber(v.year, 1886) ||
    typeof v.engineCode !== 'string' || !v.engineCode.trim() ||
    typeof v.hsn !== 'string' ||
    typeof v.tsn !== 'string' ||
    typeof v.paintCode !== 'string' ||
    !isValidNumber(v.mileageKm, 0) || v.mileageKm > 9999999
  ) {
    return { ok: false, error: 'Fahrzeugdaten (Name, Baujahr, Motorcode oder km-Stand) sind unvollständig oder ungültig.' };
  }

  if (!Array.isArray(raw.maintenanceItems) || raw.maintenanceItems.length === 0) {
    return { ok: false, error: 'Pflichtbereich „maintenanceItems“ fehlt oder ist leer.' };
  }
  for (const item of raw.maintenanceItems) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== 'string' || !item.id.trim() ||
      typeof item.title !== 'string' || !item.title.trim() ||
      !isValidNumber(item.lastDoneKm, 0) ||
      !isValidIsoDate(item.lastDoneDate) ||
      (item.intervalKm !== null && !isValidNumber(item.intervalKm, 1)) ||
      (item.intervalMonths !== null && !isValidNumber(item.intervalMonths, 1))
    ) {
      return { ok: false, error: 'Mindestens ein Wartungseintrag ist ungültig formatiert.' };
    }
  }

  if (!Array.isArray(raw.logbookEntries)) {
    return { ok: false, error: 'Pflichtbereich „logbookEntries“ muss eine Liste sein.' };
  }
  for (const entry of raw.logbookEntries) {
    if (
      !isPlainObject(entry) ||
      typeof entry.id !== 'string' || !entry.id.trim() ||
      !isValidIsoDate(entry.date) ||
      !isValidNumber(entry.km, 0) ||
      !VALID_CATEGORIES.has(entry.category) ||
      typeof entry.title !== 'string' || !entry.title.trim() ||
      !isValidNumber(entry.cost, 0)
    ) {
      return { ok: false, error: 'Mindestens ein Scheckheft-Eintrag enthält ungültige Felder (Datum, Kategorie, km oder Kosten).' };
    }
  }

  if (!Array.isArray(raw.modPresets)) {
    return { ok: false, error: 'Pflichtbereich „modPresets“ muss eine Liste sein.' };
  }
  for (const preset of raw.modPresets) {
    if (
      !isPlainObject(preset) ||
      typeof preset.id !== 'string' || !preset.id.trim() ||
      typeof preset.name !== 'string' || !preset.name.trim() ||
      !Array.isArray(preset.selectedChips)
    ) {
      return { ok: false, error: 'Mindestens ein Umbau-Preset ist ungültig formatiert.' };
    }
  }

  const defaults = createDefaultState();
  const safeDraft = isPlainObject(raw.studioDraft)
    ? {
        selectedChips: Array.isArray(raw.studioDraft.selectedChips)
          ? raw.studioDraft.selectedChips.filter((c) => typeof c === 'string')
          : defaults.studioDraft.selectedChips,
        customText: typeof raw.studioDraft.customText === 'string'
          ? raw.studioDraft.customText
          : defaults.studioDraft.customText,
        beforeImageId: typeof raw.studioDraft.beforeImageId === 'string' ? raw.studioDraft.beforeImageId : null,
        afterImageId: typeof raw.studioDraft.afterImageId === 'string' ? raw.studioDraft.afterImageId : null,
        sliderPos: typeof raw.studioDraft.sliderPos === 'number' && Number.isFinite(raw.studioDraft.sliderPos)
          ? Math.max(0, Math.min(100, raw.studioDraft.sliderPos))
          : 50,
      }
    : defaults.studioDraft;

  const normalized = {
    schemaVersion: SCHEMA_VERSION,
    vehicle: {
      ...defaults.vehicle,
      ...v,
      mileageKm: Math.round(v.mileageKm),
      heroImageId: typeof v.heroImageId === 'string' ? v.heroImageId : null,
    },
    maintenanceItems: raw.maintenanceItems.map((item) => ({
      ...item,
      lastDoneKm: Math.round(item.lastDoneKm),
      completedSteps: Array.isArray(item.completedSteps) ? item.completedSteps : [],
      metrics: Array.isArray(item.metrics) ? item.metrics : [],
      steps: Array.isArray(item.steps) ? item.steps : [],
      torques: Array.isArray(item.torques) ? item.torques : [],
      tools: Array.isArray(item.tools) ? item.tools : [],
      parts: Array.isArray(item.parts) ? item.parts : [],
    })),
    logbookEntries: raw.logbookEntries.map((entry) => ({
      ...entry,
      km: Math.round(entry.km),
      cost: Math.round(entry.cost * 100) / 100,
      note: typeof entry.note === 'string' ? entry.note : '',
    })),
    studioDraft: safeDraft,
    modPresets: raw.modPresets.map((p) => ({
      ...p,
      selectedChips: p.selectedChips.filter((c) => typeof c === 'string'),
      customText: typeof p.customText === 'string' ? p.customText : '',
      beforeImageId: typeof p.beforeImageId === 'string' ? p.beforeImageId : null,
      afterImageId: typeof p.afterImageId === 'string' ? p.afterImageId : null,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
    })),
  };

  return { ok: true, state: normalized };
}

export function setStoreErrorHandler(fn) {
  errorHandler = fn;
}

function reportError(message) {
  if (typeof errorHandler === 'function') {
    errorHandler(message);
  }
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
      reportError(`Gespeicherter Zustand ungültig – Standarddaten geladen (${checked.error})`);
    }
  } catch (err) {
    reportError('Lokaler Speicher konnte nicht gelesen werden – Standarddaten aktiv.');
  }
  state = createDefaultState();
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
        ? 'Speicher voll (localStorage Quota). Bitte Backup exportieren oder alte Einträge löschen.'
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
  for (const fn of listeners) {
    fn(state);
  }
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
  return { ok: true, state };
}

export function resetToDefaults() {
  state = createDefaultState();
  return saveState(true);
}

export function getReferencedImageIds(current = getState()) {
  const ids = new Set();
  if (current.vehicle.heroImageId) ids.add(current.vehicle.heroImageId);
  if (current.studioDraft.beforeImageId) ids.add(current.studioDraft.beforeImageId);
  if (current.studioDraft.afterImageId) ids.add(current.studioDraft.afterImageId);
  for (const preset of current.modPresets) {
    if (preset.beforeImageId) ids.add(preset.beforeImageId);
    if (preset.afterImageId) ids.add(preset.afterImageId);
  }
  return ids;
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function cloneState() {
  return clone(getState());
}
