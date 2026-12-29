import { icon } from './icons.js';
import { copyToClipboard } from './clipboard.js';
import { escapeHtml, formatDateDE, formatKm } from './format.js';
import { updateState } from './store.js';
import { openModal, showToast } from './uiOverlays.js';

/* ============================================================
   Pure-JS Offline QR Code Generator (ISO/IEC 18004)
   Byte mode (UTF-8), Error Correction Level M, Versions 1..20
   ============================================================ */

// [ecCodewordsPerBlock, group1Blocks, group1DataCodewords, group2Blocks, group2DataCodewords]
const ECC_M_TABLE = [
  null,
  [10, 1, 16, 0, 0],    // V1  (16 data bytes)
  [16, 1, 28, 0, 0],    // V2  (28)
  [26, 1, 44, 0, 0],    // V3  (44)
  [18, 2, 32, 0, 0],    // V4  (64)
  [24, 2, 43, 0, 0],    // V5  (86)
  [16, 4, 27, 0, 0],    // V6  (108)
  [18, 4, 31, 0, 0],    // V7  (124)
  [22, 2, 38, 2, 39],   // V8  (154)
  [22, 3, 36, 2, 37],   // V9  (182)
  [26, 4, 43, 1, 44],   // V10 (216)
  [30, 1, 50, 4, 51],   // V11 (254)
  [22, 6, 36, 2, 37],   // V12 (290)
  [22, 8, 37, 1, 38],   // V13 (334)
  [24, 4, 40, 5, 41],   // V14 (365)
  [24, 5, 41, 5, 42],   // V15 (415)
  [28, 7, 45, 3, 46],   // V16 (453)
  [28, 10, 46, 1, 47],  // V17 (507)
  [26, 9, 43, 4, 44],   // V18 (563)
  [26, 3, 44, 11, 45],  // V19 (627)
  [26, 3, 41, 13, 42],  // V20 (669)
];

const ALIGNMENT_COORDS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

export function rsComputeRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeUtf8Bytes(text) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const escaped = unescape(encodeURIComponent(text));
  const out = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i += 1) out[i] = escaped.charCodeAt(i);
  return out;
}

function pickVersionForBytes(byteLen) {
  for (let v = 1; v < ECC_M_TABLE.length; v += 1) {
    const [, g1B, g1D, g2B, g2D] = ECC_M_TABLE[v];
    const totalDataBytes = g1B * g1D + g2B * g2D;
    const countBits = v <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + byteLen * 8;
    if (Math.ceil(totalBits / 8) <= totalDataBytes) {
      return v;
    }
  }
  return -1;
}

function buildDataCodewords(bytes, version) {
  const [, g1B, g1D, g2B, g2D] = ECC_M_TABLE[version];
  const totalDataBytes = g1B * g1D + g2B * g2D;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode 0100 = Byte
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  // Data bytes
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i], 8);
  }
  // Terminator (up to 4 zero bits)
  const capBits = totalDataBytes * 8;
  const termLen = Math.min(4, capBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(totalDataBytes);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i += 1) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i * 8 + j];
    }
    codewords[i] = b;
  }
  // Alternating pad bytes 0xEC, 0x11
  const padSeq = [0xec, 0x11];
  for (let i = byteCount; i < totalDataBytes; i += 1) {
    codewords[i] = padSeq[(i - byteCount) % 2];
  }
  return codewords;
}

function interleaveWithEcc(dataCodewords, version) {
  const [ecLen, g1B, g1D, g2B, g2D] = ECC_M_TABLE[version];
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < g1B; i += 1) {
    const blk = dataCodewords.slice(offset, offset + g1D);
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, ecLen));
    offset += g1D;
  }
  for (let i = 0; i < g2B; i += 1) {
    const blk = dataCodewords.slice(offset, offset + g2D);
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, ecLen));
    offset += g2D;
  }

  const maxDataLen = Math.max(g1D, g2D);
  const out = [];
  for (let col = 0; col < maxDataLen; col += 1) {
    for (let b = 0; b < dataBlocks.length; b += 1) {
      if (col < dataBlocks[b].length) out.push(dataBlocks[b][col]);
    }
  }
  for (let col = 0; col < ecLen; col += 1) {
    for (let b = 0; b < ecBlocks.length; b += 1) {
      out.push(ecBlocks[b][col]);
    }
  }
  return out;
}

