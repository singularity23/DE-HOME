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

test('a large image inside pasted text is shrunk to 1400 px JPEG', async ({ page }) => {
  await openForm(page, FORM);
  const editor = '#additional_requirements_editor';
  await page.locator(editor).evaluate((target) => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 4000, 3000);
    context.fillStyle = '#000';
    context.fillRect(0, 0, 2000, 1500);
    const data = new DataTransfer();
    data.setData('text/html', `<p>Site notes</p><img src="${canvas.toDataURL('image/png')}">`);
    target.focus();
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const image = page.locator(`${editor} img`);
  await expect(image).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect(page.locator(editor)).toContainText('Site notes');
  expect(await image.evaluate((img) => img.decode().then(() => [img.naturalWidth, img.naturalHeight]))).toEqual([1400, 1050]);
});

test('transparent and animated images inside pasted text are kept as they are', async ({ page }) => {
  await openForm(page, FORM);
  const editor = '#additional_requirements_editor';
  const sources = await page.locator(editor).evaluate((target) => {
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 1000;
    canvas.getContext('2d').fillRect(0, 0, 1000, 500); // the rest stays transparent
    const png = canvas.toDataURL('image/png');
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const data = new DataTransfer();
    data.setData('text/html', `<p>Logos</p><img src="${png}"><img src="${gif}">`);
    target.focus();
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    return [png, gif];
  });
  const images = page.locator(`${editor} img`);
  await expect(images).toHaveCount(2);
  expect(await images.evaluateAll((imgs) => imgs.map((img) => img.src))).toEqual(sources);
});

test('an image over 5 MB inside pasted text is left out with a note', async ({ page }) => {
  await openForm(page, FORM);
  const editor = '#additional_requirements_editor';
  await page.locator(editor).evaluate((target) => {
    const data = new DataTransfer();
    data.setData('text/html', `<p>Site notes</p><img src="data:image/png;base64,${'A'.repeat(8 * 1024 * 1024)}">`);
    target.focus();
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator(`${editor}_paste`)).toContainText("An image wasn't pasted");
  await expect(page.locator(editor)).toContainText('Site notes');
  await expect(page.locator(`${editor} img`)).toHaveCount(0);
});

/** Types into an editor as a user would, so the browser counts it as interaction. */
async function typeIn(page, selector, text) {
  await page.click(selector);
  await page.keyboard.type(text);
}

/** Reloads, accepting the "Leave site?" prompt; returns the types of the dialogs shown. */
async function reloadPage(page) {
  const dialogs = [];
  const accept = (dialog) => {
    dialogs.push(dialog.type());
    return dialog.accept();
  };
  page.on('dialog', accept);
  await page.reload();
  page.off('dialog', accept);
  return dialogs;
}

const RESTORE = '[data-action="restore-draft"]';
const DISCARD = '[data-action="discard-draft"]';

test('warns before leaving with unsaved work, and not without it', async ({ page }) => {
  await openForm(page, FORM);
  await page.click('.page-title');
  expect(await reloadPage(page)).toEqual([]);
  await expect(page.locator('#draftNotice')).toHaveCount(0);
  await typeIn(page, '#feeder', 'CSQ 12F411');
  expect(await reloadPage(page)).toEqual(['beforeunload']);
});

test('unsaved work can be restored after leaving the page', async ({ page }) => {
  const errors = await openForm(page, FORM);
  await page.click('#stageToggle [data-stage="Confirmed"]');
  await typeIn(page, '#feeder', 'CSQ 12F411');
  await page.selectOption('#customer_type', 'Commercial');
  await page.fill('#demand', '1000');
  await page.locator('#feeder_topology_changes_yes').check();
  await typeIn(page, '#scope_ftm_editor', 'New feeder tie');
  await page.click('#appendixToggle');
  await typeIn(page, '#appendixList .appendix-title-input', 'First appendix');
  for (const title of ['Removed appendix', 'Third appendix']) {
    await page.click('#addAppendixBtn');
    await page.keyboard.type(title);
  }
  await page.locator('[data-remove-appendix]').first().click(); // leaves a gap in the appendix ids
  await typeIn(page, '#appendixList .appendix-section:last-child .editor-inline', 'Third body');
  const before = await page.evaluate(() => window.LoadReqFormAPI.collectData());

  await reloadPage(page);
  await expect(page.locator('#draftNotice')).toContainText('was found in this browser');
  await expect(page.locator(RESTORE)).toBeFocused();
  await expect(page.locator('#feeder')).toHaveValue('');
  await page.click(RESTORE);

  await expect(page.locator('#draftNotice')).toHaveCount(0);
  expect(await page.evaluate(() => window.LoadReqFormAPI.collectData())).toEqual(before);
  await expect(page.locator('#formTitle')).toHaveText('Confirmed Load Requirements Form');
  await expect(page.locator('#scope_ftm_editor')).toHaveText('New feeder tie');
  await expect(page.locator('#estimated_peak_demand')).toHaveValue('500');
  await expect(page.locator('#demand_factor')).not.toBeEditable();
  await expect(page.locator('#appendixCount')).toHaveText('(2)');
  await expect(page.locator('#saveStatus')).toHaveText('Unsaved changes');
  // Restored work is still unsaved: it is kept, and leaving warns again.
  expect(await reloadPage(page)).toEqual(['beforeunload']);
  await expect(page.locator(RESTORE)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the restore question is in view after a reload from further down the page', async ({ page }) => {
  await openForm(page, FORM);
  await typeIn(page, '#completed_by', 'A. Engineer');
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await reloadPage(page);
  await page.waitForTimeout(500); // the browser puts the old scroll position back after load
  await expect(page.locator(RESTORE)).toBeInViewport();
});

test('discarded work is not offered again', async ({ page }) => {
  await openForm(page, FORM);
  await typeIn(page, '#feeder', 'CSQ 12F411');
  await reloadPage(page);
  await page.click(DISCARD);
  await expect(page.locator('#draftNotice')).toHaveCount(0);
  await expect(page.locator('#feeder')).toHaveValue('');
  expect(await reloadPage(page)).toEqual([]);
  await expect(page.locator('#draftNotice')).toHaveCount(0);
});

test('a download or reset before answering keeps the offered work', async ({ page }) => {
  await openForm(page, FORM);
  await typeIn(page, '#feeder', 'OFFERED');
  await reloadPage(page);
  const download = page.waitForEvent('download');
  await page.click('#saveSnapshotBtn');
  await download;
  await page.click('#resetFormBtn');
  await page.click('#appModal .btn-danger');
  await reloadPage(page);
  await page.click(RESTORE);
  await expect(page.locator('#feeder')).toHaveValue('OFFERED');
});

test('restoring opens the Planning alert when an answer calls for it', async ({ page }) => {
  await openForm(page, FORM);
  await page.locator('#new_switchgear_yes').check();
  await reloadPage(page);
  const alert = page.locator('#planningAlert > .collapsible');
  await expect(alert).not.toHaveClass(/\bis-open\b/);
  await page.click(RESTORE);
  await expect(alert).toHaveClass(/\bis-open\b/);
});

test('a paste counts as unsaved while its image is still being prepared', async ({ page }) => {
  await openForm(page, FORM);
  const status = await page.locator('#additional_requirements_editor').evaluate((target) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array([1])], 'screenshot.png', { type: 'image/png' }));
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    return document.getElementById('saveStatus').textContent; // read before the image is ready
  });
  expect(status).toBe('Unsaved changes');
});

