// Copies a page (a sot copy or another forked page) to pages/<Brand>/<name>/.
// copy-page never changes pages/, so a forked page keeps your edits.
//
// Usage: node scripts/fork-page.js <Brand/PageType/Ticket | Brand/name> <name>
const fs = require('fs');
const path = require('path');
const { env, resolvePage } = require('./env');

const [sourceInput, name] = process.argv.slice(2);
const source = resolvePage(sourceInput);

if (!/^[a-z0-9][a-z0-9-]*$/.test(name || '')) {
  console.error('Usage: node scripts/fork-page.js <source page> <name>  (name: lowercase letters, digits, hyphens)');
  process.exit(1);
}

if (!fs.existsSync(path.join(source.dir, 'index.html'))) {
  console.error(`No page at ${source.dir}. For a sot_pages page, run: pnpm copy-page ${source.id}`);
  process.exit(1);
}

// Builds go to CORE_TEMP_PATH/<name>/, so a name must be unique across brands
const pagesRoot = path.join(env.ROOT, 'pages');
const taken = fs.existsSync(pagesRoot) && fs.readdirSync(pagesRoot).find(brand => fs.existsSync(path.join(pagesRoot, brand, name)));
if (taken) {
  console.error(`pages/${taken}/${name} exists. Choose another name.`);
  process.exit(1);
}

const target = resolvePage(`${source.brand}/${name}`);
fs.cpSync(source.dir, target.dir, { recursive: true });

const metaFile = path.join(target.dir, '.sandbox.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : { brand: source.brand };
meta.forkedFrom = { page: path.relative(env.ROOT, source.dir), at: new Date().toISOString() };
fs.writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);

console.log(`Forked ${path.relative(env.ROOT, source.dir)} -> pages/${target.id}`);
console.log(`  start: pnpm start ${target.id}`);
console.log(`  build: pnpm build ${target.id}`);
