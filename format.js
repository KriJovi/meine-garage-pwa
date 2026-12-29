const kmFormatter = new Intl.NumberFormat('de-DE', {
  maximumFractionDigits: 0,
});

const eurFormatter = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatKm(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0 km';
  return `${kmFormatter.format(Math.round(n))} km`;
}

export function formatKmNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return kmFormatter.format(Math.round(n));
}

export function formatEuro(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0,00 €';
  return `${eurFormatter.format(n)} €`;
}

export function formatDateDE(iso) {
  if (!iso || typeof iso !== 'string') return '–';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function formatMonthYearDE(iso) {
  if (!iso || typeof iso !== 'string') return '–';
  const match = /^(\d{4})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[2]}/${match[1]}`;
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseGermanNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const compact = raw.trim().replace(/\s+/g, '');
  if (!compact) return NaN;
  let cleaned;
  if (compact.includes(',')) {
    cleaned = compact.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+\.\d{1,2}$/.test(compact)) {
    cleaned = compact;
  } else {
    cleaned = compact.replace(/\./g, '');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function parseKmInput(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw) : NaN;
  if (typeof raw !== 'string') return NaN;
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return NaN;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : NaN;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildShopLinks(query) {
  const q = encodeURIComponent(String(query || '').trim());
  return [
    { label: 'Autodoc', url: `https://www.autodoc.de/search?keyword=${q}` },
    { label: 'Daparto', url: `https://www.daparto.de/Teilenummernsuche/Teile/Alle-Hersteller?q=${q}` },
    { label: 'Idealo', url: `https://www.idealo.de/preisvergleich/MainSearchProductCategory.html?q=${q}` },
  ];
}

export function categoryLabel(category) {
  switch (category) {
    case 'wartung':
      return 'Wartung';
    case 'reparatur':
      return 'Reparatur';
    case 'umbau':
      return 'Umbau';
    default:
      return category || 'Eintrag';
  }
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
