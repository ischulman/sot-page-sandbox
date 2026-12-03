# sot-page-sandbox

Run and build sot_pages pages outside the sot_pages repo.

The sandbox keeps copies of pages only. It does not keep a build setup. Each
`start` and `build` uses the webpack config, build scripts, `node_modules`, Lit
components (`@components`) and globals (`@sot-styles`, `@sot-fonts`) of a local
sot_pages clone. When the clone changes, the sandbox build changes with it.

## Requirements

- A local sot_pages clone with dependencies installed (`pnpm install` in the clone).
- The Node version in the clone's `.nvmrc` (`nvm use` in this folder after `pnpm link-sot`).
- pnpm 11.

## Set up

1. Copy the environment file: `cp .env.example .env`.
2. Set `SOT_PAGES_PATH` in `.env` to the sot_pages clone.
3. Run `pnpm link-sot`. This links the root config files (PostCSS,
   Browserslist, ESLint, Stylelint, Prettier, TypeScript, `.nvmrc`) to the clone.
4. Run `nvm use`.

To stay current, run `git pull && pnpm install` in the sot_pages clone.

## Page folders

| Folder | Holds | Made by | Edit it? |
|---|---|---|---|
| `sot-copies/<Brand>/<PageType>/<Ticket>/` | Copies of sot_pages pages | `pnpm copy-page` | No. `copy-page --force` replaces it. |
| `pages/<Brand>/<name>/` | Your own pages, for example `page-with-downsell` | `pnpm fork-page` | Yes. `copy-page` never changes this folder. |

git ignores both folders. Each user has their own pages. To keep your pages, back up `pages/` or make it a separate git repository.

Commands take the page as `Brand/PageType/Ticket` (a sot copy) or `Brand/name` (a forked page).

## Commands

| Command | Result |
|---|---|
| `pnpm copy-page <Brand/PageType/Ticket> [--force]` | Copies the page from the clone to `sot-copies/`. Writes `.sandbox.json` with the source commit and the build variant. `--force` replaces an existing copy and deletes local edits. |
| `pnpm fork-page <page> <name>` | Copies a sot copy or a forked page to `pages/<Brand>/<name>/`. The name uses lowercase letters, digits and hyphens, and must be unique across brands. `.sandbox.json` records the source in `forkedFrom`. |
| `pnpm start <page>` | Starts the dev server on `PORT` (default 8123). |
| `pnpm build <page>` | Makes a production build in `dist/`, runs PurgeCSS, and copies the result to Core: `CORE_TEMP_PATH/<Ticket>/<PageType>/` for a sot copy, `CORE_TEMP_PATH/<name>/` for a forked page. |

Example:

```bash
pnpm copy-page BeenVerified/Subscribe/SWIFT-1309
pnpm fork-page BeenVerified/Subscribe/SWIFT-1309 page-with-downsell
pnpm build BeenVerified/page-with-downsell
# Open https://beenverified.docker/temp/page-with-downsell/
```

A build writes a `.sot-page-sandbox` file in each Core folder that it makes.
A build replaces only a Core folder that has this file. It stops with an
error for any other folder that has the same name, for example `temp/build/`.

## UI

Run `pnpm ui` and open `http://localhost:4500/` (`UI_PORT` in `.env` changes the port).
Ctrl+C stops the UI and each dev server or build that it started.

| Tab | Use |
|---|---|
| Pages | Your pages and sot copies. Start or stop a dev server, build, fork, copy again, delete. |
| sot_pages | All pages of the clone, newest change first. Copy a page into the sandbox. |
| Builds | Jobs that run now, with progress. Build history from the UI and from the terminal. |
| Settings | Edit `.env` and `flowrida.json`. See the clone status and fetch its remote. |

- **Filters** (left column): kind, build result, brand, page type, downsell,
  exit triggers, FCRA modal, SPM, payment methods, payment selectors, SPWC source, entry file,
  and your tags. Values in one group combine with OR. Groups combine with AND.
