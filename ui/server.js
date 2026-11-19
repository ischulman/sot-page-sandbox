// Local UI server for the sandbox. It has no dependencies.
//
//   pnpm ui            http://localhost:4500 (UI_PORT in .env changes it)
//
// The server runs the same CLI scripts as the terminal (scripts/*.js), so the
// UI and the terminal act the same. It listens on 127.0.0.1 only. Requests
// that change something must send the header "x-sandbox: 1", which a page of
// another site cannot send without a CORS preflight that this server refuses.
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const util = require('util');
const { spawn, execFile } = require('child_process');
const { pageFacts, FACTS_VERSION } = require('../scripts/page-facts');

const ROOT = path.resolve(__dirname, '..');
const APP_DIR = path.join(__dirname, 'app');
const BUILDS_DIR = path.join(ROOT, 'dist/.builds');
const CATALOG_CACHE = path.join(ROOT, 'dist/.catalog.json');
const FOLDERS = { 'sot-copy': 'sot-copies', page: 'pages' };
const SEGMENT = /^[A-Za-z0-9][\w.-]*$/;

// ---------- environment ----------

function readEnv() {
  const file = path.join(ROOT, '.env');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const values = util.parseEnv(text);
  const expand = value => (value ? value.replace(/^~(?=\/|$)/, os.homedir()) : value);

  return {
    text,
    sot: expand(values.SOT_PAGES_PATH),
    coreTempPath: expand(values.CORE_TEMP_PATH),
    coreTempUrl: values.CORE_TEMP_URL || '',
    spwcLocalUrl: values.SPWC_LOCAL_URL || '',
    spwcStagingBase: values.SPWC_STAGING_BASE || '',
    port: Number(process.env.PORT || values.PORT || 8123),
    uiPort: Number(process.env.UI_PORT || values.UI_PORT || 4500),
    editor: values.EDITOR_CMD || 'code',
  };
}

const isSotClone = dir => Boolean(dir) && fs.existsSync(path.join(dir, 'config/webpack/webpack.common.js'));

