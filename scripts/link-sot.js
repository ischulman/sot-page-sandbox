// Links the root config files that loaders look up next to the page
// (PostCSS, Browserslist, ESLint, Stylelint, Prettier, TypeScript, Node
// version) to the sot_pages clone, so the sandbox always uses its current
// versions.
const fs = require('fs');
const path = require('path');
const { env } = require('./env');

const LINKED_FILES = [
  'postcss.config.js',
  '.browserslistrc',
  'eslint.config.mjs',
  '.stylelintrc.js',
  '.prettierrc.json',
  '.prettierignore',
  'tsconfig.json',
  '.nvmrc',
];

for (const file of LINKED_FILES) {
  const target = path.join(env.SOT, file);
  const link = path.join(env.ROOT, file);
  fs.rmSync(link, { force: true });
  fs.symlinkSync(target, link);
  console.log(`${file} -> ${target}`);
}

if (!fs.existsSync(path.join(env.SOT, 'node_modules'))) {
  console.warn(`\nsot_pages has no node_modules. Run "pnpm install" in ${env.SOT}`);
}

const wanted = fs.readFileSync(path.join(env.SOT, '.nvmrc'), 'utf8').trim();
if (process.version !== wanted) {
  console.warn(`\nNode ${process.version} is active, sot_pages wants ${wanted}. Run: nvm use`);
}
