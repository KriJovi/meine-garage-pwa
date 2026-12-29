import { initStore, getState, setStoreErrorHandler, subscribe } from './store.js';
import { icon } from './icons.js';
import { getIntervalsHeader, renderIntervalsView } from './intervalsView.js';
import { getTutorialsHeader, renderTutorialsView } from './tutorialsView.js';
import { getWartungHeader, renderWartungView } from './wartungView.js';
import { getScheckheftHeader, renderScheckheftView } from './scheckheftView.js';
import { renderPrintSheet } from './printSheet.js';
import { showToast } from './uiOverlays.js';

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('app-main');
const footerEl = document.getElementById('app-sticky-footer');
const navEl = document.getElementById('app-bottom-nav');

function parseRoute() {
  const hash = (window.location.hash || '#intervalle').replace(/^#/, '').toLowerCase();
  if (hash === 'tutorials') return 'tutorials';
  if (hash === 'wartung') return 'wartung';
  if (hash === 'scheckheft') return 'scheckheft';
  return 'intervalle';
}

function navigate(hash) {
  if (window.location.hash === hash) renderApp();
  else window.location.hash = hash;
}

function renderBottomNav(activeTab) {
  const tabs = [
    { id: 'intervalle', href: '#intervalle', label: 'Intervalle', iconName: 'gauge' },
    { id: 'tutorials', href: '#tutorials', label: 'Tutorials', iconName: 'tutorials' },
    { id: 'wartung', href: '#wartung', label: 'Wartung', iconName: 'build' },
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
  const tab = parseRoute();

  footerEl.hidden = true;
  footerEl.innerHTML = '';
  mainEl.classList.remove('has-sticky-footer');
  navEl.hidden = false;

  if (tab === 'tutorials') {
    headerEl.innerHTML = getTutorialsHeader(state);
    renderTutorialsView(mainEl, state);
  } else if (tab === 'wartung') {
    headerEl.innerHTML = getWartungHeader(state);
    renderWartungView(mainEl, state);
  } else if (tab === 'scheckheft') {
    headerEl.innerHTML = getScheckheftHeader(state);
    renderScheckheftView(mainEl, state, { navigate });
  } else {
    headerEl.innerHTML = getIntervalsHeader(state);
    renderIntervalsView(mainEl, state);
  }

  renderBottomNav(tab);
  renderPrintSheet(state);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.protocol !== 'http:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

setStoreErrorHandler((msg) => showToast(msg, 'error', 4400));
initStore();
subscribe(() => renderApp());
window.addEventListener('hashchange', () => {
  renderApp();
  window.scrollTo({ top: 0, behavior: 'auto' });
});
window.addEventListener('beforeprint', () => renderPrintSheet(getState()));

if (!window.location.hash) {
  window.history.replaceState(null, '', '#intervalle');
}

renderApp();
registerServiceWorker();
