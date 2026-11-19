// Reads the facts of one page folder from its files: the traits that change
// how the page runs (downsell, FCRA, SPM, payment methods, SPWC source) and
// how it builds. The CLI and the UI use it. Facts come from the files on each
// read, so they stay correct after a page is edited.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Change this number when pageFacts gets a new field. The UI then reads the
// catalog cache again.
const FACTS_VERSION = 2;

const EXIT_TRIGGERS = ['onBack', 'onBreakingPane', 'onIdle', 'onBlur', 'onUnload'];
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);

function jsFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...jsFiles(full));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.ts')) files.push(full);
  }
  return files;
}

const unique = values => [...new Set(values)].sort();

function spwcSource(src) {
  if (!src) return 'none';
  if (/tagged\/ltv-components\.stable/.test(src)) return 'stable';
  if (/beenverified\.docker|localhost|\/temp\/build\//.test(src) || !/^https?:/.test(src)) return 'local';
  if (/cdnx-staging|ltv-components\.[\w-]+\.min\.js/.test(src)) return 'staging';
  return 'other';
}

function pageFacts(dir) {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const sources = jsFiles(dir).map(file => fs.readFileSync(file, 'utf8'));
  const allJs = sources.join('\n');
  const entry = ['index.js', 'index-w5.js'].find(file => fs.existsSync(path.join(dir, file)));
  const entryText = entry ? fs.readFileSync(path.join(dir, entry), 'utf8') : '';

  const exitTriggerSources = sources.filter(text => text.includes('exit-triggers'));
  const exitModal = /<[a-z]+-exit-modal\b/.test(html);
  const spwcSrc = (html.match(/<script[^>]*src="([^"]*ltv-components[^"]*)"/) || [])[1] || null;

  const customConfig = {};
  for (const match of entryText.matchAll(/^\s*\/\/!\s*custom\s+config\.(\w+)\s*=\s*(.+?)\s*$/gm)) {
    customConfig[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }

  return {
    variant: entry || 'static',
    downsell: {
      present: /downsell/i.test(html) || exitModal || exitTriggerSources.length > 0,
      triggers: unique(EXIT_TRIGGERS.filter(name => exitTriggerSources.some(text => new RegExp(`\\b${name}\\b`).test(text)))),
      exitModalComponent: exitModal,
    },
    fcra: /fcra-modal/i.test(html) || /fcra-modal/i.test(allJs),
    spm: allJs.includes('@sot/subscription-plans-manager'),
    // 'component': the page has <ltv-payment-selectors>, and SPWC injects the
    // method selectors. 'loose': the page has <ltv-*-selector> tags itself.
    paymentSelectors: /<ltv-payment-selectors\b/.test(html) ? 'component' : /<ltv-[a-z-]+-selector\b/.test(html) ? 'loose' : 'none',
    paymentMethods: unique([...html.matchAll(/<ltv-([a-z-]+)-submitter\b/g)].map(match => match[1])),
    spwc: { source: spwcSource(spwcSrc), src: spwcSrc },
    bootstrap: unique([
      ...[...allJs.matchAll(/['"](bootstrap[45])[/'"]/g)].map(match => match[1]),
      ...(/\.modal\(/.test(allJs) ? ['jquery-plugin'] : []),
    ]),
    litComponents: unique([...allJs.matchAll(/['"]@components\/([^'"]+)['"]/g)].map(match => match[1].split('/').pop())),
    sotPackages: unique([...allJs.matchAll(/['"]@sot\/([a-z-]+)/g)].map(match => match[1])),
    customConfig,
    erbTags: unique(html.match(/<%=?-?[\s\S]*?%>/g) || []),
  };
}

// Returns the LOCAL_PLANS array of an SPM page, or null. SPM uses LOCAL_PLANS
// only on localhost. On other hosts it reads window.subscription_plans, which
// Flowrida sets in production. All SPM pages in sot_pages define LOCAL_PLANS
// as a literal array in a JS file of the page folder.
function localPlans(dir) {
  for (const file of jsFiles(dir)) {
    const text = fs.readFileSync(file, 'utf8');
    const match = /\bLOCAL_PLANS\s*(?::[^=\n]+)?=\s*\[/.exec(text);
    if (!match) continue;
    const start = match.index + match[0].length - 1;
    // Try each closing bracket until the slice parses as an array literal.
    for (let end = text.indexOf(']', start); end !== -1; end = text.indexOf(']', end + 1)) {
      try {
        return vm.runInNewContext(`(${text.slice(start, end + 1)})`, {}, { timeout: 100 });
      } catch {}
    }
  }
  return null;
}

module.exports = { pageFacts, spwcSource, localPlans, FACTS_VERSION };
