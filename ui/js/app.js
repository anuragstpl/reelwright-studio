import { boot, isDesktop } from './api.js';
import { h, icon, logo, swap, toast, errText, closeMenu } from './dom.js';
import { studioView } from './views/studio.js';
import { projectsView } from './views/projects.js';
import { skillsView } from './views/skills.js';
import { connectionsView } from './views/connections.js';
import { settingsView } from './views/settings.js';

const view = document.getElementById('view');
const rail = document.getElementById('rail');

const app = {
  info: null,
  route: 'projects',
  projectId: null,
  cleanup: null,
  /** Switch section. `go('studio', projectId)` opens a project. */
  go(route, arg) {
    closeMenu();
    if (app.cleanup) { try { app.cleanup(); } catch (_) { /* view already gone */ } app.cleanup = null; }
    if (route === 'studio') {
      if (arg) app.projectId = arg;
      if (!app.projectId) route = 'projects';
    }
    app.route = route;
    drawRail();
    swap(view);
    const views = { studio: studioView, projects: projectsView, skills: skillsView, connections: connectionsView, settings: settingsView };
    Promise.resolve(views[route](view, app, arg))
      .then((cleanup) => { app.cleanup = typeof cleanup === 'function' ? cleanup : null; })
      .catch((e) => swap(view, h('div', { class: 'vbody' }, h('div', { class: 'empty' }, h('h2', null, 'This screen could not open'), h('p', null, errText(e))))));
    view.focus({ preventScroll: true });
  },
};

const NAV = [
  ['studio', 'Studio', 'studio'],
  ['projects', 'Shorts', 'projects'],
  ['skills', 'Skills', 'skills'],
  ['connections', 'Accounts', 'connections'],
];

function drawRail() {
  const item = ([route, label, ic]) =>
    h('button', { type: 'button', 'aria-current': app.route === route ? 'page' : null, disabled: route === 'studio' && !app.projectId, title: route === 'studio' && !app.projectId ? 'Open a short first' : null, onClick: () => app.go(route) }, icon(ic), label);
  swap(rail,
    h('div', { class: 'mark' }, logo()),
    NAV.map(item),
    h('div', { class: 'spacer' }),
    isDesktop ? null : h('div', { class: 'demo', title: 'Opened in a browser: sample data, nothing is saved or sent.' }, 'Demo data'),
    item(['settings', 'Settings', 'settings']));
}

window.addEventListener('error', (e) => console.error('ui error:', e.message));
window.addEventListener('unhandledrejection', (e) => console.error('ui rejection:', errText(e.reason)));

(async () => {
  try {
    app.info = await boot();
  } catch (e) {
    swap(view, h('div', { class: 'vbody' }, h('div', { class: 'empty' }, h('h2', null, 'Reelwright could not start'), h('p', null, errText(e)), h('p', null, 'Close the window and open the app again.'))));
    drawRail();
    return;
  }
  // Developer smoke test: `REELWRIGHT_SELFTEST=1 cargo run` (debug builds only).
  if (app.info.selftest) {
    const { selftest } = await import('./dev/selftest.js');
    selftest(app);
    return;
  }
  app.go('projects');
})();
