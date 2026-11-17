// sot_pages tab: every page in the clone, with the same facts and filters.
import { applyFilters } from './facets.js';
import { traitChips } from './pages.js';
import { esc, icon } from './util.js';

export const shell = state => `
  <div class="toolbar">
    <input class="search" data-search="catalog" placeholder="Search the sot_pages clone: ticket, brand, page type  (press /)" value="${esc(state.search.catalog)}" spellcheck="false">
    <span class="toolbar__info" id="catalog-info"></span>
  </div>
  <div id="view-body"></div>`;

export function body(state) {
  const { catalog } = state;
  const info = document.querySelector('#catalog-info');

  if (catalog.status === 'error') {
    info?.replaceChildren('');
    return `<div class="card"><div class="empty"><b>The clone is not available</b>${esc(catalog.error)}<br>Fix <code>SOT_PAGES_PATH</code> in Settings.</div></div>`;
  }
  if (catalog.status !== 'ready' || !catalog.pages.length) {
    const percent = Math.round((catalog.progress || 0) * 100);
    info?.replaceChildren('');
    return `<div class="card"><div class="empty"><b>Reading the sot_pages clone</b>
      Facts of each page and its last change from git history. The result is kept until the clone's commit changes.
      <div class="progress" style="max-width:320px;margin:14px auto 6px"><div class="progress__bar" style="width:${percent}%"></div></div>${percent}%</div></div>`;
  }

  const inSandbox = new Set(state.pages.filter(page => page.kind === 'sot-copy').map(page => page.id));
  const items = applyFilters(catalog.pages, 'catalog', state.filters.catalog, state.search.catalog).sort(
    (a, b) => String(b.lastChanged || '').localeCompare(String(a.lastChanged || '')) || a.id.localeCompare(b.id),
  );
  info?.replaceChildren(`${items.length} of ${catalog.pages.length} · newest first`);

  if (!items.length) return `<div class="card"><div class="empty"><b>No page matches</b>Change the search or the filters.</div></div>`;

  const shown = items.slice(0, state.catalogLimit);
  return `
    <div class="card list">
      <table class="table">
        <thead><tr><th>Page</th><th>Last change</th><th>Traits</th><th>Entry</th><th></th></tr></thead>
        <tbody>${shown
          .map(item => {
            const selected = state.selected?.scope === 'catalog' && state.selected.id === item.id;
            return `
            <tr class="${selected ? 'is-selected' : ''}" data-action="select" data-scope="catalog" data-id="${esc(item.id)}">
              <td><div style="font-weight:600;color:var(--title)">${esc(item.name)}</div><div class="muted" style="font-size:12.5px">${esc(item.brand)} · ${esc(item.pageType)}</div></td>
              <td class="num mono">${esc(item.lastChanged || '–')}</td>
              <td><div class="cell-chips">${traitChips(item.facts, { compact: true })}</div></td>
              <td class="mono muted">${esc(item.facts.variant || '')}</td>
              <td class="num">${
                inSandbox.has(item.id)
                  ? '<span class="chip chip--run chip--small">in sandbox</span>'
                  : `<button class="btn btn--small" data-action="copy" data-id="${esc(item.id)}" title="Copy into sot-copies/">${icon('copy')}Copy</button>`
              }</td>
            </tr>`;
          })
          .join('')}</tbody>
      </table>
    </div>
    ${
      items.length > shown.length
        ? `<div style="text-align:center;margin-top:14px"><button class="btn" data-action="more">Show 150 more · ${items.length - shown.length} left</button></div>`
        : ''
    }`;
}
