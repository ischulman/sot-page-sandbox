// Changes the emitted index.html so it runs outside Flowrida:
// 1. Replaces Flowrida ERB tags with values from flowrida.json and the
//    page's .sandbox.json "flowrida" key.
// 2. Defines the Flowrida global JS variables (server_time, pageview_*), and
//    window.subscription_plans from the page's LOCAL_PLANS for SPM pages.
// 3. Replaces the SPWC <script> with a loader that picks the SPWC build from
//    ?spwc=stable|local|<staging-tag>|<url> (remembered in localStorage).
const fs = require('fs');
const path = require('path');
const { env } = require('./env');
const { localPlans } = require('./page-facts');

const YEAR_EXPRESSIONS = ['Time.current.year', 'Date.today.year', "(Time.now).strftime('%Y')"];

function flowridaValues(pageDir) {
  const defaults = JSON.parse(fs.readFileSync(path.join(env.ROOT, 'flowrida.json'), 'utf8'));
  const metaFile = path.join(pageDir, '.sandbox.json');
  const overrides = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')).flowrida || {} : {};

  return {
    ...defaults,
    ...overrides,
    skip_to: { ...defaults.skip_to, ...overrides.skip_to },
    globals: { ...defaults.globals, ...overrides.globals },
  };
}

function resolveErb(expression, values) {
  const skipTo = expression.match(/^skip_to\(\s*['"]([^'"]+)['"]\s*\)$/);
  if (skipTo) return values.skip_to[skipTo[1]] ?? `#skip_to-${skipTo[1]}`;

  const subscription = expression.match(/^subscription_(\d+)$/);
  if (subscription) return values.subscriptions[subscription[1] - 1] ?? expression;

  if (YEAR_EXPRESSIONS.includes(expression)) return String(new Date().getFullYear());

  return typeof values[expression] === 'string' ? values[expression] : null;
}

function replaceErb(html, values) {
  const unknown = new Set();

  const result = html.replace(/<%=-?\s*([\s\S]*?)\s*-?%>/g, (tag, expression) => {
    const value = resolveErb(expression, values);
    if (value === null) unknown.add(tag);
    return value ?? tag;
  });

  if (unknown.size) console.warn(`[sandbox] ERB tags left as-is (add them to flowrida.json): ${[...unknown].join(' ')}`);
  return result;
}

function globalsScript(globals) {
  const assignments = Object.entries(globals)
    .map(([name, value]) => `if (typeof window.${name} === 'undefined') window.${name} = ${JSON.stringify(value)};`)
    .join('\n      ');

  return `<script>
      ${assignments}
      if (typeof window.server_time === 'undefined') window.server_time = new Date().toISOString().replace(/\\.\\d+Z$/, 'Z');
    </script>`;
}

function spwcLoaderScript(stableSrc) {
  return `<script>
      (function () {
        var STABLE = ${JSON.stringify(stableSrc)};
        var LOCAL = ${JSON.stringify(env.SPWC_LOCAL_URL)};
        var STAGING = ${JSON.stringify(env.SPWC_STAGING_BASE)};
        var choice = new URLSearchParams(location.search).get('spwc');
        try {
          if (choice) localStorage.setItem('sandbox-spwc', choice);
          else choice = localStorage.getItem('sandbox-spwc');
        } catch (e) {}
        var src = !choice || choice === 'stable' ? STABLE
          : choice === 'local' ? LOCAL
          : /^https?:/.test(choice) ? choice
          : STAGING + '/ltv-components.' + choice + '.min.js';
        window.SANDBOX_SPWC_SRC = src;
        console.info('[sandbox] SPWC: ' + src);
        document.write('<script src="' + src.replace(/"/g, '%22') + '"><\\/script>');
      })();
    </script>`;
}

function transformHtml(html, pageDir) {
  const values = flowridaValues(pageDir);

  const plans = localPlans(pageDir);
  const globals = plans ? { subscription_plans: plans, ...values.globals } : values.globals;

  let result = replaceErb(html, values);
  result = result.replace(/<head(\s[^>]*)?>/i, `$&\n    ${globalsScript(globals)}`);
  result = result.replace(/<script[^>]*src="([^"]*ltv-components[^"]*)"[^>]*><\/script>/, (_, src) => spwcLoaderScript(src));

  return result;
}

module.exports = { transformHtml };
