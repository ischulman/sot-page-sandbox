// App state, data loading, live events, rendering, and user actions.
import * as builds from './builds.js';
import * as catalogView from './catalog.js';
import * as detail from './detail.js';
import { pageTypeOf } from './facets.js';
import * as pagesView from './pages.js';
import * as rail from './rail.js';
import * as settingsView from './settings.js';
import { api, ask, esc, icon, toast } from './util.js';

const VIEWS = { pages: pagesView, catalog: catalogView, builds, settings: settingsView };
const TABS = [
  ['pages', 'Pages'],
  ['catalog', 'sot_pages'],
  ['builds', 'Builds'],
  ['settings', 'Settings'],
];

const state = {
  pages: [],
  jobs: new Map(),
  clone: null,
  catalog: { status: 'idle', progress: 0, count: 0, pages: [] },
  builds: [],
  settings: null,
  tab: readStore('sandbox-tab') || 'pages',
  selected: null,
  filters: { pages: {}, catalog: {} },
  search: { pages: '', catalog: '' },
  catalogLimit: 150,
  logs: {},
  pageLogs: {},
  openLog: {},
  live: false,
};

// ---------- storage (per-viewer conveniences only) ----------

function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage is not available */
  }
}

// ---------- look (theme, text size, font) ----------

// look.js applies the look. The box is outside #bar, because draw() replaces
// the bar on each update and that would close an open box.
// The box: a head, the text setting (5 sizes and the font), then the theme
// list in groups. The box stays open while you try themes. Only the theme
// list scrolls, so the text setting stays in view in a low window.
const systemDark = matchMedia('(prefers-color-scheme: dark)');

function renderLook() {
  const { THEMES, STEPS, FONTS } = window.sandboxLook;
  const options = FONTS.map(font => font.group)
    .filter((group, i, all) => all.indexOf(group) === i)
    .map(group => {
      const items = FONTS.filter(font => font.group === group)
        .map(font => `<option value="${font.id}">${esc(font.name)}</option>`)
        .join('');
      return group ? `<optgroup label="${group}">${items}</optgroup>` : items;
    })
    .join('');
  // A sample has the colors of its theme: themes.css matches [data-theme] on any element.
  const sample = id => `<span class="look__sample" data-theme="${id}" aria-hidden="true"><i></i><i></i><i></i></span>`;
  const themes = THEMES.map(
    ([id, name, group], i) =>
      `${group !== THEMES[i - 1]?.[2] ? `<span class="look__group">${group}</span>` : ''}
      <button type="button" class="look__theme" data-look-theme="${id}" aria-pressed="false"
        ${id === 'system' ? 'title="Light or Dark, as the computer is set"' : ''}>${sample(id)}<span class="look__name">${esc(name)}</span></button>`,
  ).join('');
  document.querySelector('#look').innerHTML = `
    <div class="look__head"><span class="look__label">Look</span><span class="muted">Close with <kbd>Esc</kbd></span></div>
    <div class="look__text">
      <div class="look__row"><span class="look__label">Text size</span>
        <span class="look__sizes" role="group" aria-label="Text size">${STEPS.map(step => `<button type="button" data-look-size="${step}" aria-pressed="false">${step}%</button>`).join('')}</span></div>
      <label class="look__row"><span class="look__label">Font</span><select class="select" data-look="font">${options}</select></label>
    </div>
    <div class="look__themes" role="group" aria-label="Theme"><span class="look__label">Theme</span><div class="look__list">${themes}</div></div>`;
  updateLook();
}

// Marks the choices in the box. It does not rebuild the box, so the focus stays.
function updateLook() {
  const box = document.querySelector('#look');
  const now = window.sandboxLook.get();
  for (const button of box.querySelectorAll('[data-look-theme]')) button.setAttribute('aria-pressed', String(button.dataset.lookTheme === now.theme));
  for (const button of box.querySelectorAll('[data-look-size]')) button.setAttribute('aria-pressed', String(Number(button.dataset.lookSize) === now.size));
  box.querySelector('[data-look-theme="system"] .look__sample').dataset.theme = systemDark.matches ? 'dark' : 'light';
  box.querySelector('[data-look="font"]').value = now.font;
}

function setLook(change) {
  window.sandboxLook.set(change);
  updateLook();
}

