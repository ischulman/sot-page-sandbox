---
name: fork-page
description: Make an editable page in pages/<Brand>/<name>/ from a sot copy or another forked page, then build it. Use when the user asks to fork, promote, save as, or make their own version of a page, or names a test page such as "page-with-downsell" or "page-without-spm".
---

# Fork a page

A forked page belongs to the user. `copy-page` never changes `pages/`. Builds
go to a stable Core URL: `CORE_TEMP_URL/<name>/`.

## 1. Find the source page

The source is a sot copy (`sot-copies/<Brand>/<PageType>/<Ticket>/`) or a forked page (`pages/<Brand>/<name>/`).

- If the user names a sot_pages page that is not in `sot-copies/`, use the `copy-page` skill first.
- If the source is not clear, list `sot-copies/` and `pages/` and ask.

## 2. Choose the name

The name tells what the page tests, for example `page-with-downsell`, `page-with-collapsing-plans`, `page-without-spm`.

- Use lowercase letters, digits, and hyphens only.
- The name must be unique across all brands in `pages/`. The build copies to `CORE_TEMP_PATH/<name>/`.
- If the user gives no name, suggest one and ask.

## 3. Fork and build

Load nvm first: `source ~/.nvm/nvm.sh && nvm use`.

```bash
pnpm fork-page <source page> <name>
pnpm build <Brand>/<name>
```

If the build stops with `exists and was not made by the sandbox`, another
folder in Core has that name. Ask for a different name. Do not delete the Core folder.

## 4. Make the changes (if the user asked for them)

Edit the files in `pages/<Brand>/<name>/` only. Follow the sot_pages rules in
the clone (`CLAUDE.md`, `.claude/rules/`) for each file type. Build again after the changes.

## 5. Report

Give the user:
- the new page path and its source (`forkedFrom` in `.sandbox.json`);
- the commands: `pnpm start <Brand>/<name>` and `pnpm build <Brand>/<name>`;
- the Core URL from the build output.
