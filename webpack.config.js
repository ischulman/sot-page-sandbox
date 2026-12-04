// Builds one sandbox page with the sot_pages webpack config. Only the output
// folder, module lookup, and the emitted HTML change. Run through
// scripts/run.js, which sets PAGE and SANDBOX_MODE.
const path = require('path');
const { env, resolvePage } = require('./scripts/env');
const { transformHtml } = require('./scripts/html-transform');

const SOT = env.SOT;
const page = path.resolve(process.env.PAGE);
const { brand, distDir } = resolvePage(path.relative(env.ROOT, page));
const isDev = process.env.SANDBOX_MODE === 'start';

// sot_pages' config reads the page path from wdir
process.env.wdir = page;

const fromSot = request => require(require.resolve(request, { paths: [path.join(SOT, 'config/webpack')] }));
const { merge } = fromSot('webpack-merge');
const HtmlWebpackPlugin = fromSot('html-webpack-plugin');
const base = require(path.join(SOT, `config/webpack/webpack.${isDev ? 'dev' : 'prod'}.js`));

class SandboxHtmlPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap('SandboxHtmlPlugin', compilation => {
      HtmlWebpackPlugin.getHooks(compilation).beforeEmit.tap('SandboxHtmlPlugin', data => {
        data.html = transformHtml(data.html, page);
        return data;
      });
    });
  }
}

const config = merge(base, {
  context: page,
  output: { path: distDir },
  resolve: { modules: [path.join(SOT, 'src/brands', brand, 'node_modules'), path.join(SOT, 'node_modules')] },
  resolveLoader: { modules: [path.join(SOT, 'node_modules')] },
  // static: false stops the dev server from serving the clone's own dist/
  ...(isDev && { devServer: { port: Number(env.PORT), static: false } }),
  plugins: [new SandboxHtmlPlugin()],
});

// sot_pages reads the proxy brand from two folders above the page, which is
// wrong for pages/<Brand>/<name>. Keep its proxy settings, change the target.
if (isDev) {
  config.devServer.proxy = base.devServer.proxy.map(entry => ({ ...entry, target: `https://www.${brand.toLowerCase()}.com` }));
}

// sot_pages' LitSsrPlugin puts its cache at node_modules/.cache/lit-ssr/<page
// path from the clone>. A sandbox page is outside the clone, so that path goes
// up into the clone root and leaves an untracked folder there. Put the cache in
// the sandbox. The plugin sets outputPath in apply() and reads it later.
const litSsr = config.plugins.find(plugin => plugin.constructor.name === 'LitSsrPlugin');
if (litSsr) {
  const apply = litSsr.apply.bind(litSsr);
  litSsr.apply = compiler => {
    apply(compiler);
    litSsr.outputPath = path.join(env.ROOT, '.cache/lit-ssr', path.relative(env.ROOT, page));
  };
}

module.exports = config;