// An arrow key on a theme goes to the theme above, below, before or after it.
// Home and End go to the first and the last theme. The theme shows at once.
function lookArrow(event) {
  const from = event.target.closest('[data-look-theme]');
  const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!from || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !keys.includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  const rows = [...event.currentTarget.querySelectorAll('[data-look-theme]')].map(el => ({ el, box: el.getBoundingClientRect() }));
  const at = rows.findIndex(row => row.el === from);
  const me = rows[at].box;
  // The nearest line of themes in that direction, then the theme whose left edge is nearest.
  const line = down =>
    rows
      .filter(row => (down ? row.box.top > me.top + 2 : row.box.top < me.top - 2))
      .sort((a, b) => (down ? a.box.top - b.box.top : b.box.top - a.box.top) || Math.abs(a.box.left - me.left) - Math.abs(b.box.left - me.left))[0];
  const next = { ArrowLeft: rows[at - 1], ArrowRight: rows[at + 1], Home: rows[0], End: rows.at(-1), ArrowUp: line(false), ArrowDown: line(true) }[event.key]?.el;
  if (!next) return;
  setLook({ theme: next.dataset.lookTheme });
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest' });
}

renderLook();
const lookBox = document.querySelector('#look');
lookBox.querySelector('.look__list').addEventListener('keydown', lookArrow);
lookBox.addEventListener('click', event => {
  const button = event.target.closest('[data-look-theme], [data-look-size]');
  if (button) setLook(button.dataset.lookTheme ? { theme: button.dataset.lookTheme } : { size: button.dataset.lookSize });
});
// The list is longer than a low window: it opens at the theme of the choice.
lookBox.addEventListener('toggle', event => {
  if (event.newState === 'open') lookBox.querySelector('.look__theme[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
});
systemDark.addEventListener('change', updateLook);

// ---------- rendering ----------

let frame = null;
let shellFor = null;
const render = () => (frame ??= requestAnimationFrame(draw));

function draw() {
  frame = null;
  document.querySelector('#bar').innerHTML = renderBar();
  document.querySelector('#rail').innerHTML = rail.render(state);
  document.querySelector('#tabs').innerHTML = renderTabs();

  const view = VIEWS[state.tab];
  const viewEl = document.querySelector('#view');
  const shellKey = `${state.tab}:${state.tab === 'settings' ? Boolean(state.settings) : ''}`;
  if (shellFor !== shellKey && !viewEl.querySelector('[data-dirty]')) {
    viewEl.innerHTML = view.shell(state);
    shellFor = shellKey;
  }
  const html = view.body(state);
  const bodyEl = viewEl.querySelector('#view-body');
  if (html != null && bodyEl) bodyEl.innerHTML = html;

  const detailEl = document.querySelector('#detail');
  document.querySelector('.columns').classList.toggle('no-detail', !state.selected);
  const editing = detailEl.querySelector('[data-dirty]') || (detailEl.contains(document.activeElement) && document.activeElement.matches('[data-editor], [data-spwc-form] input'));
  fetchMissingPageLog();
  if (!editing) {
    const scroll = detailEl.scrollTop;
    detailEl.innerHTML = detail.render(state);
    detailEl.scrollTop = scroll;
    detailEl.querySelectorAll('pre.log').forEach(pre => (pre.scrollTop = pre.scrollHeight));
  }
}

// An open build log of the selected page loads on demand, also after a build ends
const loadingLogs = new Set();
function fetchMissingPageLog() {
  const id = state.selected?.scope === 'pages' ? state.selected.id : null;
  if (!id || !state.openLog[id] || state.pageLogs[id] !== undefined || loadingLogs.has(id)) return;
  const { build, dev } = pagesView.pageJobs(state, id);
  if (build || dev) return;
  loadingLogs.add(id);
  api(`log?page=${encodeURIComponent(id)}`)
    .then(data => (state.pageLogs[id] = data.text || '(no log)'))
    .catch(error => (state.pageLogs[id] = `Could not load the log: ${error.message}`))
    .finally(() => (loadingLogs.delete(id), render()));
}

function renderBar() {
  const clone = state.clone;
  const running = [...state.jobs.values()].filter(job => job.status === 'running').length;
  return `
    <span class="bar__mark">${icon('logo')}</span>
    <span class="bar__title">sot-page-sandbox</span>
    <span class="bar__sep"></span>
    ${
      clone?.ok
        ? `<span class="chip" title="${esc(clone.path)}">sot_pages <span class="mono">${esc(clone.branch)} @ ${esc(clone.commit)}</span>
            ${clone.behind ? `<span style="color:var(--warn)">· ${clone.behind} behind</span>` : '<span class="muted">· up to date</span>'}</span>`
        : `<span class="chip chip--fail">sot_pages clone not found</span>`
    }
    <span class="bar__spacer"></span>
    ${running ? `<span class="chip chip--accent"><span class="dot dot--accent"></span>${running} running</span>` : ''}
    <span class="chip" title="${state.live ? 'Live updates are on' : 'Reconnecting to the server'}"><span class="dot ${state.live ? 'dot--live' : 'dot--fail'}"></span>${state.live ? 'Live' : 'Offline'}</span>
    <button class="select" popovertarget="look" title="Theme, text size and font">Theme</button>`;
}

function renderTabs() {
  const counts = {
    pages: state.pages.length,
    catalog: state.catalog.status === 'ready' ? state.catalog.count : state.catalog.status === 'loading' ? `${Math.round(state.catalog.progress * 100)}%` : '',
    builds: state.builds.length || '',
    settings: '',
  };
  return TABS.map(
    ([key, label], index) =>
      `<button class="tab ${state.tab === key ? 'is-on' : ''}" data-action="tab" data-tab="${key}" title="${label} (${index + 1})">${label} <span class="faint">${counts[key]}</span></button>`,
  ).join('');
}

// ---------- data ----------

async function loadState() {
  const data = await api('state');
  state.pages = data.pages;
  state.clone = data.clone;
  state.jobs = new Map(data.jobs.map(job => [job.id, job]));
  Object.assign(state.catalog, data.catalog);
  render();
  loadBuilds();
  if (data.catalog.status === 'ready') loadCatalog();
}

async function loadPages() {
  state.pages = (await api('pages')).pages;
  render();
}

async function loadBuilds() {
  state.builds = (await api('builds')).builds;
  render();
}

async function loadCatalog() {
  const data = await api('catalog');
  Object.assign(state.catalog, data);
  render();
}

async function loadSettings() {
  state.settings = await api('settings');
  render();
}

const debounce = (fn, ms) => {
  let timer = null;
  return () => (clearTimeout(timer), (timer = setTimeout(fn, ms)));
};
const reloadPages = debounce(loadPages, 200);

function connect() {
  const events = new EventSource('/api/events');
  events.onopen = () => ((state.live = true), render());
  events.onerror = () => ((state.live = false), render());
  events.addEventListener('hello', () => loadState().catch(error => toast(error.message, 'fail')));
  events.addEventListener('pages', reloadPages);
  events.addEventListener('builds', () => loadBuilds());
  events.addEventListener('clone', async () => {
    state.clone = await api('clone');
    if (state.tab === 'settings') loadSettings();
    render();
  });
  events.addEventListener('catalog', event => {
    const summary = JSON.parse(event.data);
    const wasReady = state.catalog.status === 'ready' && state.catalog.pages.length;
    Object.assign(state.catalog, summary);
    if (summary.status === 'ready' && (!wasReady || summary.count !== state.catalog.pages.length)) loadCatalog();
    if (summary.status !== 'ready') state.catalog.pages = [];
    render();
  });
  events.addEventListener('job', event => {
    const job = JSON.parse(event.data);
    const before = state.jobs.get(job.id);
    state.jobs.set(job.id, job);
    if (before?.status === 'running' && job.status !== 'running') {
      delete state.pageLogs[job.page];
      loadPages();
      const name = job.page.split('/').pop();
      if (job.type === 'build') toast(job.status === 'ok' ? `Built ${name}` : `Build of ${name} failed. Open its log.`, job.status === 'ok' ? '' : 'fail');
      if (job.type === 'start' && job.status === 'failed') toast(`The dev server of ${name} stopped with an error`, 'fail');
    }
    render();
  });
  events.addEventListener('log', event => {
    const { jobId, text } = JSON.parse(event.data);
    state.logs[jobId] = ((state.logs[jobId] || '') + text).slice(-200000);
    const pre = document.querySelector(`pre[data-job-log="${jobId}"]`);
    if (pre) {
      const atBottom = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40;
      pre.append(text);
      if (atBottom) pre.scrollTop = pre.scrollHeight;
    }
  });
}

// ---------- actions ----------

const findPage = id => state.pages.find(page => page.id === id);

function select(scope, id) {
  state.selected = id ? { scope, id } : null;
  render();
}

async function run(promise, success) {
  try {
    const result = await promise;
    if (result?.ok === false) {
      toast(result.output || 'The command failed', 'fail');
      return null;
    }
    if (success) toast(typeof success === 'function' ? success(result) : success);
    return result;
  } catch (error) {
    toast(error.message, 'fail');
    return null;
  }
}

function forkName(page) {
  const base = page.kind === 'sot-copy' ? `${pageTypeOf(page)}-${page.name}` : `${page.name}-copy`;
  return base
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const actions = {
  tab: el => {
    state.tab = el.dataset.tab;
    writeStore('sandbox-tab', state.tab);
    if (state.tab === 'settings') loadSettings();
    if (state.tab === 'builds') loadBuilds();
    if (state.tab === 'catalog' && state.catalog.status !== 'ready') api('catalog').then(data => Object.assign(state.catalog, data), () => {});
    render();
  },
  select: el => {
    if (el.dataset.tab && el.dataset.tab !== state.tab) actions.tab(el);
    select(el.dataset.scope, el.dataset.id);
  },
  'close-detail': () => select(null),
  facet: el => {
    const { scope, group, value } = el.dataset;
    const values = state.filters[scope][group] || [];
    state.filters[scope][group] = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
    state.catalogLimit = 150;
    render();
  },
  'clear-filters': el => {
    state.filters[el.dataset.scope] = {};
    render();
  },
  more: () => {
    state.catalogLimit += 150;
    render();
  },
  start: el => run(api('start', { page: el.dataset.id })),
  build: el => run(api('build', { page: el.dataset.id })),
  stop: el => run(api('stop', { jobId: Number(el.dataset.job) })),
  copy: async el => {
    const result = await run(api('copy', { page: el.dataset.id }), `Copied ${el.dataset.id}`);
    if (result) loadPages();
  },
  'copy-again': async el => {
    const id = el.dataset.id;
    const confirmed = await ask({
      title: `Copy ${id.split('/').pop()} again?`,
      text: `This replaces sot-copies/${id} with the current version in the clone.\nLocal edits to the copy are lost. Its tags and ERB values stay.`,
      confirm: 'Copy again',
      danger: true,
    });
    if (confirmed) await run(api('copy', { page: id, force: true }), `Copied ${id} again`);
  },
  fork: async el => {
    const page = findPage(el.dataset.id);
    const name = await ask({
      title: `Fork ${page.name}`,
      text: `Makes your own page in pages/${page.brand}/<name>/. Copy page never changes it.`,
      input: { value: forkName(page), placeholder: 'page-with-downsell', pattern: '[a-z0-9][a-z0-9\\-]*', help: 'Lowercase letters, digits and hyphens. Builds go to temp/<name>/ in Core.' },
      confirm: 'Fork',
    });
    if (!name) return;
    const result = await run(api('fork', { source: page.id, name }), `Forked to pages/${page.brand}/${name}`);
    if (result) {
      await loadPages();
      if (state.tab !== 'pages') actions.tab({ dataset: { tab: 'pages' } });
      select('pages', `${page.brand}/${name}`);
    }
  },
  delete: async el => {
    const page = findPage(el.dataset.id);
    const folder = page.kind === 'page' ? 'pages' : 'sot-copies';
    const warning = page.kind === 'page' ? '\n\ngit does not keep pages/. You cannot restore this page.' : '';
    const again = page.kind === 'sot-copy' ? '\nYou can copy it again from the sot_pages tab.' : '';
    const confirmed = await ask({
      title: `Delete ${page.name}?`,
      text: `Deletes ${folder}/${page.id}, its build output, and its Core copy (only when the sandbox made it).${again}${warning}`,
      confirm: 'Delete',
      danger: true,
    });
    if (!confirmed) return;
    const result = await run(api('delete', { page: page.id }), `Deleted ${page.name}`);
    if (result) {
      select(null);
      loadPages();
    }
  },
  open: el => run(api('open', { page: el.dataset.id, target: el.dataset.target })),
  'toggle-log': async el => {
    const id = el.dataset.id;
    state.openLog[id] = !state.openLog[id];
    render();
    const { build, dev } = pagesView.pageJobs(state, id);
    const job = build || dev;
    if (state.openLog[id] && job && state.logs[job.id] === undefined) {
      state.logs[job.id] = (await api(`job-log?id=${job.id}`)).text;
      render();
    }
  },
  'save-page-flowrida': async el => {
    const textarea = document.querySelector(`[data-flowrida-text="${CSS.escape(el.dataset.id)}"]`);
    let flowrida;
    try {
      flowrida = JSON.parse(textarea.value || '{}');
    } catch (error) {
      return toast(`The ERB values are not valid JSON: ${error.message}`, 'fail');
    }
    if (await run(api('meta', { page: el.dataset.id, flowrida }), 'Saved the ERB values. Build again to apply them.')) {
      textarea.removeAttribute('data-dirty');
      loadPages();
    }
  },
  'save-env': async () => {
    const textarea = document.querySelector('#env-text');
    if (await run(api('settings/env', { text: textarea.value }), 'Saved .env')) {
      textarea.removeAttribute('data-dirty');
      await loadSettings();
      state.clone = await api('clone');
      render();
    }
  },
  'save-flowrida': async () => {
    const textarea = document.querySelector('#flowrida-text');
    if (await run(api('settings/flowrida', { text: textarea.value }), 'Saved flowrida.json')) textarea.removeAttribute('data-dirty');
  },
  'fetch-clone': async () => {
    const clone = await run(api('clone/fetch', {}), 'Fetched the clone remote');
    if (clone) {
      state.clone = clone;
      render();
    }
  },
};

// ---------- events ----------

document.addEventListener('click', event => {
  if (event.target.closest('a[href]')) return;
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  event.preventDefault();
  actions[el.dataset.action]?.(el);
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.matches('[data-search]')) {
    state.search[target.dataset.search] = target.value;
    state.catalogLimit = 150;
    render();
  }
  if (target.matches('[data-editor]')) target.setAttribute('data-dirty', '');
});

document.addEventListener('change', event => {
  if (event.target.matches('[data-look]')) window.sandboxLook.set({ [event.target.dataset.look]: event.target.value });
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.matches('[data-spwc-form]')) {
    event.preventDefault();
    const tag = form.tag.value.trim();
    if (tag) window.open(`${form.dataset.base}?spwc=${encodeURIComponent(tag)}`, '_blank');
  }
  if (form.matches('[data-tags-form]')) {
    event.preventDefault();
    const tags = form.tags.value.split(',').map(tag => tag.trim()).filter(Boolean);
    if (await run(api('meta', { page: form.dataset.tagsForm, tags }), 'Saved the tags')) {
      form.tags.removeAttribute('data-dirty');
      form.tags.blur();
      loadPages();
    }
  }
});

