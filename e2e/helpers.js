const { expect } = require('@playwright/test');

/**
 * Opens a form with outside requests blocked except the jsDelivr CDN the forms load their libraries from,
 * so analytics and logos can't slow the tests down. Collects uncaught page errors.
 * @param {import('@playwright/test').Page} page
 * @param {string} path Path under SiteAssets, e.g. 'html/Load_Requirements_Form.html'.
 * @returns {Promise<Error[]>} Page errors seen so far (the array keeps filling).
 */
async function openForm(page, path) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.route(
    (url) => !/^(file:|http:\/\/127\.0\.0\.1|https:\/\/cdn\.jsdelivr\.net|blob:|data:)/.test(url.href),
    (route) => route.abort()
  );
  await page.goto(path);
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

module.exports = { openForm, saveAndReopenDraft };
