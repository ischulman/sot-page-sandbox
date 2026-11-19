// Right panel: the selected page or sot_pages catalog item.
import { SELECTOR_LABELS, paymentLabel } from './facets.js';
import { pageJobs, pageSubtitle, pageTitle } from './pages.js';
import { ago, bytes, clock, duration, esc, icon } from './util.js';

const yes = value => (value ? '<span class="chip chip--accent chip--small">yes</span>' : '<span class="muted">no</span>');
const list = values => (values?.length ? values.map(value => `<span class="chip chip--small chip--plain">${esc(value)}</span>`).join('') : '<span class="muted">none</span>');

function traitsSection(facts) {
  if (facts.error) return `<div class="detail__section"><div class="callout callout--fail">Could not read the facts: ${esc(facts.error)}</div></div>`;
  return `
    <div class="detail__section">
      <span class="label">Run behavior</span>
      <dl class="facts">
        <dt>Downsell</dt><dd>${facts.downsell.present ? list(facts.downsell.triggers.length ? facts.downsell.triggers : ['yes']) : '<span class="muted">no</span>'}${facts.downsell.exitModalComponent ? '<span class="chip chip--small">exit modal component</span>' : ''}</dd>
        <dt>FCRA modal</dt><dd>${yes(facts.fcra)}</dd>
        <dt>SPM</dt><dd>${yes(facts.spm)}</dd>
        <dt>Payment selectors</dt><dd>${esc(SELECTOR_LABELS[facts.paymentSelectors] || 'None')}${facts.paymentSelectors === 'component' ? ' <span class="muted">(ltv-payment-selectors)</span>' : ''}</dd>
        <dt>Payment methods</dt><dd>${list(facts.paymentMethods.map(paymentLabel))}</dd>
        <dt>SPWC source</dt><dd><span class="chip chip--small ${facts.spwc.source === 'stable' || facts.spwc.source === 'none' ? 'chip--plain' : 'chip--warn'}">${esc(facts.spwc.source)}</span>${facts.spwc.src ? `<span class="mono faint" style="font-size:11px;width:100%">${esc(facts.spwc.src)}</span>` : ''}</dd>
      </dl>
    </div>
    <div class="detail__section">
      <span class="label">Build setup</span>
      <dl class="facts">
        <dt>Entry file</dt><dd class="mono">${esc(facts.variant)}</dd>
        <dt>Bootstrap</dt><dd>${list(facts.bootstrap)}</dd>
        <dt>Lit components</dt><dd>${list(facts.litComponents)}</dd>
        <dt>@sot packages</dt><dd>${list(facts.sotPackages)}</dd>
        <dt>Custom config</dt><dd>${list(Object.entries(facts.customConfig).map(([key, value]) => `${key} = ${value}`))}</dd>
        <dt>ERB tags</dt><dd>${list(facts.erbTags)}</dd>
      </dl>
    </div>`;
}

function spwcLinks(label, base) {
  return `
    <div style="margin-top:8px">
      <div class="muted" style="font-size:12.5px;margin-bottom:5px">${esc(label)} · <a href="${esc(base)}" target="_blank">${esc(base)}</a></div>
      <div class="spwc-links">
        <a class="btn btn--small" href="${esc(base)}?spwc=stable" target="_blank">stable</a>
        <a class="btn btn--small" href="${esc(base)}?spwc=local" target="_blank">local</a>
        <form class="inline-form" style="margin:0;flex:1" data-spwc-form data-base="${esc(base)}">
          <input class="input" name="tag" placeholder="staging tag or URL" spellcheck="false" autocomplete="off">
          <button class="btn btn--small">${icon('external')}Open</button>
        </form>
      </div>
    </div>`;
}

