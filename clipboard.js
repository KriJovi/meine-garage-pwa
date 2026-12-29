/**
 * Kopiert Text zuverlässig in die Zwischenablage mit Fallback.
 * Gibt { ok: boolean, error?: string } zurück.
 */
export async function copyToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return { ok: false, error: 'Nichts zum Kopieren vorhanden.' };

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return { ok: true };
    } catch {
      // fallback below
    }
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) return { ok: true };
  } catch {
    // report below
  }

  return {
    ok: false,
    error: 'Zwischenablage blockiert – bitte Text manuell markieren und kopieren.',
  };
}