function bchRemainder(value, genPoly, degree) {
  let rem = value << degree;
  for (let i = 17; i >= degree; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= genPoly << (i - degree);
    }
  }
  return rem;
}

function computeFormatBits(maskIdx) {
  // Error Correction Level M = 00
  const data = (0b00 << 3) | (maskIdx & 7);
  const rem = bchRemainder(data, 0x537, 10);
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
  const rem = bchRemainder(version, 0x1f25, 12);
  return (version << 12) | rem;
}

function createEmptyGrid(size) {
  return Array.from({ length: size }, () => new Uint8Array(size));
}

function createFunctionMask(size) {
  return Array.from({ length: size }, () => new Uint8Array(size));
}

function placeFinder(modules, isFunc, r0, c0) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      isFunc[r][c] = 1;
      const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark = inside && (
        dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
      );
      modules[r][c] = dark ? 1 : 0;
    }
  }
}

function placeAlignment(modules, isFunc, cr, cc) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = cr + dr;
      const c = cc + dc;
      isFunc[r][c] = 1;
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      modules[r][c] = dark ? 1 : 0;
    }
  }
}

function placeFormatInfo(modules, maskIdx) {
  const size = modules.length;
  const bits = computeFormatBits(maskIdx);
  const bit = (i) => (bits >>> i) & 1;

  // Around top-left finder
  for (let i = 0; i <= 5; i += 1) modules[8][i] = bit(14 - i);
  modules[8][7] = bit(8);
  modules[8][8] = bit(7);
  modules[7][8] = bit(6);
  for (let i = 9; i <= 14; i += 1) modules[14 - i][8] = bit(14 - i);

  // Bottom-left and top-right
  for (let i = 0; i <= 6; i += 1) modules[size - 1 - i][8] = bit(14 - i);
  for (let i = 7; i <= 14; i += 1) modules[8][size - 15 + i] = bit(14 - i);

  // Dark module
  modules[size - 8][8] = 1;
}

function reserveFormatAndVersion(modules, isFunc, version) {
  const size = modules.length;
  for (let i = 0; i <= 8; i += 1) {
    isFunc[8][i] = 1;
    isFunc[i][8] = 1;
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunc[8][i] = 1;
    isFunc[i][8] = 1;
  }
  // Dark module
  isFunc[size - 8][8] = 1;
  modules[size - 8][8] = 1;

  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const dark = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      modules[size - 11 + b][a] = dark;
      isFunc[size - 11 + b][a] = 1;
      modules[a][size - 11 + b] = dark;
      isFunc[a][size - 11 + b] = 1;
    }
  }
}

function maskCondition(maskIdx, r, c) {
  switch (maskIdx) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function computePenalty(modules) {
  const n = modules.length;
  let score = 0;

  // Rule 1: runs of same color >= 5
  const scanLine = (get) => {
    let runColor = -1;
    let runLen = 0;
    for (let i = 0; i < n; i += 1) {
      const v = get(i);
      if (v === runColor) {
        runLen += 1;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = v;
        runLen = 1;
      }
    }
  };
  for (let r = 0; r < n; r += 1) scanLine((c) => modules[r][c]);
  for (let c = 0; c < n; c += 1) scanLine((r) => modules[r][c]);

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns
  const pA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const pB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const matchAt = (get, start) => {
    let okA = true;
    let okB = true;
    for (let k = 0; k < 11; k += 1) {
      const v = get(start + k);
      if (v !== pA[k]) okA = false;
      if (v !== pB[k]) okB = false;
      if (!okA && !okB) return false;
    }
    return true;
  };
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c <= n - 11; c += 1) {
      if (matchAt((x) => modules[r][x], c)) score += 40;
      if (matchAt((y) => modules[y][r], c)) score += 40;
    }
  }

  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) darkCount += modules[r][c];
  }
  const pct = (darkCount * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  score += k * 10;

  return score;
}

