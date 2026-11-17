// Left column: what runs now, the filters of the current tab, the clone.
import { facetCounts } from './facets.js';
import { ago, esc, icon } from './util.js';

function runningSection(state) {
  const running = [...state.jobs.values()].filter(job => job.status === 'running');
  return `
    <div class="rail__section">
      <div class="rail__head">Running <span class="count ${running.length ? 'count--accent' : ''}">${running.length}</span></div>
      ${
        running.length
          ? running
              .map(
                job => `
          <div class="running-item" data-action="select" data-scope="pages" data-id="${esc(job.page)}">
            <span class="dot ${job.type === 'start' ? 'dot--live' : 'dot--accent'}"></span>
            <span class="running-item__name">${esc(job.page.split('/').pop())}</span>
            <span class="faint" style="font-size:12px">${ago(job.startedAt)}</span>
            <span class="running-item__sub">${
              job.type === 'start' ? (job.ready ? `dev · <a href="${esc(job.url)}" target="_blank">:${job.port}</a>` : `dev · ${esc(job.stage)}`) : `build · ${Math.round(job.progress * 100)}%`
            }</span>
          </div>`,
              )
              .join('')
          : '<div class="muted" style="font-size:13px">Nothing runs now.</div>'
      }
    </div>`;
}

function filtersSection(state, scope) {
  const items = scope === 'pages' ? state.pages : state.catalog.pages;
  const filters = state.filters[scope];
  const active = Object.values(filters).some(values => values?.length);
  if (!items.length) return '';

  const groups = facetCounts(items, scope, filters, state.search[scope]).filter(group => group.values.length > 1 || filters[group.key]?.length);
  return `
    <div class="rail__section rail__grow">
      <div class="rail__head">Filters ${active ? `<button class="btn btn--small btn--ghost" data-action="clear-filters" data-scope="${scope}">Clear</button>` : ''}</div>
      ${groups
        .map(
          group => `
        <div class="facet">
          <div class="facet__title">${esc(group.title)}</div>
          <div class="facet__values">${group.values
            .slice(0, 24)
            .map(([value, count]) => {
              const on = filters[group.key]?.includes(value);
              return `<button class="facet-chip ${on ? 'is-on' : ''} ${count === 0 && !on ? 'is-empty' : ''}" data-action="facet" data-scope="${scope}" data-group="${esc(group.key)}" data-value="${esc(value)}">${esc(value)} <b>${count}</b></button>`;
            })
            .join('')}</div>
        </div>`,
        )
        .join('')}
    </div>`;
}

function cloneSection(state) {
  const clone = state.clone;
  if (!clone) return '';
  return `
    <div class="rail__section">
      <div class="rail__head">sot_pages clone
        <button class="btn btn--small btn--ghost" data-action="fetch-clone" title="git fetch in the clone">${icon('refresh')}</button></div>
      ${
        clone.ok
          ? `<dl class="kv">
              <dt>Branch</dt><dd class="mono">${esc(clone.branch)}</dd>
              <dt>Commit</dt><dd class="mono">${esc(clone.commit)}</dd>
              <dt>Remote</dt><dd>${clone.behind ? `<span style="color:var(--warn)">${clone.behind} behind</span>` : 'up to date'}</dd>
            </dl>`
          : `<div class="callout callout--fail">${esc(clone.error)}</div>`
      }
    </div>`;
}

export function render(state) {
  const scope = state.tab === 'catalog' ? 'catalog' : state.tab === 'pages' ? 'pages' : null;
  return `
    ${runningSection(state)}
    ${scope ? filtersSection(state, scope) : '<div class="rail__grow"></div>'}
    ${cloneSection(state)}
    <div class="hint"><span><kbd>/</kbd> search</span><span><kbd>1</kbd>–<kbd>4</kbd> tabs</span><span><kbd>j</kbd><kbd>k</kbd> move</span><span><kbd>b</kbd> build</span><span><kbd>s</kbd> start/stop</span></div>`;
}