- **Facts** come from the page files on each read (`scripts/page-facts.js`),
  so they stay correct after you edit a page.
  **Payment selectors** is `Component` when the page has `<ltv-payment-selectors>`
  (SPWC injects the method selectors), `Loose` when the page has the
  `<ltv-*-selector>` tags itself, and `None` otherwise.
- **Detail panel** (right column): run behavior, build setup, source, last
  build with its log, links that open the page with an SPWC build, tags, and
  ERB values for the page.
- **Keys:** `/` search, `1`–`4` tabs, `j`/`k` move, `b` build, `s` start or stop, `Esc` close.
- The UI listens on `127.0.0.1` only. It never writes to the sot_pages clone.
  **Fetch** runs `git fetch` in the clone. It does not change files there.
- `EDITOR_CMD` in `.env` sets the command of the editor button (default `code`).
- **Theme** button (top bar): opens the Look box. The box has the text size (5 buttons, 100 to 150 percent), the font and a grid of 33 themes from the agent-status skill: 4 light, 13 dark, 6 pastel and 10 vivid pastel. Arrow keys move between themes, and each theme shows at once. The browser keeps the choice. The fonts in `ui/app/fonts/` use the SIL Open Font License 1.1. Each font has its license file in that folder.

Each build writes a record and a log to `dist/.builds/`. The sot_pages tab
keeps its data in `dist/.catalog.json` until the clone commit changes.

## Build variants

`copy-page` records the variant in `.sandbox.json`:

| Variant | Build |
|---|---|
| `index.js` | Webpack, with the clone's config. |
| `index-w5.js` | Webpack, with the clone's config (older entry file name). |
| `static` | No entry file. `build` copies the folder and changes only `index.html`. `start` is not available. |

The clone's config also reads the `//! custom config.js_injection` and
`//! custom config.js_loading` comments in the entry file.

## Changes to the emitted HTML

The sandbox changes only the emitted `index.html`. It never changes the page source.

1. **ERB tags.** Flowrida renders ERB on its server, so the sandbox replaces
   each tag with a value from `flowrida.json`. To set values for one page,
   add a `flowrida` key to that page's `.sandbox.json`:

   ```json
   "flowrida": {
     "next_page": "https://beenverified.docker/temp/SWIFT-1309/SpecialOffer/",
     "skip_to": { "subscribe": "#subscribe" },
     "subscriptions": ["54_3_months"]
   }
   ```

   The build prints a warning for a tag that it cannot replace and leaves that tag as it is.
2. **Flowrida globals.** The sandbox defines `pageview_*`, `remote_ip_*` and
   `server_time` from `flowrida.json` when the page has no value for them.
   For an SPM page, the sandbox also defines `window.subscription_plans` with
   the `LOCAL_PLANS` array of the page. SPM uses `LOCAL_PLANS` only on
   `localhost`. On other hosts, for example `beenverified.docker`, it reads
   `window.subscription_plans`, which Flowrida sets in production. To use
   other plans, set `flowrida.globals.subscription_plans` in `.sandbox.json`.
3. **SPWC build.** The sandbox replaces the `ltv-components` `<script>` with a
   loader. The loader reads the `spwc` query parameter and keeps the choice in
   `localStorage`:

   | URL | SPWC build |
   |---|---|
   | `?spwc=stable` | The page's original `<script src>`. This is the default. |
   | `?spwc=local` | `SPWC_LOCAL_URL` (the SPWC `copy-build-output` result). |
   | `?spwc=<tag>` | `SPWC_STAGING_BASE/ltv-components.<tag>.min.js`, for example `?spwc=pbr-5233-tellera-brand-theming-443`. |
   | `?spwc=<url>` | That URL. |

   The browser console shows the loaded build (`[sandbox] SPWC: ...`), and
   `window.SANDBOX_SPWC_SRC` holds the URL.

## Limits

- Flowrida flow logic does not run. ERB values are stand-in values.
- The dev server sends unknown requests to `https://www.<brand>.com`, the same as sot_pages.
  The brand comes from the page path (`<Brand>` folder).
- Sot copies do not update. Run `copy-page --force` to get the current version of a page.