function git(args, cwd) {
  return new Promise(resolve => {
    execFile('git', ['-C', cwd, ...args], { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => resolve(error ? null : stdout.trim()));
  });
}

// ---------- pages in the sandbox ----------

// "BeenVerified/page-with-downsell" -> page, "BeenVerified/Subscribe/SWIFT-1309" -> sot copy
function parsePage(id) {
  const parts = String(id || '').split('/');
  if ((parts.length !== 2 && parts.length !== 3) || !parts.every(part => SEGMENT.test(part))) return null;
  const kind = parts.length === 3 ? 'sot-copy' : 'page';
  return { id, kind, brand: parts[0], dir: path.join(ROOT, FOLDERS[kind], id), distDir: path.join(ROOT, 'dist', FOLDERS[kind], id) };
}

function listDirs(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name) : [];
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function sandboxPageIds() {
  const ids = [];
  const pagesRoot = path.join(ROOT, 'pages');
  const copiesRoot = path.join(ROOT, 'sot-copies');
  for (const brand of listDirs(pagesRoot)) for (const name of listDirs(path.join(pagesRoot, brand))) ids.push(`${brand}/${name}`);
  for (const brand of listDirs(copiesRoot))
    for (const type of listDirs(path.join(copiesRoot, brand)))
      for (const ticket of listDirs(path.join(copiesRoot, brand, type))) ids.push(`${brand}/${type}/${ticket}`);
  return ids.filter(id => fs.existsSync(path.join(parsePage(id).dir, 'index.html')));
}

const buildRecordBase = page => path.join(BUILDS_DIR, FOLDERS[page.kind], page.id);

async function listPages() {
  return sandboxPageIds().map(id => {
    const page = parsePage(id);
    const meta = readJson(path.join(page.dir, '.sandbox.json'), {});
    let facts;
    try {
      facts = pageFacts(page.dir);
    } catch (error) {
      facts = { error: error.message };
    }

    return {
      id,
      kind: page.kind,
      brand: page.brand,
      pageType: page.kind === 'sot-copy' ? id.split('/')[1] : null,
      name: id.split('/').pop(),
      meta,
      facts,
      lastBuild: readJson(`${buildRecordBase(page)}.json`),
      dev: devServerFor(id),
    };
  });
}

// ---------- the sot_pages catalog ----------

const catalog = { status: 'idle', head: null, pages: [], progress: 0, error: null };

async function loadCatalog() {
  const env = readEnv();
  if (!isSotClone(env.sot)) {
    Object.assign(catalog, { status: 'error', error: `SOT_PAGES_PATH is not a sot_pages clone: ${env.sot}` });
    return broadcast('catalog', catalogSummary());
  }

  const head = await git(['rev-parse', 'HEAD'], env.sot);
  if (catalog.status === 'loading' || (catalog.status === 'ready' && catalog.head === head)) return;

  const cached = readJson(CATALOG_CACHE);
  if (cached?.head === head && cached.sot === env.sot && cached.factsVersion === FACTS_VERSION) {
    Object.assign(catalog, { status: 'ready', head, pages: cached.pages, progress: 1, error: null });
    return broadcast('catalog', catalogSummary());
  }

  Object.assign(catalog, { status: 'loading', head, pages: [], progress: 0, error: null });
  broadcast('catalog', catalogSummary());

  const brandsRoot = path.join(env.sot, 'src/brands');
  const ids = [];
  for (const brand of listDirs(brandsRoot))
    for (const type of listDirs(path.join(brandsRoot, brand))) {
      if (type === 'node_modules') continue;
      for (const ticket of listDirs(path.join(brandsRoot, brand, type)))
        if (fs.existsSync(path.join(brandsRoot, brand, type, ticket, 'index.html'))) ids.push(`${brand}/${type}/${ticket}`);
    }

  const lastChanged = lastChangedDates(env.sot);
  const pages = [];
  for (let index = 0; index < ids.length; index += 1) {
    const id = ids[index];
    try {
      pages.push({ id, brand: id.split('/')[0], pageType: id.split('/')[1], name: id.split('/')[2], facts: pageFacts(path.join(brandsRoot, id)) });
    } catch (error) {
      pages.push({ id, brand: id.split('/')[0], pageType: id.split('/')[1], name: id.split('/')[2], facts: { error: error.message } });
    }
    if (index % 25 === 0) {
      catalog.progress = (index / ids.length) * 0.5;
      broadcast('catalog', catalogSummary());
      await new Promise(resolve => setImmediate(resolve));
    }
  }

  const dates = await lastChanged;
  for (const item of pages) item.lastChanged = dates.get(item.id) || null;

  Object.assign(catalog, { status: 'ready', pages, progress: 1 });
  fs.mkdirSync(path.dirname(CATALOG_CACHE), { recursive: true });
  fs.writeFileSync(CATALOG_CACHE, JSON.stringify({ head, sot: env.sot, factsVersion: FACTS_VERSION, pages }));
  broadcast('catalog', catalogSummary());
}

// One pass over the history: the first date seen for a page is its last change
function lastChangedDates(sot) {
  return new Promise(resolve => {
    const dates = new Map();
    const child = spawn('git', ['-C', sot, 'log', '--format=%x00%cs', '--name-only', '--', 'src/brands']);
    let date = null;
    let rest = '';
    child.stdout.on('data', chunk => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (line.startsWith('\0')) date = line.slice(1);
        else if (line.startsWith('src/brands/')) {
          const key = line.split('/').slice(2, 5).join('/');
          if (!dates.has(key)) dates.set(key, date);
        }
      }
      catalog.progress = Math.min(0.99, 0.5 + dates.size / 40000);
    });
    child.on('close', () => resolve(dates));
    child.on('error', () => resolve(dates));
  });
}

function catalogSummary() {
  return { status: catalog.status, progress: catalog.progress, error: catalog.error, count: catalog.pages.length };
}

// ---------- the sot_pages clone ----------

async function cloneStatus() {
  const env = readEnv();
  if (!isSotClone(env.sot)) return { ok: false, path: env.sot, error: 'Not a sot_pages clone' };

  const [branch, head, upstream, counts, dirty] = await Promise.all([
    git(['branch', '--show-current'], env.sot),
    git(['log', '-1', '--format=%h%x00%cs%x00%s'], env.sot),
    git(['rev-parse', '--abbrev-ref', '@{u}'], env.sot),
    git(['rev-list', '--left-right', '--count', 'HEAD...@{u}'], env.sot),
    git(['status', '--porcelain'], env.sot),
  ]);
  const [ahead, behind] = (counts || '0 0').split(/\s+/).map(Number);
  const [commit, date, subject] = (head || '').split('\0');
  const nvmrc = fs.existsSync(path.join(env.sot, '.nvmrc')) ? fs.readFileSync(path.join(env.sot, '.nvmrc'), 'utf8').trim() : null;

  return {
    ok: true,
    path: env.sot,
    branch,
    commit,
    date,
    subject,
    upstream,
    ahead,
    behind,
    dirty: dirty ? dirty.split('\n').length : 0,
    node: { wanted: nvmrc, running: process.version },
    installed: fs.existsSync(path.join(env.sot, 'node_modules')),
  };
}