export function generateQrMatrix(text) {
  const input = String(text ?? '');
  const bytes = encodeUtf8Bytes(input);
  const version = pickVersionForBytes(bytes.length);
  if (version < 0) {
    throw new Error(`Text ist zu lang für einen QR-Code (${bytes.length} Bytes, max. 666 Bytes).`);
  }

  const size = 17 + version * 4;
  const baseModules = createEmptyGrid(size);
  const isFunc = createFunctionMask(size);

  // Finder patterns
  placeFinder(baseModules, isFunc, 0, 0);
  placeFinder(baseModules, isFunc, 0, size - 7);
  placeFinder(baseModules, isFunc, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0 ? 1 : 0;
    baseModules[6][i] = dark;
    isFunc[6][i] = 1;
    baseModules[i][6] = dark;
    isFunc[i][6] = 1;
  }

  // Alignment patterns
  const coords = ALIGNMENT_COORDS[version];
  for (let i = 0; i < coords.length; i += 1) {
    for (let j = 0; j < coords.length; j += 1) {
      const r = coords[i];
      const c = coords[j];
      const overlapsTopLeft = r <= 8 && c <= 8;
      const overlapsTopRight = r <= 8 && c >= size - 8;
      const overlapsBottomLeft = r >= size - 8 && c <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;
      placeAlignment(baseModules, isFunc, r, c);
    }
  }

  reserveFormatAndVersion(baseModules, isFunc, version);

  // Encode data + RS ECC codewords
  const dataCodewords = buildDataCodewords(bytes, version);
  const fullCodewords = interleaveWithEcc(dataCodewords, version);

  // Place data bits in upward/downward zigzag columns
  let bitIdx = 0;
  const totalBits = fullCodewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = right - dc;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (fullCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        baseModules[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and choose lowest penalty
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = null;
  for (let m = 0; m < 8; m += 1) {
    const candidate = baseModules.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunc[r][c] && maskCondition(m, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    placeFormatInfo(candidate, m);
    const penalty = computePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = m;
      bestModules = candidate;
    }
  }

  return {
    version,
    size,
    mask: bestMask,
    byteLength: bytes.length,
    modules: bestModules.map((row) => Array.from(row, (v) => v === 1)),
  };
}

export function drawQrCardToCanvas(canvas, { text, title = '', subtitle = '' }) {
  const qr = generateQrMatrix(text);
  const quiet = 4;
  const modulePx = Math.max(5, Math.min(12, Math.floor(420 / (qr.size + quiet * 2))));
  const qrSidePx = (qr.size + quiet * 2) * modulePx;
  const headerH = title ? 56 : 0;
  const footerH = subtitle ? 40 : 0;
  const padX = 28;
  const width = qrSidePx + padX * 2;
  const height = qrSidePx + headerH + footerH + 24;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qr;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (title) {
    ctx.fillStyle = '#0B0C0F';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, width / 2, 36, width - 36);
  }

  const offsetX = padX + quiet * modulePx;
  const offsetY = headerH + 10 + quiet * modulePx;
  ctx.fillStyle = '#000000';
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        ctx.fillRect(offsetX + c * modulePx, offsetY + r * modulePx, modulePx, modulePx);
      }
    }
  }

  if (subtitle) {
    ctx.fillStyle = '#4A5160';
    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(subtitle, width / 2, height - 18, width - 36);
  }

  return qr;
}

