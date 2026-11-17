// Builds tab: jobs that run now, and the build history (dist/.builds/history.jsonl).
import { ago, bytes, clock, duration, esc, icon } from './util.js';

export const shell = () => `<div id="view-body"></div>`;

const TYPE_LABEL = { build: 'Build', start: 'Dev server' };

export function body(state) {
  const running = [...state.jobs.values()].filter(job => job.status === 'running').sort((a, b) => b.startedAt - a.startedAt);
  const ended = [...state.jobs.values()].filter(job => job.status !== 'running' && job.type === 'start').sort((a, b) => b.endedAt - a.endedAt).slice(0, 5);

  const runningCard = `
    <div class="card">
      <div class="card__head"><span class="card__title">Running now</span><span class="count">${running.length}</span></div>
      <div class="card__body">${
        running.length
          ? running
              .map(
                job => `
            <div class="row" style="margin:0 -18px" data-action="select" data-scope="pages" data-id="${esc(job.page)}">
              <span class="dot ${job.type === 'start' ? 'dot--live' : 'dot--accent'}"></span>
              <div class="row__title"><span class="row__name">${esc(job.page.split('/').pop())}</span><span class="row__sub">${TYPE_LABEL[job.type]} · started ${ago(job.startedAt)}${job.port ? ` · :${job.port}` : ''}</span></div>
              <div class="row__side"><button class="btn btn--small" data-action="stop" data-job="${job.id}">${icon('stop')}Stop</button></div>
              <div class="row__chips" style="display:block">${
                job.type === 'build'
                  ? `<div class="bar-cell"><div class="progress"><div class="progress__bar" style="width:${Math.round(job.progress * 100)}%"></div></div><span class="muted mono">${Math.round(job.progress * 100)}% · ${esc(job.stage)}</span></div>`
                  : `<span class="muted">${job.ready ? `Serving <a href="${esc(job.url)}" target="_blank">${esc(job.url)}</a>` : esc(job.stage)}</span>`
              }</div>
            </div>`,
              )
              .join('')
          : '<div class="muted">No build or dev server runs now.</div>'
      }${
        ended.length
          ? `<div class="label" style="margin:14px 0 6px">Dev servers this session</div>${ended
              .map(job => `<div class="muted" style="font-size:12.5px">${esc(job.page)} · ${esc(job.status)} ${ago(job.endedAt)}</div>`)
              .join('')}`
          : ''
      }</div>
    </div>`;

  const builds = state.builds;
  const longest = Math.max(1, ...builds.map(build => build.durationMs || 0));
  const pageIds = new Set(state.pages.map(page => page.id));

  const historyCard = `
    <div class="card list">
      <div class="card__head" style="padding-bottom:12px"><span class="card__title">Build history</span><span class="count">${builds.length}</span>
        <span class="muted" style="margin-left:auto;font-size:12.5px">Builds from the UI and from the terminal</span></div>
      ${
        builds.length
          ? `<table class="table">
          <thead><tr><th>When</th><th>Page</th><th>Result</th><th>Duration</th><th class="num">Warnings</th><th class="num">JS</th><th class="num">CSS</th><th>sot_pages</th></tr></thead>
          <tbody>${builds
            .map(build => {
              const exists = pageIds.has(build.page);
              const selected = state.selected?.scope === 'pages' && state.selected.id === build.page;
              return `<tr class="${selected ? 'is-selected' : ''}" ${exists ? `data-action="select" data-scope="pages" data-id="${esc(build.page)}"` : 'style="cursor:default"'}>
                <td class="mono" title="${esc(build.at)}">${esc(clock(build.at))}</td>
                <td><span style="font-weight:500;color:var(--title)">${esc(build.page.split('/').pop())}</span> <span class="muted">${esc(build.page.split('/').slice(0, -1).join(' · '))}</span>${exists ? '' : ' <span class="chip chip--small chip--plain">deleted</span>'}</td>
                <td>${build.ok ? '<span class="chip chip--run chip--small">Passed</span>' : `<span class="chip chip--fail chip--small" title="${esc(build.error)}">Failed</span>`}</td>
                <td><div class="bar-cell"><div class="progress progress--run"><div class="progress__bar" style="width:${Math.round(((build.durationMs || 0) / longest) * 100)}%"></div></div><span class="mono muted">${duration(build.durationMs)}</span></div></td>
                <td class="num">${build.warnings ? `<span style="color:var(--warn)">${build.warnings}</span>` : '0'}${build.errors ? ` / <span style="color:var(--fail)">${build.errors} err</span>` : ''}</td>
                <td class="num mono">${bytes(build.sizes?.js)}</td>
                <td class="num mono">${bytes(build.sizes?.css)}</td>
                <td class="mono muted">${esc(build.sotCommit || '')}</td>
              </tr>`;
            })
            .join('')}</tbody></table>`
          : '<div class="empty"><b>No build yet</b>Build a page from the Pages tab, or run <code>pnpm build &lt;page&gt;</code>.</div>'
      }
    </div>`;

  return runningCard + historyCard;
}