// ---------- jobs: builds, dev servers ----------

const jobs = new Map();
let nextJobId = 1;

function jobSummary(job) {
  const { child, log, ...rest } = job;
  return rest;
}

function devServerFor(pageId) {
  const job = [...jobs.values()].find(item => item.type === 'start' && item.page === pageId && item.status === 'running');
  return job ? { jobId: job.id, port: job.port, url: job.url, ready: job.ready } : null;
}

function portIsFree(port) {
  return new Promise(resolve => {
    const probe = net.createServer().once('error', () => resolve(false));
    probe.listen(port, '0.0.0.0', () => probe.close(() => resolve(true)));
  });
}

async function freePort(base) {
  const taken = new Set([...jobs.values()].filter(job => job.status === 'running').map(job => job.port));
  for (let port = base; port < base + 50; port += 1) if (!taken.has(port) && (await portIsFree(port))) return port;
  throw new Error(`No free port from ${base} to ${base + 49}`);
}

async function startJob(type, pageId) {
  const page = parsePage(pageId);
  if (!page || !fs.existsSync(page.dir)) throw new Error(`No page ${pageId}`);
  const busy = [...jobs.values()].find(job => job.page === pageId && job.type === type && job.status === 'running');
  if (busy) throw new Error(`${type === 'start' ? 'A dev server' : 'A build'} for ${pageId} is already running`);

  const env = readEnv();
  const job = { id: nextJobId++, type, page: pageId, status: 'running', startedAt: Date.now(), progress: 0, stage: 'Starting', log: [] };
  const childEnv = { ...process.env, SANDBOX_PROGRESS: '1', FORCE_COLOR: '0' };

  if (type === 'start') {
    job.port = await freePort(env.port);
    job.url = `http://localhost:${job.port}/`;
    childEnv.PORT = String(job.port);
  }

  job.child = spawn(process.execPath, [path.join(ROOT, 'scripts/run.js'), type, pageId], { cwd: ROOT, env: childEnv, detached: true });
  jobs.set(job.id, job);

  const onOutput = chunk => {
    // eslint-disable-next-line no-control-regex
    const text = String(chunk).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
    job.log.push(text);
    if (job.log.length > 4000) job.log.splice(0, job.log.length - 4000);

    const progress = [...text.matchAll(/(\d{1,3})% ([^\n]*)/g)].pop();
    if (progress) {
      job.progress = Math.min(1, Number(progress[1]) / 100);
      job.stage = progress[2].replace(/\s+/g, ' ').trim().slice(0, 80) || job.stage;
    }
    if (/compiled (successfully|with)/.test(text)) {
      job.progress = 1;
      job.stage = type === 'start' ? 'Serving' : 'PurgeCSS and copy to Core';
      if (type === 'start') job.ready = true;
    }
    if (/PurgeCSS:/.test(text)) job.stage = 'Copy to Core';
    queueLog(job.id, text);
    throttledJobUpdate(job);
  };
  job.child.stdout.on('data', onOutput);
  job.child.stderr.on('data', onOutput);

  job.child.on('close', code => {
    job.endedAt = Date.now();
    job.status = job.stopping ? 'stopped' : code === 0 ? 'ok' : 'failed';
    job.stage = { ok: 'Done', failed: 'Failed', stopped: 'Stopped' }[job.status];
    broadcast('job', jobSummary(job));
    broadcast('pages', {});
    if (type === 'build') broadcast('builds', {});
  });

  broadcast('job', jobSummary(job));
  broadcast('pages', {});
  return jobSummary(job);
}

function stopJob(jobId) {
  const job = jobs.get(Number(jobId));
  if (!job || job.status !== 'running') throw new Error('That job is not running');
  job.stopping = true;
  try {
    process.kill(-job.child.pid, 'SIGTERM');
  } catch {
    job.child.kill('SIGTERM');
  }
  return jobSummary(job);
}

function stopAllJobs() {
  for (const job of jobs.values()) {
    if (job.status !== 'running') continue;
    try {
      process.kill(-job.child.pid, 'SIGTERM');
    } catch {
      /* the process is gone */
    }
  }
}

// ---------- CLI actions ----------

function runScript(script, args) {
  return new Promise(resolve => {
    execFile(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT }, (error, stdout, stderr) => {
      resolve({ ok: !error, output: `${stdout}${stderr}`.trim() });
    });
  });
}

