const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const envFile = path.join(ROOT, '.env');

if (!fs.existsSync(envFile)) {
  console.error('Missing .env. Run: cp .env.example .env');
  process.exit(1);
}
process.loadEnvFile(envFile);

const expand = value => (value ? value.replace(/^~(?=\/|$)/, os.homedir()) : value);

const env = {
  ROOT,
  SOT: expand(process.env.SOT_PAGES_PATH),
  CORE_TEMP_PATH: expand(process.env.CORE_TEMP_PATH),
  CORE_TEMP_URL: process.env.CORE_TEMP_URL,
  SPWC_LOCAL_URL: process.env.SPWC_LOCAL_URL,
  SPWC_STAGING_BASE: process.env.SPWC_STAGING_BASE,
  PORT: process.env.PORT || '8123',
};

if (!env.SOT || !fs.existsSync(path.join(env.SOT, 'config/webpack/webpack.common.js'))) {
  console.error(`SOT_PAGES_PATH is not a sot_pages clone: ${env.SOT}`);
  process.exit(1);
}

// Resolves a page argument:
//   "Brand/PageType/Ticket" -> sot-copies/ (copy of a sot_pages page)
//   "Brand/name"            -> pages/      (forked page)
// A leading "sot-copies/", "pages/" or "src/brands/" is allowed.
function resolvePage(input) {
  const id = (input || '').replace(/\\/g, '/').replace(/\/+$/, '').replace(/^.*?(src\/brands\/|sot-copies\/|pages\/)/, '');
  const parts = id.split('/');

  if (parts.length !== 2 && parts.length !== 3) {
    console.error(`Page must be Brand/PageType/Ticket or Brand/name, got: ${input}`);
    process.exit(1);
  }

  const kind = parts.length === 3 ? 'sot-copy' : 'page';
  const folder = kind === 'sot-copy' ? 'sot-copies' : 'pages';

  return { id, kind, brand: parts[0], dir: path.join(ROOT, folder, id), distDir: path.join(ROOT, 'dist', folder, id) };
}

module.exports = { env, resolvePage };