function pageDetail(state, page) {
  const { build, dev } = pageJobs(state, page.id);
  const last = page.lastBuild;
  const meta = page.meta || {};
  const isStatic = page.facts.variant === 'static';
  const logOpen = state.openLog[page.id];
  const liveJob = build || dev;

  const source = [
    ['Source', meta.source ? `<span class="mono">${esc(meta.source)}</span>` : '<span class="muted">unknown</span>'],
    ['sot_pages commit', meta.sotCommit ? `<span class="mono">${esc(meta.sotCommit)}</span>${meta.sotBranch ? ` <span class="muted">${esc(meta.sotBranch)}</span>` : ''}` : ''],
    ['Page last changed', esc(meta.pageLastChanged || '')],
    ['Copied', meta.copiedAt ? `${esc(clock(meta.copiedAt))} <span class="muted">${ago(meta.copiedAt)}</span>` : ''],
    ['Forked from', meta.forkedFrom ? `<span class="mono">${esc(meta.forkedFrom.page)}</span> <span class="muted">${ago(meta.forkedFrom.at)}</span>` : ''],
  ].filter(([, value]) => value);

  return `
    <div class="detail__head">
      <div class="detail__kicker"><span class="label">${page.kind === 'page' ? 'Page' : 'Sot copy'}</span>
        <span class="detail__tools">
          <button class="btn btn--ghost btn--small" data-action="open" data-target="folder" data-id="${esc(page.id)}" title="Open the folder">${icon('folder')}</button>
          <button class="btn btn--ghost btn--small" data-action="open" data-target="editor" data-id="${esc(page.id)}" title="Open in the editor (EDITOR_CMD)">${icon('code')}</button>
          <button class="btn btn--ghost btn--small btn--danger" data-action="delete" data-id="${esc(page.id)}" title="Delete">${icon('trash')}</button>
          <button class="btn btn--ghost btn--small" data-action="close-detail" title="Close (Esc)">${icon('close')}</button>
        </span></div>
      <h2 class="detail__title">${esc(pageTitle(page))}</h2>
      <div class="detail__sub">${pageSubtitle(page)}${dev ? `<span class="chip chip--run chip--small"><span class="dot dot--live"></span>dev :${dev.port}</span>` : ''}</div>
      <div class="actions">
        ${
          dev
            ? `<button class="btn" data-action="stop" data-job="${dev.id}">${icon('stop')}Stop</button><a class="btn" href="${esc(dev.url)}" target="_blank">${icon('external')}Dev server</a>`
            : `<button class="btn" data-action="start" data-id="${esc(page.id)}" ${isStatic ? 'disabled title="Static page: no dev server"' : ''}>${icon('play')}Start</button>`
        }
        <button class="btn btn--primary" data-action="build" data-id="${esc(page.id)}" ${build ? 'disabled' : ''}>${icon('build')}${build ? 'Building…' : 'Build'}</button>
        ${last?.coreUrl ? `<a class="btn" href="${esc(last.coreUrl)}" target="_blank">${icon('external')}Core</a>` : ''}
        <button class="btn" data-action="fork" data-id="${esc(page.id)}">${icon('fork')}Fork</button>
        ${page.kind === 'sot-copy' ? `<button class="btn" data-action="copy-again" data-id="${esc(page.id)}">${icon('refresh')}Copy again</button>` : ''}
      </div>
    </div>

    <div class="detail__section">
      <span class="label">${build ? 'Building' : dev ? 'Dev server' : 'Last build'}</span>
      ${
        build
          ? `<div class="bar-cell"><div class="progress"><div class="progress__bar" style="width:${Math.round(build.progress * 100)}%"></div></div><span class="mono muted">${Math.round(build.progress * 100)}%</span></div>
             <div class="muted" style="font-size:12.5px;margin-top:6px">${esc(build.stage)}</div>`
          : last
            ? `<dl class="facts">
                <dt>Result</dt><dd>${last.ok ? '<span class="chip chip--run chip--small">Passed</span>' : '<span class="chip chip--fail chip--small">Failed</span>'}</dd>
                <dt>When</dt><dd>${esc(clock(last.at))} <span class="muted">${ago(last.at)}</span></dd>
                <dt>Duration</dt><dd class="mono">${duration(last.durationMs)}</dd>
                <dt>Warnings</dt><dd>${last.warnings ? `<span style="color:var(--warn)">${last.warnings}</span>` : '0'}${last.errors ? ` · <span style="color:var(--fail)">${last.errors} errors</span>` : ''}</dd>
                <dt>Sizes</dt><dd class="mono">${bytes(last.sizes?.js)} js · ${bytes(last.sizes?.css)} css</dd>
                <dt>sot_pages</dt><dd class="mono">${esc(last.sotCommit || '')}</dd>
              </dl>
              ${last.error ? `<div class="callout callout--fail" style="margin-top:10px">${esc(last.error)}</div>` : ''}`
            : '<div class="muted">Not built yet. Build makes dist/ and copies the page to Core.</div>'
      }
      ${dev ? `<div class="muted" style="font-size:12.5px;margin-top:6px">${dev.ready ? 'Serving' : esc(dev.stage)} · started ${ago(dev.startedAt)}</div>` : ''}
      ${
        liveJob || last
          ? `<div style="margin-top:10px"><button class="btn btn--small btn--ghost" data-action="toggle-log" data-id="${esc(page.id)}">${logOpen ? 'Hide' : 'Show'} ${liveJob ? 'live log' : 'build log'}</button></div>
             ${logOpen ? `<pre class="log" ${liveJob ? `data-job-log="${liveJob.id}"` : `data-page-log="${esc(page.id)}"`}>${esc(liveJob ? state.logs[liveJob.id] || '' : state.pageLogs[page.id] ?? 'Loading…')}</pre>` : ''}`
          : ''
      }
    </div>

    ${
      dev?.ready || last?.coreUrl
        ? `<div class="detail__section"><span class="label">Open with an SPWC build</span>
            ${dev?.ready ? spwcLinks('Dev server', dev.url) : ''}
            ${last?.coreUrl ? spwcLinks('Core', last.coreUrl) : ''}
            <div class="faint" style="font-size:12px;margin-top:8px">The page keeps the choice in localStorage. <code>?spwc=stable</code> resets it.</div></div>`
        : ''
    }

    ${traitsSection(page.facts)}

    <div class="detail__section"><span class="label">Source</span>
      <dl class="facts">${source.map(([key, value]) => `<dt>${esc(key)}</dt><dd>${value}</dd>`).join('')}</dl></div>

    <div class="detail__section" data-meta-form="${esc(page.id)}">
      <span class="label">Tags</span>
      <form class="inline-form" style="margin-top:0" data-tags-form="${esc(page.id)}">
        <input class="input" name="tags" value="${esc((meta.tags || []).join(', '))}" placeholder="for example: no-spm, collapsing-plans" spellcheck="false" autocomplete="off" data-editor>
        <button class="btn btn--small">Save</button>
      </form>
      <div class="faint" style="font-size:12px;margin-top:6px">Comma-separated. Tags are filters in the left column.</div>
    </div>

    <div class="detail__section">
      <span class="label">ERB values for this page</span>
      <textarea class="code" rows="6" data-flowrida-text="${esc(page.id)}" data-editor spellcheck="false" placeholder='{ "next_page": "#next", "skip_to": { "subscribe": "#subscribe" } }'>${esc(JSON.stringify(meta.flowrida || {}, null, 2))}</textarea>
      <div class="actions"><button class="btn btn--small" data-action="save-page-flowrida" data-id="${esc(page.id)}">Save ERB values</button>
        <span class="faint" style="font-size:12px;align-self:center">These come before flowrida.json. Build again to apply.</span></div>
    </div>`;
}

