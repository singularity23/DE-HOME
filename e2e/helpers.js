const { expect } = require('@playwright/test');

const fs = require('node:fs');
const path = require('node:path');

const SITE_ASSETS = path.join(__dirname, '..', 'sites', 'de', 'SiteAssets');
const HYDROSHARE_ASSETS = 'https://hydroshare.bchydro.bc.ca/sites/de/SiteAssets/';

/**
 * Opens a form. The forms load their libraries from SharePoint copies first (hydroshare), then the jsDelivr CDN.
 * Those SharePoint requests are answered from this repository's SiteAssets, so the tests run offline and use the
 * library copies that ship with the site. Every other outside request (CDN, analytics, logos) is blocked.
 * @param {import('@playwright/test').Page} page
 * @param {string} formPath Path under SiteAssets, e.g. 'html/Load_Requirements_Form.html'.
 * @param {{libraries?: boolean}} [opts] `libraries: false` blocks the libraries too, as when they can't load.
 * @returns {Promise<Error[]>} Page errors seen so far (the array keeps filling).
 */
async function openForm(page, formPath, { libraries = true } = {}) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.route(
    (url) => !/^(file:|http:\/\/127\.0\.0\.1|blob:|data:)/.test(url.href),
    (route) => {
      const url = route.request().url();
      if (libraries && url.startsWith(HYDROSHARE_ASSETS)) {
        const file = path.join(SITE_ASSETS, decodeURIComponent(new URL(url).pathname.slice('/sites/de/SiteAssets/'.length)));
        if (file.startsWith(SITE_ASSETS) && fs.existsSync(file)) return route.fulfill({ path: file });
      }
      return route.abort();
    }
  );
  await page.goto(formPath);
  await page.waitForLoadState('load');
  return errors;
}

/**
 * Saves the form's draft, then opens the downloaded file in the same page, as a user would from disk.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} testInfo Gives the folder the draft is saved to.
 * @returns {Promise<Error[]>} Page errors from the reopened draft.
 */
async function saveAndReopenDraft(page, testInfo) {
  const downloadPromise = page.waitForEvent('download');
  await page.click('#saveSnapshotBtn');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.html$/);
  // Keep the .html name: the browser only renders the draft as a page with it.
  const file = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(file);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(`file://${file}`);
  await page.waitForLoadState('load');
  return errors;
}

/**
 * Pastes a 4000 × 3000 PNG into an element, the way Ctrl+V delivers a screenshot.
 * @param {import('@playwright/test').Page} page
 * @param {string} selector Paste target.
 */
async function pasteLargeScreenshot(page, selector) {
  await page.locator(selector).evaluate(async (target) => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d');
    for (let i = 0; i < 400; i++) {
      context.fillStyle = `hsl(${i % 360} 70% 50%)`;
      context.fillRect((i * 97) % 4000, (i * 53) % 3000, 300, 200);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'screenshot.png', { type: 'image/png' }));
    target.focus();
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
}

module.exports = { openForm, pasteLargeScreenshot, saveAndReopenDraft };
