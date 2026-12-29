export const SCHEMA_VERSION = 1;

export const MOD_CHIP_CATALOG = [
  { id: 'avus-mb4', label: 'Avus MB4 Felgen', prompt: 'Avus MB4 Felgen (18 Zoll Anthrazit matt, VA 8x18 ET34 / HA 9x18 ET37)' },
  { id: 'tieferlegung', label: 'Tieferlegung', prompt: 'dezente Tieferlegung (30/25 mm Sportfahrwerk)' },
  { id: 'scheibentoenung', label: 'Getönte Scheiben', prompt: 'ab B-Säule dunkel getönte Scheiben (85 % Tönung)' },
  { id: 'm-paket', label: 'M-Paket', prompt: 'M-Paket Frontstoßstange mit Bremsluftkanälen in Wagenfarbe' },
  { id: 'nieren-schwarz', label: 'Nieren Schwarz', prompt: 'schwarze Hochglanz-Doppelnieren' },
  { id: 'csl-hecklippe', label: 'CSL Hecklippe', prompt: 'CSL-Style Heckspoilerlippe in Wagenfarbe' },
  { id: 'shadowline', label: 'Shadowline', prompt: 'schwarze Shadowline-Fensterzierleisten hochglanz' },
  { id: 'sportauspuff', label: 'Sportauspuff', prompt: 'dezenter Edelstahl-Doppelendrohr-Sportauspuff (2x76 mm)' },
];

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    vehicle: {
      name: 'BMW E46 320Ci Facelift Coupé',
      year: 2005,
      engineCode: 'M54B22',
      engineSpec: '2,2L · 170 PS',
      hsn: '0005',
      tsn: '762',
      bodyStyle: 'E46 Coupé',
      paintCode: '354',
      paintName: 'Titansilber',
      mileageKm: 180000,
      heroImageId: null,
    },
    maintenanceItems: [
      {
        id: 'oelwechsel',
        title: 'Ölwechsel 5W-40',
        shortTitle: 'Ölwechsel',
        icon: 'oil',
        summary: 'BMW LL-01 · 6,5 L inkl. Filter',
        intervalKm: 15000,
        intervalMonths: 12,
        lastDoneKm: 165000,
        lastDoneDate: '2025-09-12',
        metrics: [
          { label: 'Füllmenge', value: '6,5 Liter', accent: true },
          { label: 'Freigabe', value: 'BMW LL-01', accent: false },
          { label: 'Zeitbedarf', value: '~ 45 Min.', accent: false },
        ],
        steps: [
          {
            title: '1. Motor warmfahren & aufbocken',
            detail: 'Motor ca. 10 Minuten warmfahren, damit das Altöl flüssig abläuft. Fahrzeug sicher auf Unterstellböcken abstützen.',
          },
          {
            title: '2. Ölfiltergehäuse & Einfülldeckel lösen',
            detail: 'Öleinfülldeckel öffnen und Filtergehäuse-Deckel mit 36 mm Nuss lösen, damit das Öl aus dem Filtergehäuse in die Wanne abläuft.',
          },
          {
            title: '3. Altöl ablassen',
            detail: 'Auffangwanne (mind. 8 L) positionieren, Ölablassschraube (SW 17) herausdrehen und 15 Minuten austropfen lassen.',
          },
          {
            title: '4. Ablassschraube & Filter montieren',
            detail: 'Neuen Kupferdichtring aufsetzen (25 Nm). Neuen Ölfilter inkl. leicht geölter O-Ringe einsetzen und Deckel mit 25 Nm anziehen.',
          },
          {
            title: '5. 6,5 L 5W-40 einfüllen & prüfen',
            detail: 'Frisches Öl einfüllen, Motor 30 Sekunden im Leerlauf betreiben, nach 5 Minuten Standzeit per Peilstab kontrollieren.',
          },
        ],
        completedSteps: [],
        torques: [
          { name: 'Ölablassschraube (M12x1,5)', note: 'Immer neuen Kupferdichtring nutzen', nm: '25 Nm' },
          { name: 'Ölfiltergehäuse-Deckel', note: 'Kunststoffdeckel (36 mm Sechskant)', nm: '25 Nm' },
        ],
        tools: [
          '36 mm Nuss + 17 mm Steckschlüssel',
          'Drehmomentschlüssel (10–50 Nm)',
          'Öl-Auffangwanne (8 L), Trichter & Bremsenreiniger',
        ],
        parts: [
          {
            name: 'Castrol EDGE 5W-40 A3/B4 (7 L)',
            detail: '5 L + 2× 1 L Gebinde · BMW LL-01',
            price: 64.9,
            query: 'Castrol EDGE 5W-40 A3/B4 BMW LL-01 5L',
          },
          {
            name: 'MANN-FILTER HU 925/4 x',
            detail: 'Ölfiltereinsatz inkl. Dichtungs-Set',
            price: 11.5,
            query: 'MANN HU 925/4 x Ölfilter BMW E46',
          },
          {
            name: 'Elring Kupferdichtring M12',
            detail: '12 × 17 × 1,5 mm für Ablassschraube',
            price: 1.2,
            query: 'Elring Kupferdichtring 12x17x1.5 BMW',
          },
        ],
      },
      {
        id: 'bremsfluessigkeit',
        title: 'Bremsflüssigkeit',
        shortTitle: 'Bremse DOT 4',
        icon: 'drop',
        summary: 'DOT 4 · Wechsel alle 24 Mon.',
        intervalKm: null,
        intervalMonths: 24,
        lastDoneKm: 158000,
        lastDoneDate: '2025-02-09',
        metrics: [
          { label: 'Spezifikation', value: 'DOT 4 LV', accent: true },
          { label: 'Menge', value: '1,0 Liter', accent: false },
          { label: 'Zeitbedarf', value: '~ 60 Min.', accent: false },
        ],
        steps: [
          {
            title: '1. Ausgleichsbehälter prüfen & absaugen',
            detail: 'Alte Bremsflüssigkeit vorsichtig aus dem Behälter absaugen, Lackflächen mit Lappen abdecken.',
          },
          {
            title: '2. Entlüftungsgerät anschließen',
            detail: 'Mit frischer DOT 4 Flüssigkeit auffüllen und Überdruckgerät (max. 1,5–2,0 bar) anschließen.',
          },
          {
            title: '3. In BMW-Reihenfolge entlüften',
            detail: 'Hinten rechts, hinten links, vorne rechts, vorne links spülen, bis klare Flüssigkeit blasenfrei austritt.',
          },
          {
            title: '4. Entlüftungsnippel schließen & reinigen',
            detail: 'Nippel mit 10 Nm anziehen, Schutzkappen aufsetzen und Reste mit Wasser/Bremsenreiniger abspülen.',
          },
          {
            title: '5. Füllstand & Druckpunkt testen',
            detail: 'Füllstand auf MAX einstellen, Pedalgefühl vor der Probefahrt im Stand mehrfach prüfen.',
          },
        ],
        completedSteps: [],
        torques: [
          { name: 'Entlüftungsnippel Bremssattel', note: 'SW 9 / SW 11 je nach Achse', nm: '10 Nm' },
          { name: 'Radschrauben (M12x1,5)', note: 'Über Kreuz anziehen', nm: '120 Nm' },
        ],
        tools: [
          'Bremsenentlüftungsgerät (Überdruck)',
          'Ringschlüssel SW 9 & SW 11 + Auffangflasche',
          'Einmalspritze zum Absaugen',
          'Drehmomentschlüssel (120 Nm) & Wagenheber',
        ],
        parts: [
          {
            name: 'ATE SL.6 DOT 4 (1 L)',
            detail: 'Niedrigviskos, ideal für DSC/ABS',
            price: 14.9,
            query: 'ATE SL.6 DOT 4 1L',
          },
          {
            name: 'ATE Bremsenreiniger (750 ml)',
            detail: 'Zum Reinigen der Entlüftungsnippel',
            price: 4.5,
            query: 'ATE Bremsenreiniger 750ml',
          },
        ],
      },
      {
        id: 'zuendkerzen',
        title: 'Zündkerzen',
        shortTitle: 'Zündkerzen',
        icon: 'bolt',
        summary: 'NGK BKR6EQUP · 6 Stück',
        intervalKm: 40000,
        intervalMonths: 48,
        lastDoneKm: 168300,
        lastDoneDate: '2026-01-15',
        metrics: [
          { label: 'Anzahl', value: '6 Stück', accent: true },
          { label: 'Schlüsselweite', value: '16 mm', accent: false },
          { label: 'Zeitbedarf', value: '~ 50 Min.', accent: false },
        ],
        steps: [
          {
            title: '1. Motor abkühlen lassen',
            detail: 'Arbeiten am M54-Zylinderkopf nur bei kaltem Motor durchführen, um die Gewinde im Aluminium zu schonen.',
          },
          {
            title: '2. Akustikabdeckung abnehmen',
            detail: 'Deckkappen lösen, Muttern abschrauben und Abdeckung über den Zündspulen entfernen.',
          },
          {
            title: '3. Zündspulen ausbauen',
            detail: 'Stecker entriegeln, Spulen nacheinander herausziehen und Schächte auf Öl prüfen (ggf. mit Druckluft reinigen).',
          },
          {
            title: '4. Kerzen wechseln & mit 25 Nm anziehen',
            detail: 'Alte Kerzen mit 16 mm Langnuss ausdrehen. Neue NGK BKR6EQUP ohne Fett eindrehen und mit 25 Nm anziehen.',
          },
          {
            title: '5. Zündspulen & Abdeckung montieren',
            detail: 'Spulen fest einsetzen, Stecker sauber verriegeln (Klick) und Motorlauf im Leerlauf kontrollieren.',
          },
        ],
        completedSteps: [],
        torques: [
          { name: 'Zündkerzen (M14x1,25)', note: 'Kalter Motor, trockenes Gewinde', nm: '25 Nm' },
          { name: 'Abdeckungsmuttern / Zündspulen', note: 'Je nach Baujahr gesteckt oder geschraubt', nm: '10 Nm' },
        ],
        tools: [
          '16 mm Zündkerzennuss (mit Gummi/Magnet)',
          'Drehmomentschlüssel (10–40 Nm)',
          '10 mm Nuss + lange Verlängerung',
        ],
        parts: [
          {
            name: '6× NGK BKR6EQUP Laser Platinum',
            detail: 'Original-Spezifikation BMW M54B22',
            price: 66.0,
            query: 'NGK BKR6EQUP 3199',
          },
        ],
      },
      {
        id: 'filter',
        title: 'Luft- & Innenraumfilter',
        shortTitle: 'Filter',
        icon: 'filter',
        summary: 'Motorluftfilter & Aktivkohle',
        intervalKm: 30000,
        intervalMonths: 24,
        lastDoneKm: 168300,
        lastDoneDate: '2026-01-15',
        metrics: [
          { label: 'Filter', value: '2 Stück', accent: true },
          { label: 'Innenraum', value: 'Aktivkohle', accent: false },
          { label: 'Zeitbedarf', value: '~ 20 Min.', accent: false },
        ],
        steps: [
          {
            title: '1. Luftfilterkasten öffnen',
            detail: 'Metallklammern am Luftfiltergehäuse lösen und Oberteil vorsichtig anheben.',
          },
          {
            title: '2. Luftfiltereinsatz tauschen',
            detail: 'Gehäuse aussaugen/auswischen, neuen Filter passgenau einlegen und Klammern schließen.',
          },
          {
            title: '3. Mikrofilter-Deckel unter Windschutzscheibe öffnen',
            detail: 'Drei Drehverschlüsse um 90° öffnen und den Deckel des Innenraumfilterkastens abnehmen.',
          },
          {
            title: '4. Aktivkohlefilter einsetzen',
            detail: 'Alten Filter entnehmen, Ablaufkanäle von Laub befreien und neuen Filter gemäß Pfeilrichtung einsetzen.',
          },
        ],
        completedSteps: [],
        torques: [
          { name: 'Luftfilterkasten-Halterung', note: 'Falls abgeschraubt', nm: '8 Nm' },
          { name: 'Mikrofilter-Drehverschlüsse', note: 'Handfest 90° verriegeln', nm: 'Handfest' },
        ],
        tools: [
          'Torx T20 / Kreuzschlitz-Schraubendreher',
          'Werkstattsauger & weiches Tuch',
        ],
        parts: [
          {
            name: 'MANN-FILTER C 25 114',
            detail: 'Motor-Luftfiltereinsatz E46 M54',
            price: 15.8,
            query: 'MANN C 25 114 BMW E46',
          },
          {
            name: 'MANN-FILTER CUK 6724',
            detail: 'Innenraumfilter mit Aktivkohle',
            price: 22.5,
            query: 'MANN CUK 6724 BMW E46',
          },
        ],
      },
      {
        id: 'tuev',
        title: 'TÜV / HU & AU',
        shortTitle: 'TÜV / HU',
        icon: 'verified',
        summary: 'Haupt- & Abgasuntersuchung alle 24 Mon.',
        intervalKm: null,
        intervalMonths: 24,
        lastDoneKm: 169100,
        lastDoneDate: '2026-02-04',
        metrics: [
          { label: 'Zyklus', value: '24 Mon.', accent: true },
          { label: 'Umfang', value: 'HU + AU', accent: false },
          { label: 'Aufwand', value: '~ 45 Min.', accent: false },
        ],
        steps: [
          {
            title: '1. Beleuchtung & Signale prüfen',
            detail: 'Abblend-/Fernlicht, Blinker, Bremslicht, Nebelschlussleuchte und Kennzeichenbeleuchtung checken.',
          },
          {
            title: '2. Reifenprofil & Bremsen sichten',
            detail: 'Mindestens 1,6 mm Profiltiefe (empfohlen ≥ 3 mm), gleichmäßiger Verschleiß, keine Risse an Schläuchen.',
          },
          {
            title: '3. Papiere & ABEs bereitlegen',
            detail: 'Zulassungsbescheinigung Teil I, Eintragungen (z. B. Avus MB4 / Eibach §19.3) und AU-Vorbereitungen prüfen.',
          },
          {
            title: '4. Sicherheitsausstattung kontrollieren',
            detail: 'Verbandskasten (Ablaufdatum + DIN 13164), Warndreieck und Warnweste an Bord.',
          },
          {
            title: '5. Vor dem Termin warmfahren',
            detail: 'Motor und Katalysator für stabile Abgaswerte 15 Minuten vorab warmfahren.',
          },
        ],
        completedSteps: [],
        torques: [
          { name: 'Radschrauben (falls Räder geprüft/gewechselt)', note: 'Über Kreuz nachziehen', nm: '120 Nm' },
        ],
        tools: [
          'Zulassungsbescheinigung Teil I + ABE-Mappe',
          'Reifendruckprüfer & Profiltiefenmesser',
          'Verbandskasten, Warndreieck & Warnweste',
        ],
        parts: [
          {
            name: 'Prüfgebühr HU + AU (Richtwert)',
            detail: 'TÜV / DEKRA / GTÜ / KÜS',
            price: 155.0,
            query: 'HU AU Kosten PKW',
          },
          {
            name: 'Verbandskasten DIN 13164',
            detail: 'Aktuelle Norm inkl. 2 Masken',
            price: 12.0,
            query: 'Verbandskasten DIN 13164',
          },
        ],
      },
    ],
    logbookEntries: [
      {
        id: 'log-1',
        date: '2026-11-14',
        km: 178400,
        category: 'umbau',
        title: 'M-Paket Frontstoßstange & Nieren',
        cost: 540.0,
        note: 'Lackiert in 354 Titansilber, Bremsluftkanäle angepasst, schwarze Hochglanz-Nieren montiert.',
      },
      {
        id: 'log-2',
        date: '2026-08-22',
        km: 175120,
        category: 'reparatur',
        title: 'Ausgleichsbehälter & Kühlerschlauch',
        cost: 185.9,
        note: 'Original BMW Ausgleichsbehälter + Deckel (2,0 bar), Kühlmittel G48 gespült und entlüftet.',
      },
      {
        id: 'log-3',
        date: '2026-05-03',
        km: 171800,
        category: 'umbau',
        title: 'Avus MB4 18" + Eibach',
        cost: 825.0,
        note: 'VA 8x18 ET34, HA 9x18 ET37 Anthrazit matt, 30/25mm Federn inkl. TÜV §19.3 Abnahme.',
      },
      {
        id: 'log-4',
        date: '2026-01-15',
        km: 168300,
        category: 'wartung',
        title: 'Zündkerzen & Luftfilter',
        cost: 112.5,
        note: '6x NGK BKR6EQUP Laser Platinum (25 Nm) + MANN Luftfiltereinsatz.',
      },
      {
        id: 'log-5',
        date: '2025-09-12',
        km: 165000,
        category: 'wartung',
        title: 'Ölwechsel 5W-40 + Filter',
        cost: 98.0,
        note: 'Castrol EDGE 5W-40 LL-01, MANN HU 925/4 x, neuer Aktivkohle-Innenraumfilter.',
      },
      {
        id: 'log-6',
        date: '2025-02-04',
        km: 159400,
        category: 'wartung',
        title: 'TÜV / HU & Bremsen VA',
        cost: 724.0,
        note: 'ATE PowerDisc + Ceramic Beläge vorne, HU/AU ohne festgestellte Mängel bestanden.',
      },
    ],
    studioDraft: {
      selectedChips: ['avus-mb4', 'tieferlegung', 'scheibentoenung', 'm-paket', 'nieren-schwarz'],
      customText: 'Avus MB4 in Anthrazit matt 18 Zoll, dezente 30mm Tieferlegung, 85% Tönung ab B-Säule.',
      beforeImageId: null,
      afterImageId: null,
      sliderPos: 50,
    },
    modPresets: [
      {
        id: 'preset-oem-plus',
        name: 'OEM+ Sport (Avus & M-Paket)',
        selectedChips: ['avus-mb4', 'tieferlegung', 'scheibentoenung', 'm-paket', 'nieren-schwarz'],
        customText: 'Avus MB4 in Anthrazit matt 18 Zoll, dezente 30mm Tieferlegung, 85% Tönung ab B-Säule.',
        beforeImageId: null,
        afterImageId: null,
        createdAt: '2026-11-14T10:00:00.000Z',
      },
    ],
  };
}
