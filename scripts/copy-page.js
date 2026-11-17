// Copies one page from the sot_pages clone into sot-copies/ and records where
// it came from in sot-copies/<Brand>/<PageType>/<Ticket>/.sandbox.json.
// --force replaces the copy but keeps its "tags" and "flowrida" values.
//
// Usage: node scripts/copy-page.js <Brand/PageType/Ticket> [--force]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { env, resolvePage } = require('./env');
const { pageFacts } = require('./page-facts');

const args = process.argv.slice(2);
const force = args.includes('--force');
const page = resolvePage(args.find(arg => !arg.startsWith('--')));

if (page.kind !== 'sot-copy') {
  console.error('copy-page takes a sot_pages path: Brand/PageType/Ticket');
  process.exit(1);
}

const source = path.join(env.SOT, 'src/brands', page.id);
const metaFile = path.join(page.dir, '.sandbox.json');

if (!fs.existsSync(path.join(source, 'index.html'))) {
  console.error(`No page at ${source}`);
  process.exit(1);
}

let kept = {};
if (fs.existsSync(page.dir)) {
  if (!force) {
    console.error(`${page.dir} exists. Use --force to replace it (local edits are lost).`);
    process.exit(1);
  }
  if (fs.existsSync(metaFile)) {
    const { tags, flowrida } = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    kept = { tags, flowrida };
  }
  fs.rmSync(page.dir, { recursive: true });
}

fs.cpSync(source, page.dir, { recursive: true, filter: src => !/\/(node_modules|dist)(\/|$)/.test(src) });

const git = (...gitArgs) => execFileSync('git', ['-C', env.SOT, ...gitArgs], { encoding: 'utf8' }).trim();

const meta = {
  brand: page.brand,
  source: `src/brands/${page.id}`,
  sotCommit: git('rev-parse', '--short', 'HEAD'),
  sotBranch: git('branch', '--show-current'),
  pageLastChanged: git('log', '-1', '--format=%cs %h %s', '--', `src/brands/${page.id}`),
  copiedAt: new Date().toISOString(),
  // Your labels for the page, shown and filtered in the UI
  tags: kept.tags || [],
  // Values for ERB tags in this page; see flowrida.json for the defaults
  flowrida: kept.flowrida || {},
};

fs.writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`);

const facts = pageFacts(page.dir);
console.log(`Copied ${page.id} (sot_pages ${meta.sotBranch} @ ${meta.sotCommit})`);
console.log(`  variant:   ${facts.variant}`);
console.log(`  downsell:  ${facts.downsell.present ? facts.downsell.triggers.join(', ') || 'yes' : 'no'}`);
console.log(`  FCRA:      ${facts.fcra ? 'yes' : 'no'}`);
console.log(`  SPM:       ${facts.spm ? 'yes' : 'no'}`);
console.log(`  payment:   ${facts.paymentMethods.join(', ') || 'none'}`);
console.log(`  SPWC:      ${facts.spwc.source}`);