function catalogDetail(state, item) {
  const copied = state.pages.find(page => page.kind === 'sot-copy' && page.id === item.id);
  const forks = state.pages.filter(page => page.kind === 'page' && page.meta?.source === `src/brands/${item.id}`);
  return `
    <div class="detail__head">
      <div class="detail__kicker"><span class="label">sot_pages page</span>
        <button class="btn btn--ghost btn--small" data-action="close-detail" title="Close (Esc)">${icon('close')}</button></div>
      <h2 class="detail__title">${esc(item.name)}</h2>
      <div class="detail__sub">${esc(item.brand)} · ${esc(item.pageType)} · last change ${esc(item.lastChanged || 'unknown')}</div>
      <div class="actions">
        ${
          copied
            ? `<button class="btn" data-action="select" data-scope="pages" data-id="${esc(item.id)}" data-tab="pages">Show in Pages</button>
               <button class="btn" data-action="copy-again" data-id="${esc(item.id)}">${icon('refresh')}Copy again</button>`
            : `<button class="btn btn--primary" data-action="copy" data-id="${esc(item.id)}">${icon('copy')}Copy into sandbox</button>`
        }
        <button class="btn btn--ghost" data-action="open" data-target="clone-page" data-id="${esc(item.id)}" title="Open the folder in the clone">${icon('folder')}</button>
      </div>
      ${forks.length ? `<div class="muted" style="font-size:12.5px;margin-top:10px">Your pages from this one: ${forks.map(page => esc(page.name)).join(', ')}</div>` : ''}
    </div>
    ${traitsSection(item.facts)}`;
}

export function render(state) {
  const selected = state.selected;
  if (!selected) return '';
  if (selected.scope === 'catalog') {
    const item = state.catalog.pages.find(page => page.id === selected.id);
    return item ? catalogDetail(state, item) : '';
  }
  const page = state.pages.find(item => item.id === selected.id);
  return page ? pageDetail(state, page) : `<div class="detail__section"><div class="empty"><b>The page is gone</b>${esc(selected.id)} is not in the sandbox.</div></div>`;
}

