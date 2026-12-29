# Contributing to DE HOME

Conventions for the SharePoint forms and tools in this repo, so new ones fit in with the Check Review Form and the Load Requirements Form.

## Where things live

| Path                                 | What                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `sites/de/SiteAssets/html/`          | Forms and tools, one self-contained `.html` file each. Uploaded as-is to SharePoint SiteAssets. |
| `sites/de/SiteAssets/html/_archive/` | Older copies kept for reference. Not maintained, not linked from the site.                      |
| `sites/de/SiteAssets/js/`            | Vendored libraries (same-origin copies) and unit tests (`*.test.js`).                           |
| `e2e/`                               | Playwright browser tests (`*.spec.js`) and shared helpers (`helpers.js`).                       |
| `tools/`                             | Node build and review scripts (for example `build-aspen-bookmarklet.mjs`).                      |
| Repo root                            | Form guides (`CHECKFORM_DOCUMENTATION.md`, `LOAD_REQUIREMENTS_FORM.md`) and this file.          |

## Naming

- **Forms:** `Title_Case_With_Underscores.html`, for example `Load_Requirements_Form.html`. Keep the name stable once it is published, because links and bookmarks point to it.
- **Unit tests:** `<FormName>.test.js` in `sites/de/SiteAssets/js/`, for example `Load_Requirements_Form.test.js`.
- **Browser tests:** `<form-name>.spec.js` in `e2e/`, for example `load-requirements-form.spec.js`.
- **Guides:** `<FORM_NAME>.md` at the repo root.
- **One working copy per form.** Don't commit `Form2`, `_new`, `_claude` or dated copies; use a branch instead. Move superseded copies to `_archive/` with `git mv`.

## How a form is built

Both forms follow the same layout. Copy it for a new form.

- **One file, no build step.** Markup is built by an `HtmlBuilder` class with DOM calls; styles are in one `<style>` block; code is one `<script type="module">`.
- **Numbered parts** in the script, listed in the `@file` comment at the top: 1 Configuration, 2 DOM + asset helpers, 3 Sanitization, 4 `HtmlBuilder`, 5 notices, 6 the form class, 7 Boot.
- **Configuration first.** Text, field definitions and limits go in a frozen `CONFIG` object, not in the code below it. Bump `REVISION` when the form changes.
- **A console API** on `window` (`CheckFormAPI`, `LoadReqFormAPI`) exposes state for debugging and tests.
- **Drafts are snapshots:** "Save" downloads a copy of the page with the current values written into its fields. Nothing is stored online.

### Libraries

- **Load lazily, same-origin first.** Each library has a jsDelivr URL pinned to an exact version and a same-origin copy under `/sites/de/SiteAssets/js/`. The page tries the same-origin copy first, then jsDelivr. In the Load Requirements Form, jsDelivr URLs carry an SRI hash; keep URL and hash in step.
- **Vendoring a library:** add the minified file to `sites/de/SiteAssets/js/` with its licence (for example `quill.imageCompressor.LICENSE.txt`), add both URLs to the form's `CDN` tables, and **upload the file to SharePoint SiteAssets**. Otherwise the form silently falls back to jsDelivr, which some networks block.
- **Prefer a proven open-source module** over new code, and pin its version (for example quill-image-compress 2.0.3 for pasted images in Quill).
- **Every library is optional** where possible: the form must still work if it fails to load (for example the contenteditable fallback when Quill is blocked).

### Shared behaviour

- **Sanitize** any HTML from editors or pasted content with `sanitizeHtml` (DOMPurify 3.5.1, or the allowlist fallback).
- **Pasted images** go through `compressPastedImage(blob)`, sized by `CONFIG.PASTED_IMAGE` (`maxDimension: 1400`, `jpegQuality: 0.82`).
- **Messages** are in sentence case and say what to do, for example "Peak demand must be 0 or more."
- **No layout shift:** reserve space for content that loads late. The layout-stability test fails above a CLS of 0.1.

## Code style

- Prettier (`.prettierrc`): 2 spaces, semicolons, single quotes, print width 140, `trailingComma: es5`.
- ESLint flat config (`eslint.config.mjs`). Run `npm run lint` before you push.
- Names: `camelCase` for functions and variables, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants, `#private` class members for internals, `kebab-case` CSS classes. Don't rename an existing form field id: saved drafts restore by id.

## Tests

```bash
npm ci                 # once
npm test               # unit tests (node --test + jsdom)
npm run test:e2e       # browser tests (Playwright, Chromium)
npm run lint
```

**Unit tests** load the form's HTML into jsdom (see the `open()` helper at the top of `Load_Requirements_Form.test.js`). Use them for rules and calculations: visibility, validation, PDF document structure.

**Browser tests** run against a local server (`python3 -m http.server 4173 --directory sites/de/SiteAssets`, started by `playwright.config.js`). Use them for anything jsdom can't do: real layout, clipboard paste, canvas, downloads. In a spec:

```js
const { test, expect } = require('@playwright/test');
const { openForm, saveAndReopenDraft, pasteLargeScreenshot } = require('./helpers');

test('loads without script errors', async ({ page }) => {
  const errors = await openForm(page, 'html/My_New_Form.html');
  expect(errors).toEqual([]);
});
```

`openForm` serves HydroShare library URLs from the repo's `SiteAssets` and blocks every other outside request, so tests don't depend on the network. Pass `{ libraries: false }` to test the fallback path.

`@playwright/test` is pinned to an exact version that matches the installed browser; update both together.

**When you change a form,** update the tests that describe the old behaviour in the same commit. Never skip or delete a test to make CI pass.

## CI

`.github/workflows/test.yml` runs the unit tests, lint, the Python tests and the browser tests on every push and pull request. Keep `main` green.

## Deploying to SharePoint

1. Merge the change to `main`.
2. Upload the changed form from `sites/de/SiteAssets/html/` to SiteAssets/html.
3. Upload any new or updated library in `sites/de/SiteAssets/js/` to SiteAssets/js.
4. Open the form on HydroShare and check the browser console for errors.
