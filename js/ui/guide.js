// SPDX-License-Identifier: GPL-3.0-or-later
// The built-in documentation: the Guide (docs/GUIDE.md) and What's new (CHANGELOG.md).
import { renderMarkdown } from '../markdown.js';

const $ = (id) => document.getElementById(id);
const DOCS = { guide: ['docs/GUIDE.md', 'docs/'], news: ['CHANGELOG.md', ''] };

function markup() {
  return `
  <dialog id="guideDialog" class="guide-dialog" aria-label="Guide">
    <div class="guide-head">
      <div class="seg" role="tablist" aria-label="Documentation">
        <button type="button" role="tab" data-doc="guide">Guide</button>
        <button type="button" role="tab" data-doc="news">What's new</button>
      </div>
      <form method="dialog"><button value="close">Close</button></form>
    </div>
    <article id="guideBody" class="doc"></article>
  </dialog>`;
}

function mount(app, shell) {
  const { settings } = app;

  /** Open the guide ('guide') or the changelog ('news'), optionally at a heading id. */
  async function open(tab = 'guide', anchor = null) {
    if (!DOCS[tab]) tab = 'guide';
    const [url, base] = DOCS[tab];
    for (const b of document.querySelectorAll('[data-doc]')) b.setAttribute('aria-pressed', String(b.dataset.doc === tab));
    const body = $('guideBody');
    body.textContent = 'Loading…';
    if (!$('guideDialog').open) $('guideDialog').showModal();
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      body.innerHTML = renderMarkdown(await res.text(), base);
    } catch {
      body.innerHTML = `<p>Could not load ${url}. It is also on <a href="https://github.com/izored/piano-practice" target="_blank" rel="noopener">GitHub</a>.</p>`;
    }
    body.scrollTop = 0;
    if (anchor && body.querySelector) {
      const target = body.querySelector('#' + anchor);
      if (target && target.scrollIntoView) target.scrollIntoView();
    }
    if (tab === 'news') {
      settings.seenVersion = app.VERSION;
      app.saveSettings();
      shell.call('sync'); // the "new" mark on the version button goes
    }
  }

  for (const b of document.querySelectorAll('[data-doc]')) b.addEventListener('click', () => open(b.dataset.doc));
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
