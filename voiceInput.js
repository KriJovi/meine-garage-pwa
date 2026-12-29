import { icon } from './icons.js';
import { escapeHtml } from './format.js';
import { showToast } from './uiOverlays.js';

let activeSession = null;

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isVoiceSupported() {
  return Boolean(getSpeechRecognitionCtor());
}

export function stopActiveVoiceDictation() {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;
  session.stoppedManually = true;
  try {
    session.recognition.stop();
  } catch {
    // ignore stop errors when already inactive
  }
  session.cleanupUi();
}

export function voiceButtonHtml(targetId, label = 'Diktieren') {
  return `
    <button type="button" class="voice-btn" data-voice-for="${escapeHtml(targetId)}" aria-pressed="false" aria-label="Sprachdiktat für ${escapeHtml(label)}">
      <span class="voice-dot" aria-hidden="true"></span>
      <span class="voice-btn-icon">${icon('mic', 'icon-sm')}</span>
      <span class="voice-btn-label">${escapeHtml(label)}</span>
    </button>
  `;
}

export function voiceStatusHtml(targetId) {
  return `<div class="voice-status-line" data-voice-status="${escapeHtml(targetId)}" aria-live="polite"></div>`;
}

function joinWithSpace(base, addition) {
  const b = (base || '').trimEnd();
  const a = (addition || '').trim();
  if (!a) return base || '';
  if (!b) return a;
  return `${b} ${a}`;
}

export function wireVoiceButtons(container) {
  if (!container) return;

  container.querySelectorAll('[data-voice-for]').forEach((btn) => {
    if (btn.dataset.voiceBound === 'true') return;
    btn.dataset.voiceBound = 'true';

    btn.addEventListener('click', () => {
      const targetId = btn.dataset.voiceFor;
      const inputEl = container.querySelector(`#${CSS.escape(targetId)}`) || document.getElementById(targetId);
      const statusEl = container.querySelector(`[data-voice-status="${targetId}"]`) || null;

      if (!inputEl) return;

      // Toggle off if this button is already recording
      if (activeSession && activeSession.btn === btn) {
        stopActiveVoiceDictation();
        return;
      }

      // Stop any other active session first
      if (activeSession) {
        stopActiveVoiceDictation();
      }

      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        showToast(
          'Sprachdiktat wird von diesem Browser nicht unterstützt. Nutze einfach das Mikrofon deiner Tastatur.',
          'ok',
          4200,
        );
        if (statusEl) {
          statusEl.textContent = 'Tastatur-Mikrofon empfohlen (Web Speech API nicht verfügbar).';
          window.setTimeout(() => {
            if (statusEl.textContent.includes('Tastatur-Mikrofon')) statusEl.textContent = '';
          }, 4200);
        }
        return;
      }

      let recognition;
      try {
        recognition = new Ctor();
      } catch {
        showToast(
          'Sprachdiktat konnte nicht gestartet werden. Nutze alternativ das Tastatur-Mikrofon.',
          'ok',
          4000,
        );
        return;
      }

      recognition.lang = 'de-DE';
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;

      const baseText = inputEl.value || '';
      const originalLabel = btn.querySelector('.voice-btn-label')?.textContent || 'Diktieren';
      let finalTranscript = '';

      const setRecordingUi = (recording) => {
        btn.classList.toggle('is-recording', recording);
        btn.setAttribute('aria-pressed', String(recording));
        const lblEl = btn.querySelector('.voice-btn-label');
        const icoEl = btn.querySelector('.voice-btn-icon');
        if (lblEl) lblEl.textContent = recording ? 'Stopp' : originalLabel;
        if (icoEl) icoEl.innerHTML = icon(recording ? 'stopCircle' : 'mic', 'icon-sm');
        if (!recording && statusEl) statusEl.textContent = '';
      };

      const session = {
        btn,
        recognition,
        stoppedManually: false,
        cleanupUi: () => setRecordingUi(false),
      };
      activeSession = session;
      setRecordingUi(true);
      if (statusEl) statusEl.textContent = 'Höre zu (Deutsch)…';

      recognition.onresult = (event) => {
        if (activeSession !== session) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalTranscript = joinWithSpace(finalTranscript, text);
          } else {
            interim += text;
          }
        }
        const combined = joinWithSpace(finalTranscript, interim);
        inputEl.value = joinWithSpace(baseText, combined);
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        if (statusEl) {
          statusEl.textContent = interim ? 'Erkenne Sprache live…' : 'Gespeichert — weiter sprechen oder Stopp';
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showToast('Mikrofon-Zugriff wurde nicht erlaubt. Du kannst stattdessen das Tastatur-Mikrofon nutzen.', 'ok', 4400);
        } else if (code === 'audio-capture') {
          showToast('Kein Mikrofon gefunden.', 'ok', 3600);
        } else if (code === 'no-speech') {
          showToast('Keine Sprache erkannt.', 'ok', 2800);
        } else if (code !== 'aborted') {
          showToast('Sprachdiktat wurde beendet — versuche es erneut oder nutze die Tastatur.', 'ok', 3600);
        }
        if (activeSession === session) {
          activeSession = null;
          session.cleanupUi();
        }
      };

      recognition.onend = () => {
        if (activeSession === session) {
          activeSession = null;
          session.cleanupUi();
        }
      };

      try {
        recognition.start();
      } catch {
        activeSession = null;
        session.cleanupUi();
        showToast('Sprachdiktat blockiert — bitte das Tastatur-Mikrofon nutzen.', 'ok', 4000);
      }
    });
  });
}
