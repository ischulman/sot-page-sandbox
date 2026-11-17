# CLAUDE.md

Sandbox to run and build sot_pages pages outside the sot_pages repo. Read
`README.md` for the commands and the HTML changes.

## Rules

- Do not copy build config, scripts, components, or globals from sot_pages into
  this repo. The sandbox must use the clone at `SOT_PAGES_PATH` (in `.env`) at
  run time, so it stays current. Add a wrapper or an override only when the
  clone's config cannot work from outside the clone, and say why in one line.
- Never write to the sot_pages clone. Webpack runs with the clone as its
  working folder only so that loaders and CLI tools resolve.
- Change only the emitted HTML (`scripts/html-transform.js`), never the page source, for sandbox behavior.
- Page work follows the sot_pages rules in the clone: `CLAUDE.md` and
  `.claude/rules/`. Read the rule for the file type before you edit a page file.
- To add a sot_pages page, use the `copy-page` skill. To make your own page
  from a page, use the `fork-page` skill.
- Do not edit pages in `sot-copies/`; `copy-page --force` replaces them. Edit
  pages in `pages/`.
- Load nvm before pnpm: `source ~/.nvm/nvm.sh && nvm use`.
- Page facts (downsell, FCRA, SPM, payment methods, SPWC source, build setup)
  come from `scripts/page-facts.js`. The CLI and the UI use it. Add a fact there.
- The UI (`ui/`) has no dependencies and no build step: Node `http` on the
  server, vanilla JS modules and CSS in the browser. Keep it that way.
- Stop every dev server and UI server (`pnpm ui`) that you start before you
  finish a task.
