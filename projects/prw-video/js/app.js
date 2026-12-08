/* Router + shell. */

import {
  renderOverview,
  renderDetect,
  renderDetectDetail,
  renderReid,
  renderReidDetail,
  renderRank,
  renderRankDetail,
  renderTest,
  renderTestDetail,
  renderVideo,
  renderYoutube,
  renderAbout,
} from './views.js?v=23';

const ROUTES = {
  '': renderOverview,
  detect: renderDetect,
  reid: renderReid,
  rank: renderRank,
  test: renderTest,
  video: renderVideo,
  youtube: renderYoutube,
  about: renderAbout,
};

const DETAIL = {
  detect: renderDetectDetail,
  reid: renderReidDetail,
  rank: renderRankDetail,
  test: renderTestDetail,
};

const view = document.getElementById('view');

function parse(hash) {
  const clean = (hash || '#/').replace(/^#\/?/, '').replace(/\/$/, '');
  if (!clean) return { group: '', id: null };
  const [group, id] = clean.split('/');
  return { group, id: id || null };
}

function setActiveNav(group) {
  document.querySelectorAll('.mainnav a').forEach((link) => {
    link.classList.toggle('active', link.dataset.nav === (group || 'overview'));
  });
}

async function render() {
  // A bare visit opens the video exhibit (the PRW test segment), which is
  // what the portfolio card links to. Replaced rather than pushed so the
  // back button still leaves the site.
  if (!location.hash) history.replaceState(null, '', '#/video');
  const { group, id } = parse(location.hash);
  setActiveNav(id ? group : group);
  view.innerHTML = '<div class="view"><p class="dim">Loading…</p></div>';
  try {
    if (id) {
      const handler = DETAIL[group];
      if (!handler) throw new Error(`unknown section "${group}"`);
      await handler(view, id);
    } else {
      const handler = ROUTES[group];
      if (!handler) throw new Error(`unknown section "${group}"`);
      await handler(view);
    }
  } catch (error) {
    view.innerHTML = `<div class="view"><p class="eyebrow">Something failed</p>
      <h1 class="h1">This page could not load</h1>
      <p class="lede mt12">${String(error.message || error)}</p>
      <p class="small dim mt12">If you opened the file directly, serve the folder instead:
      <span class="mono">python3 -m http.server 8421 --bind 127.0.0.1</span></p></div>`;
  }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

const themeButton = document.getElementById('themeBtn');
const stored = localStorage.getItem('prwlab-theme');
if (stored) document.documentElement.dataset.theme = stored;
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('prwlab-theme', next);
  render();
});

window.addEventListener('hashchange', render);
render();
