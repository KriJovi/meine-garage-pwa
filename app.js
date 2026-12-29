import { getState, initStore, setStoreErrorHandler, subscribe } from './store.js';
import { icon } from './icons.js';
import { formatDateDE } from './format.js';
import { getDashboardHeader, renderDashboardView } from './dashboardView.js';
import { getMaintenanceHeader, renderMaintenanceView } from './maintenanceView.js';
import { getStudioHeader, renderStudioView } from './studioView.js';
import { getLogbookHeader, renderLogbookView } from './logbookView.js';
import { getFuelHeader, renderFuelView } from './fuelView.js';
import { getSetupHeader, renderSetupView } from './setupView.js';
import { getVaultHeader, renderVaultView } from './vaultView.js';
import { renderPrintSheet } from './printSheet.js';
import { openBackupModal, openMoreMenuSheet, showToast } from './uiOverlays.js';
import { openQrGeneratorModal } from './qrCode.js';
import { stopActiveVoiceDictation } from './voiceInput.js';

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('app-main');
const footerEl = document.getElementById('app-sticky-footer');
const navEl = document.getElementById('app-bottom-nav');

let lastMaintenanceId = 'oelwechsel';

function parseRoute() {
  const hash = (window.location.hash || '#garage').replace(/^#/, '');
  if (hash.startsWith('wartung/')) {
    const id = hash.slice('wartung/'.length).trim();
    if (id) {
      lastMaintenanceId = id;
      return { tab: 'wartung', detail: true, maintId: id };
    }
  }
  if (hash === 'wartung') return { tab: 'wartung', detail: false, maintId: lastMaintenanceId };
  if (hash === 'tank/neu') return { tab: 'tank', openNew: true };
  if (hash === 'tank') return { tab: 'tank', openNew: false };
  if (hash === 'setup') return { tab: 'setup', detail: false };
  if (hash === 'belege/neu') return { tab: 'belege', openNew: true };
  if (hash === 'belege') return { tab: 'belege', openNew: false };
  if (hash === 'studio') return { tab: 'studio', detail: false };
  if (hash === 'scheckheft') return { tab: 'scheckheft', detail: false };
  return { tab: 'garage', detail: false };
}

function navigate(hash) {
  if (window.location.hash === hash) {
    renderApp();
  } else {
    window.location.hash = hash;
  }
}

function renderBottomNav(activeTab, state, openBackup) {
  const isMoreActive = activeTab === 'setup' || activeTab === 'belege' || activeTab === 'studio';
  const tabs = [
    { id: 'garage', href: '#garage', label: 'Garage', iconName: 'garage' },
    { id: 'wartung', href: `#wartung/${lastMaintenanceId}`, label: 'Wartung', iconName: 'build' },
    { id: 'tank', href: '#tank', label: 'Tanken', iconName: 'fuel' },
    { id: 'scheckheft', href: '#scheckheft', label: 'Scheckheft', iconName: 'book' },
  ];

  navEl.innerHTML = `
    <ul class="bottom-nav-list bottom-nav-5">
      ${tabs.map((t) => `
        <li>
          <a href="${t.href}" class="nav-link" ${activeTab === t.id ? 'aria-current="page"' : ''}>
            ${icon(t.iconName, 'icon-lg')}
            <span class="nav-label">${t.label}</span>
          </a>
        </li>
      `).join('')}
      <li>
        <button type="button" class="nav-link nav-link-btn" id="nav-more-btn" ${isMoreActive ? 'aria-current="page"' : ''} aria-haspopup="dialog">
          ${icon('more', 'icon-lg')}
          <span class="nav-label">Mehr</span>
        </button>
      </li>
    </ul>
  `;

  navEl.querySelector('#nav-more-btn')?.addEventListener('click', () => {
    const activeSeason = state.wheelSetups?.active === 'winter' ? 'Winter' : 'Sommer';
    const activeRim = state.wheelSetups?.[state.wheelSetups?.active || 'sommer']?.rimModel || '';
    const backupText = state.lastBackupAt
      ? `Zuletzt: ${formatDateDE(state.lastBackupAt.slice(0, 10))}`
      : 'Noch kein Export erstellt';
    openMoreMenuSheet({
      activeTab,
      counts: {
        activeWheelLabel: `${activeSeason}${activeRim ? ` · ${activeRim}` : ''}`,
        docs: (state.documents || []).length,
        presets: (state.modPresets || []).length,
        backupText,
      },
      onNavigate: navigate,
      onOpenBackup: openBackup,
      onOpenQr: () => openQrGeneratorModal(getState()),
    });
  });
}

function renderApp() {
  const state = getState();
  const route = parseRoute();

  footerEl.hidden = true;
  footerEl.innerHTML = '';
  mainEl.classList.remove('has-sticky-footer');
  navEl.hidden = false;

  const openBackup = () => openBackupModal(() => renderApp());

  if (route.tab === 'wartung') {
    const validItem = state.maintenanceItems.find((i) => i.id === route.maintId) || state.maintenanceItems[0];
    lastMaintenanceId = validItem.id;
    headerEl.innerHTML = getMaintenanceHeader(state, validItem.id);
    renderMaintenanceView(mainEl, footerEl, state, validItem.id, { navigate });
    mainEl.classList.add('has-sticky-footer');
    navEl.hidden = true;
  } else if (route.tab === 'tank') {
    headerEl.innerHTML = getFuelHeader(state);
    renderFuelView(mainEl, state, { openNew: route.openNew });
    renderBottomNav('tank', state, openBackup);
  } else if (route.tab === 'setup') {
    headerEl.innerHTML = getSetupHeader(state);
    renderSetupView(mainEl, state);
    renderBottomNav('setup', state, openBackup);
  } else if (route.tab === 'belege') {
    headerEl.innerHTML = getVaultHeader(state);
    renderVaultView(mainEl, state, { openNew: route.openNew });
    renderBottomNav('belege', state, openBackup);
  } else if (route.tab === 'studio') {
    headerEl.innerHTML = getStudioHeader(state);
    renderStudioView(mainEl, state);
    renderBottomNav('studio', state, openBackup);
  } else if (route.tab === 'scheckheft') {
    headerEl.innerHTML = getLogbookHeader(state);
    renderLogbookView(mainEl, state);
    renderBottomNav('scheckheft', state, openBackup);
  } else {
    headerEl.innerHTML = getDashboardHeader(state);
    renderDashboardView(mainEl, state, { navigate, openBackup });
    renderBottomNav('garage', state, openBackup);
  }

  renderPrintSheet(state);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.protocol !== 'http:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline cache optional when blocked by browser privacy settings
    });
  });
}

// Boot
setStoreErrorHandler((msg) => showToast(msg, 'error', 4600));
initStore();
subscribe(() => renderApp());
window.addEventListener('hashchange', () => {
  stopActiveVoiceDictation();
  renderApp();
  window.scrollTo({ top: 0, behavior: 'auto' });
});
window.addEventListener('beforeprint', () => {
  renderPrintSheet(getState());
});

if (!window.location.hash) {
  window.history.replaceState(null, '', '#garage');
}

renderApp();
registerServiceWorker();
