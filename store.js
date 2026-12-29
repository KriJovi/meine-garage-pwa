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

const VALID_FUEL_TYPES = new Set(['super95', 'super98', 'ultimate', 'e10']);
const VALID_DOC_CATEGORIES = new Set(['rechnung', 'abe', 'umbau', 'sonstiges']);
const VALID_SPEC_GROUPS = new Set(['fluessigkeiten', 'teile', 'drehmomente']);
const VALID_FIXED_CATEGORIES = new Set(['versicherung', 'steuer', 'sonstiges']);

function normalizeWheelSetup(rawSetup, fallback) {
  if (!isPlainObject(rawSetup)) return clone(fallback);
  const tread = isPlainObject(rawSetup.tread) ? rawSetup.tread : {};
  const numOr = (val, def) => (typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : def);
  return {
    rimModel: typeof rawSetup.rimModel === 'string' ? rawSetup.rimModel : fallback.rimModel,
    dimension: typeof rawSetup.dimension === 'string' ? rawSetup.dimension : fallback.dimension,
    tireBrand: typeof rawSetup.tireBrand === 'string' ? rawSetup.tireBrand : fallback.tireBrand,
    dot: typeof rawSetup.dot === 'string' ? rawSetup.dot : fallback.dot,
    spacerFrontMm: numOr(rawSetup.spacerFrontMm, fallback.spacerFrontMm),
    spacerRearMm: numOr(rawSetup.spacerRearMm, fallback.spacerRearMm),
    tread: {
      vl: numOr(tread.vl, fallback.tread.vl),
      vr: numOr(tread.vr, fallback.tread.vr),
      hl: numOr(tread.hl, fallback.tread.hl),
      hr: numOr(tread.hr, fallback.tread.hr),
    },
    torqueNm: numOr(rawSetup.torqueNm, fallback.torqueNm),
    lastSwapDate: isValidIsoDate(rawSetup.lastSwapDate) ? rawSetup.lastSwapDate : fallback.lastSwapDate,
    lastSwapKm: numOr(rawSetup.lastSwapKm, fallback.lastSwapKm),
    retorqueDone: typeof rawSetup.retorqueDone === 'boolean' ? rawSetup.retorqueDone : fallback.retorqueDone,
    note: typeof rawSetup.note === 'string' ? rawSetup.note : fallback.note,
  };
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

  // Backwards-compatible V2 field validation/migration
  let fuelEntries = defaults.fuelEntries;
  if (raw.fuelEntries !== undefined) {
    if (!Array.isArray(raw.fuelEntries)) {
      return { ok: false, error: 'Bereich „fuelEntries“ muss eine Liste sein.' };
    }
    for (const f of raw.fuelEntries) {
      if (
        !isPlainObject(f) ||
        typeof f.id !== 'string' || !f.id.trim() ||
        !isValidIsoDate(f.date) ||
        !isValidNumber(f.km, 0) ||
        !isValidNumber(f.liters, 0.01) ||
        !isValidNumber(f.totalCost, 0) ||
        !VALID_FUEL_TYPES.has(f.fuelType) ||
        typeof f.fullTank !== 'boolean'
      ) {
        return { ok: false, error: 'Mindestens ein Tankstopp enthält ungültige Felder.' };
      }
    }
    fuelEntries = raw.fuelEntries.map((f) => ({
      id: f.id,
      date: f.date,
      km: Math.round(f.km),
      liters: Math.round(f.liters * 100) / 100,
      totalCost: Math.round(f.totalCost * 100) / 100,
      pricePerLiter: isValidNumber(f.pricePerLiter, 0)
        ? Math.round(f.pricePerLiter * 1000) / 1000
        : Math.round((f.totalCost / f.liters) * 1000) / 1000,
      fuelType: f.fuelType,
      fullTank: f.fullTank,
      note: typeof f.note === 'string' ? f.note : '',
    }));
  }

  let fixedCosts = defaults.fixedCosts;
  if (raw.fixedCosts !== undefined) {
    if (!Array.isArray(raw.fixedCosts)) {
      return { ok: false, error: 'Bereich „fixedCosts“ muss eine Liste sein.' };
    }
    for (const fc of raw.fixedCosts) {
      if (
        !isPlainObject(fc) ||
        typeof fc.id !== 'string' || !fc.id.trim() ||
        !isValidIsoDate(fc.date) ||
        typeof fc.title !== 'string' || !fc.title.trim() ||
        !isValidNumber(fc.amount, 0)
      ) {
        return { ok: false, error: 'Mindestens ein Fixkosten-Eintrag enthält ungültige Felder.' };
      }
    }
    fixedCosts = raw.fixedCosts.map((fc) => ({
      id: fc.id,
      date: fc.date,
      category: VALID_FIXED_CATEGORIES.has(fc.category) ? fc.category : 'sonstiges',
      title: fc.title,
      amount: Math.round(fc.amount * 100) / 100,
      note: typeof fc.note === 'string' ? fc.note : '',
    }));
  }

  let wheelSetups = defaults.wheelSetups;
  if (raw.wheelSetups !== undefined) {
    if (!isPlainObject(raw.wheelSetups)) {
      return { ok: false, error: 'Bereich „wheelSetups“ ist ungültig.' };
    }
    wheelSetups = {
      active: raw.wheelSetups.active === 'winter' ? 'winter' : 'sommer',
      sommer: normalizeWheelSetup(raw.wheelSetups.sommer, defaults.wheelSetups.sommer),
      winter: normalizeWheelSetup(raw.wheelSetups.winter, defaults.wheelSetups.winter),
    };
  }

  let specSheet = defaults.specSheet;
  if (raw.specSheet !== undefined) {
    if (!Array.isArray(raw.specSheet)) {
      return { ok: false, error: 'Bereich „specSheet“ muss eine Liste sein.' };
    }
    for (const s of raw.specSheet) {
      if (
        !isPlainObject(s) ||
        typeof s.id !== 'string' || !s.id.trim() ||
        typeof s.label !== 'string' || !s.label.trim() ||
        typeof s.value !== 'string'
      ) {
        return { ok: false, error: 'Mindestens ein Spickzettel-Eintrag ist ungültig.' };
      }
    }
    specSheet = raw.specSheet.map((s) => ({
      id: s.id,
      group: VALID_SPEC_GROUPS.has(s.group) ? s.group : 'fluessigkeiten',
      label: s.label,
      value: s.value,
      partNo: typeof s.partNo === 'string' ? s.partNo : '',
      note: typeof s.note === 'string' ? s.note : '',
    }));
  }

  let documents = defaults.documents;
  if (raw.documents !== undefined) {
    if (!Array.isArray(raw.documents)) {
      return { ok: false, error: 'Bereich „documents“ muss eine Liste sein.' };
    }
    for (const doc of raw.documents) {
      if (
        !isPlainObject(doc) ||
        typeof doc.id !== 'string' || !doc.id.trim() ||
        typeof doc.title !== 'string' || !doc.title.trim() ||
        !isValidIsoDate(doc.date) ||
        !VALID_DOC_CATEGORIES.has(doc.category)
      ) {
        return { ok: false, error: 'Mindestens ein Beleg/Gutachten enthält ungültige Felder.' };
      }
    }
    documents = raw.documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      category: doc.category,
      date: doc.date,
      amount: typeof doc.amount === 'number' && Number.isFinite(doc.amount) && doc.amount >= 0
        ? Math.round(doc.amount * 100) / 100
        : null,
      note: typeof doc.note === 'string' ? doc.note : '',
      imageId: typeof doc.imageId === 'string' ? doc.imageId : null,
      width: typeof doc.width === 'number' ? doc.width : null,
      height: typeof doc.height === 'number' ? doc.height : null,
      size: typeof doc.size === 'number' ? doc.size : null,
    }));
  }

  const lastBackupAt = typeof raw.lastBackupAt === 'string' && !Number.isNaN(Date.parse(raw.lastBackupAt))
    ? raw.lastBackupAt
    : null;

  const strOr = (val, fallback) => (typeof val === 'string' ? val : fallback);
  const safeDraft = isPlainObject(raw.studioDraft)
    ? {
        selectedChips: Array.isArray(raw.studioDraft.selectedChips)
          ? raw.studioDraft.selectedChips.filter((c) => typeof c === 'string')
          : defaults.studioDraft.selectedChips,
        customText: strOr(raw.studioDraft.customText, defaults.studioDraft.customText),
        beforeImageId: typeof raw.studioDraft.beforeImageId === 'string' ? raw.studioDraft.beforeImageId : null,
        afterImageId: typeof raw.studioDraft.afterImageId === 'string' ? raw.studioDraft.afterImageId : null,
        sliderPos: typeof raw.studioDraft.sliderPos === 'number' && Number.isFinite(raw.studioDraft.sliderPos)
          ? Math.max(0, Math.min(100, raw.studioDraft.sliderPos))
          : 50,
        vehicleMode: strOr(raw.studioDraft.vehicleMode, defaults.studioDraft.vehicleMode),
        customVehicle: strOr(raw.studioDraft.customVehicle, defaults.studioDraft.customVehicle),
        paint: strOr(raw.studioDraft.paint, defaults.studioDraft.paint),
        wheelsStance: strOr(raw.studioDraft.wheelsStance, defaults.studioDraft.wheelsStance),
        bodyParts: strOr(raw.studioDraft.bodyParts, defaults.studioDraft.bodyParts),
        locationLight: strOr(raw.studioDraft.locationLight, defaults.studioDraft.locationLight),
        cameraStyle: strOr(raw.studioDraft.cameraStyle, defaults.studioDraft.cameraStyle),
        negativePrompt: strOr(raw.studioDraft.negativePrompt, defaults.studioDraft.negativePrompt),
        promptLang: raw.studioDraft.promptLang === 'en' ? 'en' : 'de',
      }
    : defaults.studioDraft;

  const studioVehicles = Array.isArray(raw.studioVehicles)
    ? raw.studioVehicles
        .filter((sv) => isPlainObject(sv) && typeof sv.id === 'string' && sv.id.trim() && typeof sv.name === 'string' && sv.name.trim())
        .map((sv) => ({
          id: sv.id,
          name: sv.name.trim(),
          year: strOr(sv.year, ''),
          bodyStyle: strOr(sv.bodyStyle, ''),
        }))
    : defaults.studioVehicles;

  const qrDrafts = isPlainObject(raw.qrDrafts)
    ? {
        emergencyText: strOr(raw.qrDrafts.emergencyText, defaults.qrDrafts.emergencyText),
        boxLocation: strOr(raw.qrDrafts.boxLocation, defaults.qrDrafts.boxLocation),
        boxContent: strOr(raw.qrDrafts.boxContent, defaults.qrDrafts.boxContent),
      }
    : defaults.qrDrafts;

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
    studioVehicles,
    qrDrafts,
    modPresets: raw.modPresets.map((p) => ({
      ...p,
      selectedChips: p.selectedChips.filter((c) => typeof c === 'string'),
      customText: typeof p.customText === 'string' ? p.customText : '',
      promptSnapshot: isPlainObject(p.promptSnapshot) ? p.promptSnapshot : null,
      beforeImageId: typeof p.beforeImageId === 'string' ? p.beforeImageId : null,
      afterImageId: typeof p.afterImageId === 'string' ? p.afterImageId : null,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
    })),
    lastBackupAt,
    fuelEntries,
    fixedCosts,
    wheelSetups,
    specSheet,
    documents,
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
        // Persist migrated V2 fields transparently without losing existing V1 data
        saveState(false);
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

export function markBackupExported(isoTimestamp = new Date().toISOString()) {
  updateState((s) => {
    s.lastBackupAt = isoTimestamp;
  });
}

export function isBackupReminderDue(lastBackupAt, now = new Date(), maxAgeDays = 30) {
  if (!lastBackupAt) return true;
  const ts = Date.parse(lastBackupAt);
  if (Number.isNaN(ts)) return true;
  return (now.getTime() - ts) > maxAgeDays * 86400000;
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
  for (const doc of current.documents || []) {
    if (doc.imageId) ids.add(doc.imageId);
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