function buildVehicleProfileText(state) {
  const v = state.vehicle;
  const activeKey = state.wheelSetups?.active === 'winter' ? 'winter' : 'sommer';
  const activeWheel = state.wheelSetups?.[activeKey];
  const oilSpec = (state.specSheet || []).find((s) => /motoröl/i.test(s.label));
  const lines = [
    `FAHRZEUG-STECKBRIEF`,
    `${v.name} (${v.year})`,
    `Motor: ${v.engineCode} (${v.engineSpec})`,
    `HSN/TSN: ${v.hsn} / ${v.tsn}`,
    `Lack: ${v.paintCode} ${v.paintName}`,
    `Stand: ${formatKm(v.mileageKm)}`,
  ];
  if (oilSpec) lines.push(`Öl: ${oilSpec.value}`);
  if (activeWheel) {
    lines.push(`Räder (${activeKey === 'winter' ? 'Winter' : 'Sommer'}): ${activeWheel.rimModel}`);
    lines.push(`Dimension: ${activeWheel.dimension}`);
    lines.push(`Drehmoment: ${activeWheel.torqueNm} Nm`);
  }
  return lines.join('\n');
}

export function openQrGeneratorModal(state) {
  const drafts = state.qrDrafts || { emergencyText: '', boxLocation: '', boxContent: '' };
  let mode = 'steckbrief'; // 'steckbrief' | 'notfall' | 'teilekiste'
  let profileText = buildVehicleProfileText(state);

  const getCurrentPayload = (dialog) => {
    if (mode === 'steckbrief') {
      const txt = dialog?.querySelector('#qr-text-input')?.value ?? profileText;
      return {
        text: txt.trim(),
        title: state.vehicle.name,
        subtitle: `${state.vehicle.engineCode} · ${formatDateDE(new Date().toISOString().slice(0, 10))}`,
        filename: 'meine-garage-qr-steckbrief.png',
      };
    }
    if (mode === 'notfall') {
      const txt = dialog?.querySelector('#qr-text-input')?.value ?? drafts.emergencyText;
      return {
        text: txt.trim(),
        title: 'Notfall & TÜV-Info',
        subtitle: `${state.vehicle.name} · ${state.vehicle.hsn}/${state.vehicle.tsn}`,
        filename: 'meine-garage-qr-notfall.png',
      };
    }
    const loc = dialog?.querySelector('#qr-box-loc')?.value.trim() ?? drafts.boxLocation;
    const content = dialog?.querySelector('#qr-box-content')?.value.trim() ?? drafts.boxContent;
    const combined = [loc ? `Lagerort: ${loc}` : '', content ? `Inhalt:\n${content}` : '']
      .filter(Boolean)
      .join('\n');
    return {
      text: combined || 'Teilekiste leer',
      title: loc ? `Teilekiste · ${loc}` : 'Teilekiste',
      subtitle: `${state.vehicle.engineCode} · Meine Garage`,
      filename: 'meine-garage-qr-teilekiste.png',
    };
  };

  const renderModeFields = () => {
    if (mode === 'teilekiste') {
      return `
        <div class="field">
          <label for="qr-box-loc" class="label-md text-muted">Lagerort</label>
          <input id="qr-box-loc" type="text" class="input" value="${escapeHtml(drafts.boxLocation || '')}" placeholder="z. B. Keller Regal B2">
        </div>
        <div class="field">
          <label for="qr-box-content" class="label-md text-muted">Inhalt der Kiste</label>
          <textarea id="qr-box-content" rows="3" class="textarea" placeholder="z. B. Ölfilter HU 925/4 x, Kupferringe M12, 1L 5W-40…">${escapeHtml(drafts.boxContent || '')}</textarea>
        </div>
      `;
    }
    const label = mode === 'steckbrief' ? 'Steckbrief-Text (editierbar)' : 'Notfall- / TÜV-Text (frei editierbar)';
    const val = mode === 'steckbrief' ? profileText : (drafts.emergencyText || '');
    return `
      <div class="field">
        <label for="qr-text-input" class="label-md text-muted">${label}</label>
        <textarea id="qr-text-input" rows="5" class="textarea input-mono" style="font-size:12px">${escapeHtml(val)}</textarea>
      </div>
    `;
  };

  openModal({
    title: 'QR-Code erstellen',
    subtitle: '100 % offline generiert · druckbar als PNG',
    bodyHtml: `
      <div class="chip-row" role="tablist" aria-label="QR-Code-Typ">
        <button type="button" class="chip chip-solid" data-qr-mode="steckbrief" aria-pressed="true">Steckbrief</button>
        <button type="button" class="chip chip-solid" data-qr-mode="notfall" aria-pressed="false">Notfall / TÜV</button>
        <button type="button" class="chip chip-solid" data-qr-mode="teilekiste" aria-pressed="false">Teilekiste</button>
      </div>

      <div id="qr-fields-host" class="stack-sm">
        ${renderModeFields()}
      </div>

      <div class="qr-preview-box">
        <canvas id="qr-canvas" class="qr-canvas" aria-label="QR-Code Vorschau"></canvas>
      </div>

      <div class="row-between">
        <span class="mono-sm text-muted" id="qr-meta-info">–</span>
        <span class="form-error" id="qr-err-msg" hidden></span>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" id="qr-copy-text-btn">
        ${icon('copy', 'icon-sm')}<span>Text</span>
      </button>
      <button type="button" class="btn btn-primary btn-sm" id="qr-download-btn">
        ${icon('download', 'icon-sm')}<span>Als Bild speichern (PNG)</span>
      </button>
    `,
    onMount(dialog) {
      const canvas = dialog.querySelector('#qr-canvas');
      const fieldsHost = dialog.querySelector('#qr-fields-host');
      const metaEl = dialog.querySelector('#qr-meta-info');
      const errEl = dialog.querySelector('#qr-err-msg');
      const dlBtn = dialog.querySelector('#qr-download-btn');

      const refreshQr = () => {
        const payload = getCurrentPayload(dialog);
        try {
          const qr = drawQrCardToCanvas(canvas, payload);
          metaEl.textContent = `Version ${qr.version} · ${qr.byteLength} / 666 Bytes · ECC M`;
          errEl.hidden = true;
          dlBtn.disabled = false;
        } catch (err) {
          errEl.textContent = err?.message || 'QR-Code konnte nicht erzeugt werden.';
          errEl.hidden = false;
          dlBtn.disabled = true;
        }
      };

      const bindFieldListeners = () => {
        const txtEl = fieldsHost.querySelector('#qr-text-input');
        if (txtEl) {
          txtEl.addEventListener('input', () => {
            if (mode === 'steckbrief') {
              profileText = txtEl.value;
            } else if (mode === 'notfall') {
              drafts.emergencyText = txtEl.value;
              updateState((s) => { s.qrDrafts.emergencyText = txtEl.value; }, { notify: false });
            }
            refreshQr();
          });
        }
        const locEl = fieldsHost.querySelector('#qr-box-loc');
        const contEl = fieldsHost.querySelector('#qr-box-content');
        const saveBox = () => {
          drafts.boxLocation = locEl?.value || '';
          drafts.boxContent = contEl?.value || '';
          updateState((s) => {
            s.qrDrafts.boxLocation = drafts.boxLocation;
            s.qrDrafts.boxContent = drafts.boxContent;
          }, { notify: false });
          refreshQr();
        };
        locEl?.addEventListener('input', saveBox);
        contEl?.addEventListener('input', saveBox);
      };

      dialog.querySelectorAll('[data-qr-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mode = btn.dataset.qrMode;
          dialog.querySelectorAll('[data-qr-mode]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.qrMode === mode));
          });
          fieldsHost.innerHTML = renderModeFields();
          bindFieldListeners();
          refreshQr();
        });
      });

      bindFieldListeners();
      refreshQr();

      dialog.querySelector('#qr-copy-text-btn')?.addEventListener('click', async () => {
        const payload = getCurrentPayload(dialog);
        const res = await copyToClipboard(payload.text);
        if (res.ok) showToast('QR-Text kopiert.');
        else showToast(res.error, 'error', 3600);
      });

      dlBtn?.addEventListener('click', () => {
        const payload = getCurrentPayload(dialog);
        try {
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = payload.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('QR-Code als PNG gespeichert.');
        } catch {
          showToast('PNG konnte nicht exportiert werden.', 'error');
        }
      });
    },
  });
}