function deletePage(pageId) {
  const page = parsePage(pageId);
  if (!page || !fs.existsSync(page.dir)) throw new Error(`No page ${pageId}`);
  if (devServerFor(pageId)) throw new Error('Stop the dev server first');
  if ([...jobs.values()].some(job => job.page === pageId && job.status === 'running')) throw new Error('A job for this page is running');

  const removed = [path.relative(ROOT, page.dir)];
  const lastBuild = readJson(`${buildRecordBase(page)}.json`);

  fs.rmSync(page.dir, { recursive: true, force: true });
  fs.rmSync(page.distDir, { recursive: true, force: true });
  fs.rmSync(`${buildRecordBase(page)}.json`, { force: true });
  fs.rmSync(`${buildRecordBase(page)}.log`, { force: true });

  // the Core copy is build output; remove it only when the sandbox made it
  const env = readEnv();
  if (env.coreTempPath && lastBuild?.coreUrl) {
    const [, type, ticket] = pageId.split('/');
    const coreDir = path.join(env.coreTempPath, page.kind === 'sot-copy' ? path.join(ticket, type) : pageId.split('/')[1]);
    if (fs.existsSync(path.join(coreDir, '.sot-page-sandbox'))) {
      fs.rmSync(coreDir, { recursive: true, force: true });
      removed.push(coreDir);
    }
  }

  // remove empty parent folders inside pages/ or sot-copies/
  let parent = path.dirname(page.dir);
  const top = path.join(ROOT, FOLDERS[page.kind]);
  while (parent !== top && fs.readdirSync(parent).length === 0) {
    fs.rmdirSync(parent);
    parent = path.dirname(parent);
  }
  return { removed };
}

function writePageMeta(pageId, { tags, flowrida }) {
  const page = parsePage(pageId);
  if (!page || !fs.existsSync(page.dir)) throw new Error(`No page ${pageId}`);
  const metaFile = path.join(page.dir, '.sandbox.json');
  const meta = readJson(metaFile, {});
  if (Array.isArray(tags)) meta.tags = [...new Set(tags.map(tag => String(tag).trim().toLowerCase()).filter(Boolean))];
  if (flowrida && typeof flowrida === 'object' && !Array.isArray(flowrida)) meta.flowrida = flowrida;
  fs.writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

function buildHistory() {
  const file = path.join(BUILDS_DIR, 'history.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(safeParse)
    .filter(Boolean)
    .reverse()
    .slice(0, 300);
}

function safeParse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function openTarget(pageId, target) {
  const env = readEnv();
  let dir;
  if (target === 'clone-page') {
    if (!parsePage(pageId) || pageId.split('/').length !== 3) throw new Error('Not a sot_pages page');
    dir = path.join(env.sot, 'src/brands', pageId);
  } else {
    const page = parsePage(pageId);
    if (!page || !fs.existsSync(page.dir)) throw new Error(`No page ${pageId}`);
    dir = page.dir;
  }
  const [command, ...args] = target === 'editor' ? env.editor.split(/\s+/) : ['open'];
  spawn(command, [...args, dir], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  return { opened: dir };
}

// ---------- server-sent events ----------

const clients = new Set();

function broadcast(event, data) {
  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(message);
}

const pendingLogs = new Map();
let logTimer = null;
function queueLog(jobId, text) {
  pendingLogs.set(jobId, (pendingLogs.get(jobId) || '') + text);
  logTimer ??= setTimeout(() => {
    for (const [id, chunk] of pendingLogs) broadcast('log', { jobId: id, text: chunk });
    pendingLogs.clear();
    logTimer = null;
  }, 150);
}

const jobTimers = new Map();
function throttledJobUpdate(job) {
  if (jobTimers.has(job.id)) return;
  jobTimers.set(
    job.id,
    setTimeout(() => {
      jobTimers.delete(job.id);
      broadcast('job', jobSummary(job));
    }, 250),
  );
}

function watchFolder(dir, event) {
  fs.mkdirSync(dir, { recursive: true });
  let timer = null;
  fs.watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => broadcast(event, {}), 400);
  });
}

// ---------- HTTP ----------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 2e6) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Body is not JSON'));
      }
    });
  });
}