test('changes made while the restore question is open are kept after Discard', async ({ page }) => {
  await openForm(page, FORM);
  await typeIn(page, '#feeder', 'OLD');
  await reloadPage(page);
  await typeIn(page, '#feeder', 'NEW');
  await page.click(DISCARD);
  await reloadPage(page);
  await page.click(RESTORE);
  await expect(page.locator('#feeder')).toHaveValue('NEW');
});

test('work is kept a second after the last change, without leaving', async ({ page }) => {
  await openForm(page, FORM);
  await typeIn(page, '#feeder', 'CSQ');
  const kept = () => page.evaluate(() => Object.values(localStorage).join());
  await expect.poll(kept).toContain('CSQ');
  await page.keyboard.type(' 12F411'); // already unsaved, still has to be kept
  await expect.poll(kept).toContain('CSQ 12F411');
});

test('a downloaded draft or a reset forgets the kept work', async ({ page }, testInfo) => {
  await openForm(page, FORM);
  const keptCount = () => page.evaluate(() => localStorage.length);
  await typeIn(page, '#feeder', 'CSQ 12F411');
  await expect.poll(keptCount).toBe(1);
  await page.click('#resetFormBtn');
  await page.click('#appModal .btn-danger');
  await expect.poll(keptCount).toBe(0);

  await typeIn(page, '#feeder', 'CSQ 12F411');
  await expect.poll(keptCount).toBe(1);
  const errors = await saveAndReopenDraft(page, testInfo);
  await expect(page.locator('#feeder')).toHaveValue('CSQ 12F411');
  await expect(page.locator('#draftNotice')).toHaveCount(0);
  expect(errors).toEqual([]);
  await page.goto(FORM);
  await expect(page.locator('#draftNotice')).toHaveCount(0);
});

test('a draft downloaded while the restore question is open leaves the question out', async ({ page }, testInfo) => {
  await openForm(page, FORM);
  await typeIn(page, '#feeder', 'CSQ 12F411');
  await reloadPage(page);
  await expect(page.locator('#draftNotice')).toBeVisible();
  await saveAndReopenDraft(page, testInfo);
  await expect(page.locator('#draftNotice')).toHaveCount(0);
});

test('says so once when the work is too large to keep in the browser', async ({ page }) => {
  await openForm(page, FORM);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await typeIn(page, '#feeder', 'CSQ 12F411');
  await expect(page.locator('#toast')).toContainText('too large to keep in this browser');
  const failed = page.waitForEvent('console', (message) => message.text().startsWith('Could not keep a draft'));
  await page.click('#toastClose');
  await typeIn(page, '#project_name', 'Test');
  await failed;
  await expect(page.locator('#toast')).toBeHidden();
});
