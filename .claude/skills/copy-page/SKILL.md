---
name: copy-page
description: Copy a page from the sot_pages clone into sot-copies/, then build it to confirm it works. Use when the user asks to copy, pull, clone, or bring in a sot_pages page, by ticket (SWIFT-1309), by path (BeenVerified/Subscribe/SWIFT-1309), or by description ("the latest BV subscribe page with a downsell modal").
---

# Copy a sot_pages page into the sandbox

## 1. Find the page

Read `SOT_PAGES_PATH` from `.env`. Pages are at `$SOT_PAGES_PATH/src/brands/<Brand>/<PageType>/<Ticket>/index.html`.

- **Path given:** use it.
- **Ticket only:** run `find "$SOT_PAGES_PATH/src/brands" -mindepth 3 -maxdepth 3 -type d -name '<Ticket>' -not -path '*/node_modules/*'`. One ticket often has several pages (Landing, Subscribe, ...). If there is more than one match, show the list and ask which pages to copy. Copying all of them is a valid answer.
- **Description:** search the page files (`index.html`, `js/`) for the feature. Rank matches by `git -C "$SOT_PAGES_PATH" log -1 --format=%cs -- <page>`. Show the top match and the next few, and ask before you copy.

Do not search `node_modules`.

## 2. Check that the clone is current

Run `git -C "$SOT_PAGES_PATH" status -sb`. Tell the user the branch, and whether it is behind its remote. Do not pull or change the clone yourself.

## 3. Copy the page

Load nvm first: `source ~/.nvm/nvm.sh && nvm use`.

```bash
pnpm copy-page <Brand/PageType/Ticket>
```

If the page exists in `sot-copies/`, ask before you add `--force`. `--force` deletes local edits to that copy.

## 4. Build it

```bash
pnpm build <Brand/PageType/Ticket>
```

- Variant `static` (no entry file): `build` copies the page. Do not run `start`.
- Webpack errors: report them with the output. Do not change the page source or copy sot_pages config to fix a build.
- `ERB tags left as-is` warning: add the tag to `flowrida.json` (all pages) or to the page's `.sandbox.json` `flowrida` key (one page).

## 5. Report

Give the user:
- the page path and the sot_pages commit (from `.sandbox.json`);
- the variant, whether the page uses Lit components, and its SPWC script;
- the Core URL from the build output, and the `?spwc=` options (`stable`, `local`, `<staging-tag>`, `<url>`).

To make an editable page from this copy, use the `fork-page` skill.