function serveStatic(req, res, pathname) {
  const file = pathname === '/' ? path.join(__dirname, 'index.html') : path.join(APP_DIR, pathname.replace(/^\/app\//, ''));
  if (!file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}

const routes = {
  'GET /api/state': async () => ({ pages: await listPages(), jobs: [...jobs.values()].map(jobSummary), clone: await cloneStatus(), catalog: catalogSummary() }),
  'GET /api/pages': async () => ({ pages: await listPages() }),
  'GET /api/catalog': async () => {
    loadCatalog();
    return { ...catalogSummary(), pages: catalog.status === 'ready' ? catalog.pages : [] };
  },
  'GET /api/clone': () => cloneStatus(),
  'POST /api/clone/fetch': async () => {
    const env = readEnv();
    const result = await new Promise(resolve => execFile('git', ['-C', env.sot, 'fetch', '--quiet'], error => resolve(!error)));
    if (!result) throw new Error('git fetch failed');
    return cloneStatus();
  },
  'GET /api/builds': () => ({ builds: buildHistory() }),
  'GET /api/log': (_, url) => {
    const page = parsePage(url.searchParams.get('page'));
    if (!page) throw new Error('No page');
    const file = `${buildRecordBase(page)}.log`;
    return { text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' };
  },
  'GET /api/job-log': (_, url) => {
    const job = jobs.get(Number(url.searchParams.get('id')));
    return { text: job ? job.log.join('') : '' };
  },
  'POST /api/build': body => startJob('build', body.page),
  'POST /api/start': body => startJob('start', body.page),
  'POST /api/stop': body => stopJob(body.jobId),
  'POST /api/copy': async body => {
    const id = String(body.page || '');
    if (!parsePage(id) || id.split('/').length !== 3) throw new Error('Copy takes Brand/PageType/Ticket');
    const result = await runScript('copy-page.js', [id, ...(body.force ? ['--force'] : [])]);
    broadcast('pages', {});
    return result;
  },
  'POST /api/fork': async body => {
    if (!parsePage(body.source)) throw new Error('No source page');
    const result = await runScript('fork-page.js', [body.source, String(body.name || '')]);
    broadcast('pages', {});
    return result;
  },
  'POST /api/delete': body => {
    const result = deletePage(body.page);
    broadcast('pages', {});
    return result;
  },
  'POST /api/meta': body => writePageMeta(body.page, body),
  'POST /api/open': body => openTarget(body.page, body.target),
  'GET /api/settings': () => {
    const env = readEnv();
    const flowridaFile = path.join(ROOT, 'flowrida.json');
    return {
      envText: env.text,
      envExample: fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8'),
      flowridaText: fs.existsSync(flowridaFile) ? fs.readFileSync(flowridaFile, 'utf8') : '{}',
      resolved: { sot: env.sot, sotValid: isSotClone(env.sot), coreTempPath: env.coreTempPath, coreTempPathExists: Boolean(env.coreTempPath && fs.existsSync(env.coreTempPath)) },
      spwc: { local: env.spwcLocalUrl, stagingBase: env.spwcStagingBase },
    };
  },
  'POST /api/settings/env': body => {
    const text = String(body.text || '');
    const values = util.parseEnv(text);
    const sot = (values.SOT_PAGES_PATH || '').replace(/^~(?=\/|$)/, os.homedir());
    if (!isSotClone(sot)) throw new Error(`SOT_PAGES_PATH is not a sot_pages clone: ${sot || '(empty)'}`);
    fs.writeFileSync(path.join(ROOT, '.env'), text.endsWith('\n') ? text : `${text}\n`);
    catalog.status = 'idle';
    loadCatalog();
    broadcast('clone', {});
    return { ok: true };
  },
  'POST /api/settings/flowrida': body => {
    const parsed = JSON.parse(String(body.text || ''));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('flowrida.json must be a JSON object');
    fs.writeFileSync(path.join(ROOT, 'flowrida.json'), `${JSON.stringify(parsed, null, 2)}\n`);
    return { ok: true };
  },
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write(`event: hello\ndata: {}\n\n`);
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => (clients.delete(res), clearInterval(ping)));
    return;
  }

  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);

  const handler = routes[`${req.method} ${url.pathname}`];
  if (!handler) return send(res, 404, { error: 'Not found' });
  if (req.method !== 'GET' && req.headers['x-sandbox'] !== '1') return send(res, 403, { error: 'Missing x-sandbox header' });

  try {
    const body = req.method === 'GET' ? null : await readBody(req);
    send(res, 200, await handler(body, url));
  } catch (error) {
    send(res, 400, { error: error.message });
  }
});

const { uiPort } = readEnv();
server.listen(uiPort, '127.0.0.1', () => {
  console.log(`sot-page-sandbox UI: http://localhost:${uiPort}/`);
  console.log('Ctrl+C stops the UI and every dev server or build it started.');
});

watchFolder(path.join(ROOT, 'pages'), 'pages');
watchFolder(path.join(ROOT, 'sot-copies'), 'pages');
watchFolder(BUILDS_DIR, 'builds');
loadCatalog();

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    stopAllJobs();
    server.close();
    process.exit(0);
  });
}
process.on('exit', stopAllJobs);
