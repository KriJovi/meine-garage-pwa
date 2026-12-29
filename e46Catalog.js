export const INTERVAL_CATEGORIES = [
  { id: 'motor', label: 'Motor & Öl' },
  { id: 'kuehlung', label: 'Kühlsystem' },
  { id: 'zuendung', label: 'Zündung & Luft' },
  { id: 'antrieb', label: 'Antrieb & Getriebe' },
  { id: 'bremse', label: 'Bremse & Fahrwerk' },
  { id: 'karosserie', label: 'Karosserie & Prüfen' },
];

export const INTERVAL_CATEGORY_MAP = Object.fromEntries(
  INTERVAL_CATEGORIES.map((c) => [c.id, c.label]),
);

export function intervalCategoryLabel(id) {
  return INTERVAL_CATEGORY_MAP[id] || id || 'Sonstiges';
}

/**
 * E46-Vollkatalog — ausschließlich leere Regel-Schablonen (OHNE Datum, OHNE km, OHNE Verlauf).
 */
export const E46_INTERVAL_TEMPLATES = [
  // Motor & Öl (6)
  { key: 'motor-oel', title: 'Motoröl & Ölfilter', category: 'motor', intervalKm: 15000, intervalMonths: 12, kind: 'wechsel', note: 'Wechsel inkl. Filter & Dichtring' },
  { key: 'oelstand', title: 'Ölstand prüfen', category: 'motor', intervalKm: 1000, intervalMonths: 1, kind: 'kontrolle', note: 'Peilstab warm nach kurzer Standzeit' },
  { key: 'kge', title: 'KGE / Kurbelgehäuseentlüftung', category: 'motor', intervalKm: 100000, intervalMonths: 72, kind: 'wechsel', note: 'Ventil & Schläuche auf Risse/Ölschlamm prüfen' },
  { key: 'ofgd', title: 'Ölfiltergehäuse-Dichtung', category: 'motor', intervalKm: null, intervalMonths: 12, kind: 'kontrolle', note: 'Sichtkontrolle auf Ölverlust am Block' },
  { key: 'vdd', title: 'Ventildeckeldichtung', category: 'motor', intervalKm: 100000, intervalMonths: null, kind: 'kontrolle', note: 'Sichtkontrolle auf Schwitzen / Öl im Kerzenschacht' },
  { key: 'vanos', title: 'VANOS-Dichtringe', category: 'motor', intervalKm: 120000, intervalMonths: null, kind: 'kontrolle', note: 'Laufruhe, Drehmomentverlauf & Dichtringe prüfen' },

  // Zündung & Luft (5)
  { key: 'luftfilter', title: 'Luftfilter', category: 'zuendung', intervalKm: 30000, intervalMonths: 24, kind: 'wechsel', note: 'Motor-Luftfiltereinsatz wechseln' },
  { key: 'innenraumfilter', title: 'Innenraum- / Pollenfilter', category: 'zuendung', intervalKm: 20000, intervalMonths: 12, kind: 'wechsel', note: 'Mikrofilter / Aktivkohle tauschen' },
  { key: 'zuendkerzen', title: 'Zündkerzen', category: 'zuendung', intervalKm: 60000, intervalMonths: 48, kind: 'wechsel', note: 'Satz wechseln (Anzug bei kaltem Motor)' },
  { key: 'zuendspulen', title: 'Zündspulen', category: 'zuendung', intervalKm: 100000, intervalMonths: null, kind: 'kontrolle', note: 'Fehlerspeicher / Aussetzer & Gummis prüfen' },
  { key: 'disa', title: 'DISA-Verstelleinheit prüfen', category: 'zuendung', intervalKm: 60000, intervalMonths: 36, kind: 'kontrolle', note: 'Klappenspiel, Dichtung & Rasseln prüfen' },

  // Kühlsystem (4)
  { key: 'kuehlmittel', title: 'Kühlmittel wechseln', category: 'kuehlung', intervalKm: 60000, intervalMonths: 48, kind: 'wechsel', note: 'System spülen, auffüllen & entlüften' },
  { key: 'agb', title: 'Ausgleichsbehälter & Deckel prüfen', category: 'kuehlung', intervalKm: 30000, intervalMonths: 24, kind: 'kontrolle', note: 'Auf Haarrisse & Überdruckventil achten' },
  { key: 'thermostat-wapu', title: 'Thermostat & Wasserpumpe', category: 'kuehlung', intervalKm: 100000, intervalMonths: null, kind: 'kontrolle', note: 'Betriebstemperatur, Spiel & Dichtheit prüfen' },
  { key: 'kuehler-schlaeuche', title: 'Kühler & Schläuche prüfen', category: 'kuehlung', intervalKm: 30000, intervalMonths: 24, kind: 'kontrolle', note: 'Blähung, Porosität & Schnellverbinder prüfen' },

  // Antrieb & Getriebe (4)
  { key: 'riemen', title: 'Keilrippenriemen & Spann-/Umlenkrollen', category: 'antrieb', intervalKm: 60000, intervalMonths: 48, kind: 'wechsel', note: 'Risse, Laufgeräusche & Spanner prüfen' },
  { key: 'getriebeoel', title: 'Getriebeöl wechseln', category: 'antrieb', intervalKm: 80000, intervalMonths: 60, kind: 'wechsel', note: 'Auf Getriebeaufkleber / Freigabe achten' },
  { key: 'diffoel', title: 'Differentialöl wechseln', category: 'antrieb', intervalKm: 80000, intervalMonths: 60, kind: 'wechsel', note: 'Einfüllschraube vor Ablassschraube lösen' },
  { key: 'hardyscheibe', title: 'Hardyscheibe / Kardanwelle prüfen', category: 'antrieb', intervalKm: 45000, intervalMonths: 24, kind: 'kontrolle', note: 'Risse, Ausrisse & Mittellager kontrollieren' },

  // Bremse & Fahrwerk (7)
  { key: 'bremsfluessigkeit', title: 'Bremsflüssigkeit wechseln', category: 'bremse', intervalKm: null, intervalMonths: 24, kind: 'wechsel', note: 'System spülen & entlüften (DOT 4)' },
  { key: 'bremse-verschleiss', title: 'Bremsbeläge & -scheiben prüfen', category: 'bremse', intervalKm: 15000, intervalMonths: 12, kind: 'kontrolle', note: 'Reststärke, Tragbild & Schläuche prüfen' },
  { key: 'stossdaempfer', title: 'Stoßdämpfer & Federn prüfen', category: 'bremse', intervalKm: 30000, intervalMonths: 24, kind: 'kontrolle', note: 'Ölaustritt, Federbruch & Domlager prüfen' },
  { key: 'querlenker', title: 'Querlenker / Hydrolager prüfen', category: 'bremse', intervalKm: 30000, intervalMonths: 24, kind: 'kontrolle', note: 'Spiel an Traggelenken & Hydrolagern prüfen' },
  { key: 'servooel', title: 'Servoöl & Behälter prüfen', category: 'bremse', intervalKm: 45000, intervalMonths: 36, kind: 'kontrolle', note: 'Füllstand, Schläuche & Behälter-O-Ring prüfen' },
  { key: 'reifen', title: 'Reifenprofil, Alter (DOT) & Luftdruck', category: 'bremse', intervalKm: 10000, intervalMonths: 6, kind: 'kontrolle', note: 'Alle 4 Räder prüfen (inkl. gleichmäßigem Abrieb)' },
  { key: 'radschrauben', title: 'Radschrauben nachziehen', category: 'bremse', intervalKm: 100, intervalMonths: null, kind: 'kontrolle', note: 'Nach Radwechsel über Kreuz prüfen' },

  // Karosserie & Prüfen (6)
  { key: 'hu-au', title: 'HU / AU', category: 'karosserie', intervalKm: null, intervalMonths: 24, kind: 'wechsel', note: 'Haupt- & Abgasuntersuchung' },
  { key: 'batterie', title: 'Batterie prüfen', category: 'karosserie', intervalKm: null, intervalMonths: 12, kind: 'kontrolle', note: 'Ruhespannung, Pole & Ladeverhalten prüfen' },
  { key: 'wischer', title: 'Scheibenwischerblätter', category: 'karosserie', intervalKm: null, intervalMonths: 12, kind: 'wechsel', note: 'Wischbild & Gummikante prüfen' },
  { key: 'licht', title: 'Licht & Leuchtweitenregulierung', category: 'karosserie', intervalKm: null, intervalMonths: 12, kind: 'kontrolle', note: 'Alle Leuchtmittel & Scheinwerfereinstellung' },
  { key: 'dichtungen', title: 'Türdichtungen & Wasserabläufe pflegen', category: 'karosserie', intervalKm: null, intervalMonths: 12, kind: 'kontrolle', note: 'Dichtungen pflegen & Laubabläufe reinigen' },
  { key: 'unterboden', title: 'Unterboden / Rostschutz / Hinterachsaufnahme Sichtprüfung', category: 'karosserie', intervalKm: null, intervalMonths: 24, kind: 'kontrolle', note: 'Schweller, Radläufe & Hinterachs-Aufnahmepunkte prüfen' },
];

export function createEmptyIntervalFromTemplate(tpl, id) {
  return {
    id,
    templateKey: tpl.key,
    title: tpl.title,
    category: tpl.category,
    intervalKm: tpl.intervalKm ?? null,
    intervalMonths: tpl.intervalMonths ?? null,
    kind: tpl.kind === 'kontrolle' ? 'kontrolle' : 'wechsel',
    note: tpl.note || '',
    lastDoneDate: null,
    lastDoneKm: null,
  };
}