document.addEventListener('keydown', event => {
  const typing = event.target.closest('input, textarea, select, [contenteditable]');
  if (event.key === 'Escape') {
    if (typing) return event.target.blur();
    if (!document.querySelector('dialog[open]')) select(null);
    return;
  }
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === '/') {
    const search = document.querySelector('[data-search]');
    if (search) {
      event.preventDefault();
      search.focus();
      search.select();
    }
  } else if (/^[1-4]$/.test(event.key)) {
    actions.tab({ dataset: { tab: TABS[Number(event.key) - 1][0] } });
  } else if (event.key === 'j' || event.key === 'k' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const rows = [...document.querySelectorAll('#view-body [data-action="select"]')];
    if (!rows.length) return;
    event.preventDefault();
    const index = rows.findIndex(row => row.dataset.id === state.selected?.id && row.dataset.scope === state.selected?.scope);
    const next = rows[Math.max(0, Math.min(rows.length - 1, index + (event.key === 'j' || event.key === 'ArrowDown' ? 1 : -1)))];
    select(next.dataset.scope, next.dataset.id);
    requestAnimationFrame(() => document.querySelector('#view-body .is-selected')?.scrollIntoView({ block: 'nearest' }));
  } else if ((event.key === 'b' || event.key === 's') && state.selected?.scope === 'pages') {
    const page = findPage(state.selected.id);
    if (!page) return;
    const { build, dev } = pagesView.pageJobs(state, page.id);
    if (event.key === 'b' && !build) actions.build({ dataset: { id: page.id } });
    if (event.key === 's') dev ? actions.stop({ dataset: { job: dev.id } }) : page.facts.variant !== 'static' && actions.start({ dataset: { id: page.id } });
  }
});

if (state.tab === 'settings') loadSettings();
connect();
