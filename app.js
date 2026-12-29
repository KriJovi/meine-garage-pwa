import { getState, initStore, setStoreErrorHandler, subscribe } from './store.js';
import { icon } from './icons.js';
import { getDashboardHeader, renderDashboardView } from './dashboardView.js';
import { getMaintenanceHeader, renderMaintenanceView } from './maintenanceView.js';
import { getStudioHeader, renderStudioView } from './studioView.js';
import { getLogbookHeader, renderLogbookView } from './logbookView.js';
import { renderPrintSheet } from './printSheet.js';
import { openBackupModal, showToast } from './uiOverlays.js';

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
  if (hash === 'wartung') {
    return { tab: 'wartung', detail: false, maintId: lastMaintenanceId };
  }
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

function renderBottomNav(activeTab) {
  const tabs = [
    { id: 'garage', href: '#garage', label: 'Garage', iconName: 'garage' },
    { id: 'wartung', href: `#wartung/${lastMaintenanceId}`, label: 'Wartung', iconName: 'build' },
    { id: 'studio', href: '#studio', label: 'KI-Studio', iconName: 'sparkles' },
    { id: 'scheckheft', href: '#scheckheft', label: 'Scheckheft', iconName: 'book' },
  ];

  navEl.innerHTML = `
    <ul class="bottom-nav-list">
      ${tabs.map((t) => `
        <li>
          <a href="${t.href}" class="nav-link" ${activeTab === t.id ? 'aria-current="page"' : ''}>
            ${icon(t.iconName, 'icon-lg')}
            <span class="nav-label">${t.label}</span>
          </a>
        </li>
      `).join('')}
    </ul>
  `;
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
  } else if (route.tab === 'studio') {
    headerEl.innerHTML = getStudioHeader(state);
    renderStudioView(mainEl, state);
    renderBottomNav('studio');
  } else if (route.tab === 'scheckheft') {
    headerEl.innerHTML = getLogbookHeader(state);
    renderLogbookView(mainEl, state);
    renderBottomNav('scheckheft');
  } else {
    headerEl.innerHTML = getDashboardHeader(state);
    renderDashboardView(mainEl, state, { navigate, openBackup });
    renderBottomNav('garage');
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
