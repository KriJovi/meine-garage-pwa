const MAX_EDGE_PX = 1280;
const JPEG_QUALITY = 0.8;

/**
 * Komprimiert eine hochgeladene Bilddatei auf max. 1280 px Kantenlänge (JPEG 0.8).
 */
export async function compressImageFile(file, { maxEdge = MAX_EDGE_PX, quality = JPEG_QUALITY } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('Bitte wähle eine gültige Bilddatei (JPG, PNG oder WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Ungültige Bildabmessungen.');
    }

    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Bildbearbeitung im Browser nicht verfügbar.');
    }

    // Dark neutral fill for transparent PNGs converted to JPEG
    ctx.fillStyle = '#11131A';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('JPEG-Komprimierung fehlgeschlagen.'));
        },
        'image/jpeg',
        quality,
      );
    });

    return { blob, width: dstW, height: dstH };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
