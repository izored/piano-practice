// SPDX-License-Identifier: GPL-3.0-or-later
// The built-in documentation: the Guide (docs/GUIDE.md) and What's new (CHANGELOG.md), as a full-window
// page over the screen. Opened from Settings (Back returns there) or from a link such as the Help FAQ.
import { renderMarkdown } from '../markdown.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const DOCS = { guide: ['docs/GUIDE.md', 'docs/'], news: ['CHANGELOG.md', ''] };

function markup() {
  return `
  <dialog id="guideDialog" class="pn-dialog gd-sheet" aria-label="Guide and What's new">
    <header class="gd-head">
      <button id="guideBack" type="button" class="pr-home">${icon('back-to')}<span id="guideBackText">Settings</span></button>
      <div class="pp-seg" role="tablist" aria-label="Show">
        <button type="button" role="tab" class="pp-seg__opt" data-doc="guide">Guide</button>
        <button type="button" role="tab" class="pp-seg__opt" data-doc="news">What's new</button>
      </div>
      <form method="dialog" class="gd-close"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </header>
    <div id="guideScroll" class="gd-scroll">
      <article id="guideBody" class="doc gd-doc"></article>
    </div>
  </dialog>`;
}

function mount(app, shell) {
  const { settings } = app;
  const dialog = $('guideDialog');
  let fromSettings = false;

  /** Open the guide ('guide') or the changelog ('news'), optionally at a heading id; from 'settings' = Back goes there. */
  async function open(tab = 'guide', anchor = null, from = null) {
    if (!DOCS[tab]) tab = 'guide';
    const [url, base] = DOCS[tab];
    if (!dialog.open) {
      fromSettings = from === 'settings';
      $('guideBackText').textContent = fromSettings ? 'Settings' : 'Back';
    }
    for (const b of document.querySelectorAll('[data-doc]')) {
      b.setAttribute('aria-pressed', String(b.dataset.doc === tab));
      b.setAttribute('aria-selected', String(b.dataset.doc === tab));
    }
    const body = $('guideBody');
    body.textContent = 'Loading…';
    if (!dialog.open) dialog.showModal();
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      body.innerHTML = renderMarkdown(await res.text(), base);
    } catch {
      body.innerHTML = `<p>Could not load ${url}. It is also on <a href="https://github.com/izored/piano-practice" target="_blank" rel="noopener">GitHub</a>.</p>`;
    }
    const scroller = $('guideScroll');
    scroller.scrollTop = 0;
    if (anchor && body.querySelector) {
      const target = body.querySelector('#' + anchor);
      if (target && target.scrollIntoView) target.scrollIntoView();
    }
    if (tab === 'news') {
      settings.seenVersion = app.VERSION;
      app.saveSettings();
      shell.call('sync'); // the "new" marks go
    }
  }

  for (const b of document.querySelectorAll('[data-doc]')) b.addEventListener('click', () => open(b.dataset.doc));
  $('guideBack').addEventListener('click', () => {
    dialog.close();
    if (fromSettings) app.open('settings');
  });
  $('guideBody').addEventListener('click', (e) => {
    // links to the other document open it in place
    const a = e.target.closest && e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/CHANGELOG\.md$/.test(href)) (e.preventDefault(), open('news'));
    else if (/GUIDE\.md$/.test(href)) (e.preventDefault(), open('guide'));
  });

  return { open };
}

export default { name: 'guide', kind: 'dialog', dialog: 'guideDialog', markup, mount };
