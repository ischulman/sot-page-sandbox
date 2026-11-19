// Pages tab: pages/ and sot-copies/ in one list.
import { applyFilters, pageTypeOf, paymentLabel } from './facets.js';
import { ago, bytes, esc, icon } from './util.js';

export function traitChips(facts, { compact = false } = {}) {
  if (!facts || facts.error) return `<span class="chip chip--fail chip--small">facts: ${esc(facts?.error || 'unknown')}</span>`;
  const chips = [];
  if (facts.downsell?.present) {
    const triggers = facts.downsell.triggers.length ? facts.downsell.triggers.join(' · ') : 'yes';
    chips.push(`<span class="chip chip--accent chip--small" title="Exit triggers: ${esc(triggers)}">Downsell${compact ? '' : ` · ${esc(triggers)}`}</span>`);
  }
  if (facts.fcra) chips.push('<span class="chip chip--plain chip--small">FCRA</span>');
  if (facts.spm) chips.push('<span class="chip chip--plain chip--small">SPM</span>');
  if (facts.paymentSelectors === 'component') chips.push('<span class="chip chip--plain chip--small" title="The page has ltv-payment-selectors. SPWC injects the method selectors.">payment-selectors</span>');
  if (facts.paymentSelectors === 'loose') chips.push('<span class="chip chip--small" title="The page has the ltv-*-selector tags itself">loose selectors</span>');
  if (facts.paymentMethods?.length) {
    const labels = facts.paymentMethods.map(paymentLabel);
    chips.push(
      compact
        ? `<span class="chip chip--small" title="${esc(labels.join(', '))}">${labels.length} payment</span>`
        : labels.map(label => `<span class="chip chip--small">${esc(label)}</span>`).join(''),
    );
  }
  if (facts.spwc && facts.spwc.source !== 'none') {
    const kind = facts.spwc.source === 'stable' ? '' : 'chip--warn';
    chips.push(`<span class="chip chip--small ${kind}" title="${esc(facts.spwc.src)}">SPWC ${esc(facts.spwc.source)}</span>`);
  }
  return chips.join('');
}

export function pageJobs(state, pageId) {
  const jobs = [...state.jobs.values()].filter(job => job.page === pageId && job.status === 'running');
  return { build: jobs.find(job => job.type === 'build'), dev: jobs.find(job => job.type === 'start') };
}

export function statusDot(state, page) {
  const { build, dev } = pageJobs(state, page.id);
  if (build) return '<span class="dot dot--accent" title="Building"></span>';
  if (dev) return '<span class="dot dot--live" title="Dev server running"></span>';
  if (page.lastBuild && !page.lastBuild.ok) return '<span class="dot dot--fail" title="Last build failed"></span>';
  return '<span class="dot" title="Idle"></span>';
}

export function buildSummary(state, page) {
  const { build } = pageJobs(state, page.id);
  if (build) {
    return `<div class="bar-cell"><div class="progress"><div class="progress__bar" style="width:${Math.round(build.progress * 100)}%"></div></div><span>${Math.round(build.progress * 100)}%</span></div>`;
  }
  if (!page.lastBuild) return '<span class="faint">never built</span>';
  const result = page.lastBuild.ok
    ? `${icon('check')} built ${ago(page.lastBuild.at)}`
    : `<span style="color:var(--fail)">failed ${ago(page.lastBuild.at)}</span>`;
  const sizes = page.lastBuild.ok ? ` · ${bytes(page.lastBuild.sizes?.js)} js` : '';
  return `<span style="display:inline-flex;align-items:center;gap:4px">${result}${sizes}</span>`;
}

export const pageTitle = page => (page.kind === 'page' ? page.name : `${page.name}`);

export function pageSubtitle(page) {
  const parts = [page.brand, pageTypeOf(page), page.kind === 'page' ? 'page' : 'sot copy'];
  if (page.kind === 'page' && page.meta?.forkedFrom) parts.push(`from ${page.meta.forkedFrom.page.split('/').pop()}`);
  return parts.map(esc).join(' · ');
}

export const shell = state => `
  <div class="toolbar">
    <input class="search" data-search="pages" placeholder="Search pages, brands, tags  (press /)" value="${esc(state.search.pages)}" spellcheck="false">
    <span class="toolbar__info" id="pages-info"></span>
  </div>
  <div id="view-body"></div>`;

export function body(state) {
  const items = applyFilters(state.pages, 'pages', state.filters.pages, state.search.pages);
  const info = `${items.length} of ${state.pages.length}`;
  document.querySelector('#pages-info')?.replaceChildren(info);

  if (!state.pages.length) {
    return `<div class="card"><div class="empty"><b>No pages yet</b>Copy a page from the sot_pages tab, or run <code>pnpm copy-page Brand/PageType/Ticket</code>.</div></div>`;
  }
  if (!items.length) return `<div class="card"><div class="empty"><b>No page matches</b>Change the search or the filters.</div></div>`;

  // pages first, then sot copies; newest build first within each
  const sorted = [...items].sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === 'page' ? -1 : 1));

  return `<div class="card list">${sorted
    .map(page => {
      const { build, dev } = pageJobs(state, page.id);
      const selected = state.selected?.scope === 'pages' && state.selected.id === page.id;
      const tags = (page.meta?.tags || []).map(tag => `<span class="chip chip--tag chip--small">${esc(tag)}</span>`).join('');
      return `
      <div class="row ${selected ? 'is-selected' : ''}" data-action="select" data-scope="pages" data-id="${esc(page.id)}">
        ${statusDot(state, page)}
        <div class="row__title"><span class="row__name">${esc(pageTitle(page))}</span><span class="row__sub">${pageSubtitle(page)}</span></div>
        <div class="row__side">
          <div class="row__actions">
            ${
              dev
                ? `<a class="btn btn--small btn--ghost" href="${esc(dev.url)}" target="_blank" data-stop title="Open the dev server">${icon('external')}:${dev.port}</a>
                   <button class="btn btn--small" data-action="stop" data-job="${dev.id}" title="Stop the dev server (s)">${icon('stop')}Stop</button>`
                : `<button class="btn btn--small" data-action="start" data-id="${esc(page.id)}" ${page.facts.variant === 'static' ? 'disabled title="Static page: no dev server"' : 'title="Start the dev server (s)"'}>${icon('play')}Start</button>`
            }
            <button class="btn btn--small" data-action="build" data-id="${esc(page.id)}" ${build ? 'disabled' : ''} title="Build and copy to Core (b)">${icon('build')}Build</button>
          </div>
          <div>${buildSummary(state, page)}</div>
        </div>
        <div class="row__chips">${traitChips(page.facts, { compact: true })}${tags}</div>
      </div>`;
    })
    .join('')}</div>`;
}
