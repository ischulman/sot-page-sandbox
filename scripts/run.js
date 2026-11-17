// Usage:
//   node scripts/run.js start <page>   dev server
//   node scripts/run.js build <page>   production build, then copy to Core
// <page> is Brand/PageType/Ticket (sot-copies/) or Brand/name (pages/).
//
// Webpack runs with the sot_pages clone as the working folder, so its loaders
// and CLI tools (postcss, prettier) resolve from the clone.
//
// Each build writes a record (result, warnings, sizes, Core URL) and its log
// to dist/.builds/, and adds a line to dist/.builds/history.jsonl.
// SANDBOX_PROGRESS=1 adds webpack's progress output.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { env, resolvePage } = require('./env');
const { transformHtml } = require('./html-transform');

const [command, input] = process.argv.slice(2);
if (!['start', 'build'].includes(command)) {
  console.error('Usage: node scripts/run.js <start|build> <Brand/PageType/Ticket | Brand/name>');
  process.exit(1);
}

const page = resolvePage(input);
const pageDir = page.dir;
const distDir = page.distDir;

if (!fs.existsSync(pageDir)) {
  console.error(`No page at ${pageDir}.${page.kind === 'sot-copy' ? ` Run: pnpm copy-page ${page.id}` : ''}`);
  process.exit(1);
}

// A page with no entry file is static: build copies it without webpack
const isStatic = !['index.js', 'index-w5.js'].some(file => fs.existsSync(path.join(pageDir, file)));
const log = [];

// Runs webpack. A build also keeps its output for the build record.
function runWebpack() {
  const webpackArgs = [
    'exec',
    'webpack',
    ...(command === 'start' ? ['serve'] : []),
    '--config',
    path.join(env.ROOT, 'webpack.config.js'),
    '--color',
    ...(process.env.SANDBOX_PROGRESS === '1' ? ['--progress'] : []),
  ];

  return new Promise((resolve, reject) => {
    const child = spawn('pnpm', webpackArgs, {
      cwd: env.SOT,
      stdio: command === 'start' ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PAGE: pageDir, SANDBOX_MODE: command },
    });

    if (command === 'build') {
      child.stdout.on('data', chunk => (process.stdout.write(chunk), log.push(chunk)));
      child.stderr.on('data', chunk => (process.stderr.write(chunk), log.push(chunk)));
    }

    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve() : reject(new Error(`webpack exited with code ${code}`))));
  });
}

// Same PurgeCSS pass as sot_pages' config/purgecss/purgecss.js, on the sandbox dist folder
async function purgeCss() {
  const cssFile = path.join(distDir, 'css/main.css');
  if (!fs.existsSync(cssFile)) return;

  const { PurgeCSS } = require(require.resolve('purgecss', { paths: [env.SOT] }));
  const sotConfig = require(path.join(env.SOT, 'config/purgecss/purgecss.config.js'));
  const [result] = await new PurgeCSS().purge({
    ...sotConfig,
    content: [path.join(distDir, 'index.html'), path.join(distDir, 'js/*.js')],
    css: [cssFile],
  });

  fs.writeFileSync(cssFile, result.css);
  say(`PurgeCSS: css/main.css ${result.css.length} bytes`);
}

// Pages with no entry file ship as they are; only the HTML changes
function buildStatic() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.cpSync(pageDir, distDir, { recursive: true, filter: src => !src.endsWith('.sandbox.json') });
  const htmlFile = path.join(distDir, 'index.html');
  fs.writeFileSync(htmlFile, transformHtml(fs.readFileSync(htmlFile, 'utf8'), pageDir));
  say('Static page: copied without webpack');
}

// Marks Core folders that a sandbox build made. A build replaces only a
// marked folder, so it never deletes a folder such as temp/build/.
const CORE_MARKER = '.sot-page-sandbox';

function copyToCore() {
  if (!env.CORE_TEMP_PATH) return null;

  // sot copy: temp/<Ticket>/<PageType>/  forked page: temp/<name>/
  const [, pageType, ticket] = page.id.split('/');
  const coreRelative = page.kind === 'sot-copy' ? path.join(ticket, pageType) : page.id.split('/')[1];
  const coreDir = path.join(env.CORE_TEMP_PATH, coreRelative);

  if (fs.existsSync(coreDir) && !fs.existsSync(path.join(coreDir, CORE_MARKER))) {
    throw new Error(`${coreDir} exists and was not made by the sandbox. Not copied.`);
  }

  fs.rmSync(coreDir, { recursive: true, force: true });
  fs.cpSync(distDir, coreDir, { recursive: true });
  fs.writeFileSync(path.join(coreDir, CORE_MARKER), `${page.id}\n`);

  const coreUrl = env.CORE_TEMP_URL ? `${env.CORE_TEMP_URL}/${coreRelative.split(path.sep).join('/')}/` : null;
  say(`\nCopied to ${coreDir}`);
  if (coreUrl) say(`Open ${coreUrl}`);
  return coreUrl;
}

function say(text) {
  console.log(text);
  log.push(`${text}\n`);
}

function fileSize(file) {
  return fs.existsSync(file) ? fs.statSync(file).size : null;
}

function writeBuildRecord(record) {
  const folder = page.kind === 'sot-copy' ? 'sot-copies' : 'pages';
  const recordBase = path.join(env.ROOT, 'dist/.builds', folder, page.id);
  // eslint-disable-next-line no-control-regex
  const text = log.map(String).join('').replace(/\x1b\[[0-9;]*m/g, '');
  const summary = text.match(/compiled (successfully|with (\d+) warnings?(?: and (\d+) errors?)?|with (\d+) errors?)/);

  record.warnings = summary?.[2] ? Number(summary[2]) : 0;
  record.errors = Number(summary?.[3] || summary?.[4] || 0);

  fs.mkdirSync(path.dirname(recordBase), { recursive: true });
  fs.writeFileSync(`${recordBase}.log`, text);
  fs.writeFileSync(`${recordBase}.json`, `${JSON.stringify(record, null, 2)}\n`);
  fs.appendFileSync(path.join(env.ROOT, 'dist/.builds/history.jsonl'), `${JSON.stringify(record)}\n`);
}

async function build() {
  const startedAt = Date.now();
  const record = { page: page.id, kind: page.kind, at: new Date(startedAt).toISOString() };

  try {
    record.sotCommit = execFileSync('git', ['-C', env.SOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    if (isStatic) {
      buildStatic();
    } else {
      await runWebpack();
      await purgeCss();
    }
    record.sizes = { js: fileSize(path.join(distDir, 'js/main.js')), css: fileSize(path.join(distDir, 'css/main.css')) };
    record.coreUrl = copyToCore();
    record.ok = true;
  } catch (error) {
    record.ok = false;
    record.error = error.message;
    say(`\nBuild failed: ${error.message}`);
  }

  record.durationMs = Date.now() - startedAt;
  writeBuildRecord(record);
  process.exit(record.ok ? 0 : 1);
}

async function start() {
  if (isStatic) {
    console.error(`${page.id} is a static page (no entry file). Use "build" and open it in Core.`);
    process.exit(1);
  }
  await runWebpack().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

command === 'build' ? build() : start();
