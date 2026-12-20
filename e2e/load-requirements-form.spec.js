const { test, expect } = require('@playwright/test');
const { openForm, pasteLargeScreenshot, saveAndReopenDraft } = require('./helpers');

const FORM = 'html/Load_Requirements_Form.html';

test('loads without script errors', async ({ page }) => {
  const errors = await openForm(page, FORM);
  await expect(page.locator('#card-project')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Complete (PDF) lists every missing field, each linked to its field', async ({ page }) => {
  await openForm(page, FORM);
  let downloaded = false;
  page.on('download', () => {
    downloaded = true;
  });
  await page.click('#exportPdfBtn');
  const links = page.locator('#toastBody a');
  await expect(links.first()).toBeVisible();
  await expect(page.locator('#toastBody a[href="#feeder"]')).toHaveCount(1);
  await page.click('#toastBody a[href="#feeder"]');
  await expect(page.locator('#feeder')).toBeFocused();
  await expect(page.locator('#feeder')).toHaveAttribute('aria-invalid', 'true');
  expect(downloaded).toBe(false);
});

test('the Planning alert opens only when demand is over the available capacity', async ({ page }) => {
  await openForm(page, FORM);
  await page.fill('#feeder_peak_demand', '9000');
  await page.fill('#technical_limit', '10000');
  await page.selectOption('#customer_type', 'Commercial');
  const alert = page.locator('#planningAlert > .collapsible');
  await page.fill('#demand', '1960'); // 1960 kW × 0.5 ÷ 0.98 = 1000 kVA, exactly the available capacity
  await expect(page.locator('#estimated_peak_demand')).toHaveValue('980');
  await expect(alert).not.toHaveClass(/\bis-open\b/);
  await page.fill('#demand', '1962');
  await expect(alert).toHaveClass(/\bis-open\b/);
});

test('a saved draft reopens with the same entries', async ({ page }, testInfo) => {
  await openForm(page, FORM);
  await page.fill('#project_name', 'Smoke test project');
  await page.fill('#feeder', 'CSQ 12F411');
  await page.selectOption('#customer_type', 'Commercial');
  await page.fill('#demand', '1000');
  await page.check('#feeder_topology_changes_yes');

  const errors = await saveAndReopenDraft(page, testInfo);
  await expect(page.locator('#project_name')).toHaveValue('Smoke test project');
  await expect(page.locator('#feeder')).toHaveValue('CSQ 12F411');
  await expect(page.locator('#customer_type')).toHaveValue('Commercial');
  await expect(page.locator('#demand')).toHaveValue('1000');
  await expect(page.locator('#feeder_topology_changes_yes')).toBeChecked();
  expect(errors).toEqual([]);
});

test('a large pasted screenshot is shrunk to 1400 px JPEG', async ({ page }) => {
  await openForm(page, FORM);
  const editor = '#additional_requirements_editor';
  await pasteLargeScreenshot(page, editor);
  const image = page.locator(`${editor} img`);
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  const size = await image.evaluate(async (img) => {
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  });
  expect(size).toEqual({ width: 1400, height: 1050 });
});
