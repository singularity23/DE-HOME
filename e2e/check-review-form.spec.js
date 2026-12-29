const { test, expect } = require('@playwright/test');
const { openForm, pasteLargeScreenshot, saveAndReopenDraft } = require('./helpers');

const FORM = 'html/DE_Check_Review_Form.html';

/** True when the card is on screen (not inside a hidden ancestor). */
const shown = (page, id) => page.evaluate((cardId) => !document.getElementById(cardId).closest('.hidden, [hidden]'), id);

test('loads without script errors', async ({ page }) => {
  const errors = await openForm(page, FORM);
  await expect(page.locator('#card-sc')).toBeVisible();
  expect(errors).toEqual([]);
});

test('risk level sets the minimum review level and the sections shown', async ({ page }) => {
  await openForm(page, FORM);
  const cases = [
    ['low', 'Self-Check', { 'card-ch': false, 'card-final': false }],
    ['medium', 'Check', { 'card-ch': true, 'card-final': false }],
    ['high', 'Type 1 Independent Review Required', { 'card-ch': true, 'card-final': true }],
  ];
  for (const [risk, level, cards] of cases) {
    await page.click(`.risk-btn[data-risk="${risk}"]`);
    await expect(page.locator('#minCheckLevel')).toHaveValue(level);
    for (const [id, visible] of Object.entries(cards)) expect(await shown(page, id), `${risk}: ${id}`).toBe(visible);
  }
});

test('Complete (PDF) lists what is missing instead of creating a PDF', async ({ page }) => {
  await openForm(page, FORM);
  let downloaded = false;
  page.on('download', () => {
    downloaded = true;
  });
  await page.click('#exportPdfBtn');
  await expect(page.locator('#globalNotice')).toContainText("The PDF can't be created yet");
  await expect(page.locator('#globalNotice')).toContainText('Work Title');
  expect(downloaded).toBe(false);
});

test('reference card opens from the help link and closes from its close button', async ({ page }) => {
  await openForm(page, FORM);
  const link = page.locator('.help-link[aria-controls="card-re"]').first();
  await link.click();
  await expect(page.locator('#card-re')).not.toHaveClass(/\bhidden\b/);
  await expect(link).toHaveAttribute('aria-expanded', 'true');
  await page.click('#card-re .close');
  await expect(page.locator('#card-re')).toHaveClass(/\bhidden\b/);
  await expect(link).toHaveAttribute('aria-expanded', 'false');
  await expect(link).toBeFocused();
});

test('a saved draft reopens with the same answers', async ({ page }, testInfo) => {
  await openForm(page, FORM);
  await page.fill('#workTitle', 'Smoke test work');
  await page.click('.risk-btn[data-risk="medium"]');
  await page.click('label[for="sc_role_eit"]'); // users pick by the visible label
  await page.click('label[for="sc1_yes"]');
  await page.fill('#ch-name', 'Test Checker');

  const errors = await saveAndReopenDraft(page, testInfo);
  await expect(page.locator('#workTitle')).toHaveValue('Smoke test work');
  await expect(page.locator('.risk-btn[data-risk="medium"]')).toHaveClass(/\bactive\b/);
  await expect(page.locator('#sc_role_eit')).toBeChecked();
  await expect(page.locator('#sc1_yes')).toBeChecked();
  await expect(page.locator('#ch-name')).toHaveValue('Test Checker');
  expect(errors).toEqual([]);
});

test.describe('unsaved work', () => {
  const RESTORE = '[data-action="restore-draft"]';

  /** Types a name in Section 1, then reloads past the "Leave site?" prompt, so the restore banner shows. */
  async function leaveWithUnsavedWork(page) {
    page.on('dialog', (dialog) => dialog.accept());
    await openForm(page, FORM);
    await page.click('#sc-name');
    await page.keyboard.type('OFFERED');
    await page.reload();
    await expect(page.locator('#draftNotice')).toBeVisible();
  }

  test('a download before answering keeps the offered work', async ({ page }) => {
    await leaveWithUnsavedWork(page);
    const download = page.waitForEvent('download');
    await page.click('#saveSnapshotBtn');
    await download;
    await page.reload();
    await page.click(RESTORE);
    await expect(page.locator('#sc-name')).toHaveValue('OFFERED');
  });

  test('a reset before answering keeps the offered work', async ({ page }) => {
    await leaveWithUnsavedWork(page);
    await page.click('#resetFormBtn');
    await page.click('#appModal .btn-danger');
    await page.reload();
    await page.click(RESTORE);
    await expect(page.locator('#sc-name')).toHaveValue('OFFERED');
  });

  test('the restore question is in view after a reload from further down the page', async ({ page }) => {
    await leaveWithUnsavedWork(page);
    await page.waitForTimeout(500); // the browser puts the old scroll position back after load
    await expect(page.locator(RESTORE)).toBeInViewport();
  });
});

for (const [mode, libraries, editor] of [
  ['rich-text editor', true, '#checkerComments-editor .ql-editor[contenteditable="true"]'],
  ['plain fallback editor', false, '#checkerComments-editor.comments-inline-editor'],
]) {
  test(`a large pasted screenshot is shrunk to 1400 px JPEG in the ${mode}`, async ({ page }) => {
    await openForm(page, FORM, { libraries });
    await page.click('.risk-btn[data-risk="medium"]');
    await page.click('#checkerComments-editor'); // the editors start on first use
    await expect(page.locator(editor)).toHaveCount(1);
    await pasteLargeScreenshot(page, editor);
    const image = page.locator(`${editor} img`);
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
    const size = await image.evaluate(async (img) => {
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight };
    });
    expect(size).toEqual({ width: 1400, height: 1050 });
    // The hidden field the draft and PDF read from holds the same small image.
    await expect(page.locator('#checkerComments')).toHaveValue(/data:image\/jpeg;base64,/);
  });
}

test('a pasted screenshot counts as unsaved work', async ({ page }) => {
  await openForm(page, FORM);
  await page.click('.risk-btn[data-risk="medium"]');
  await page.click('#checkerComments-editor');
  const editor = '#checkerComments-editor .ql-editor[contenteditable="true"]';
  await expect(page.locator(editor)).toHaveCount(1);
  const download = page.waitForEvent('download'); // a draft makes the form count as saved
  await page.click('#saveSnapshotBtn');
  await download;
  await pasteLargeScreenshot(page, editor);
  await expect(page.locator(`${editor} img`)).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage).includes('data:image/jpeg'))).toBe(true);
  const dialogs = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    dialog.accept();
  });
  await page.reload();
  expect(dialogs).toEqual(['beforeunload']);
});

test('a screenshot still being shrunk when a draft is downloaded stays unsaved', async ({ page }) => {
  await openForm(page, FORM, { libraries: false }); // the plain fallback editor
  await page.click('.risk-btn[data-risk="medium"]');
  await page.click('#checkerComments-editor');
  const editor = '#checkerComments-editor.comments-inline-editor';
  await expect(page.locator(editor)).toHaveCount(1);
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise((resolve) => {
        window.finishDecoding = resolve;
      });
      return decode.call(this);
    };
  });
  await pasteLargeScreenshot(page, editor);
  await page.waitForFunction(() => window.finishDecoding);
  const download = page.waitForEvent('download');
  await page.click('#saveSnapshotBtn');
  await download;
  await page.evaluate(() => window.finishDecoding());
  await expect(page.locator(`${editor} img`)).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage).includes('data:image/jpeg'))).toBe(true);
});

test('a Checker who is also the Engineer or Direct Supervisor gets an error in the global notice', async ({ page }) => {
  await openForm(page, FORM);
  const open = page.locator('.is-open #globalNotice');
  await page.fill('#engineer', 'Alex Smith');
  await page.click('.risk-btn[data-risk="medium"]');
  await expect(open).toHaveCount(0);
  await page.fill('#checker', ' alex  SMITH ');
  await expect(open).toContainText('same name as the Engineer');
  await expect(open).toHaveClass(/\berror\b/);
  await expect(page.locator('.card .notice', { hasText: 'same name' })).toHaveCount(0); // not inside the cards
  await page.fill('#ch-name', 'Sam Lee');
  await expect(open).toHaveCount(0);
  await page.click('label[for="sc_role_eit"]'); // turns on the Direct Supervisor field
  await page.fill('#direct-supervisor', 'Sam Lee');
  await expect(open).toContainText('same name as the Direct Supervisor');
  await page.click('.risk-btn[data-risk="low"]'); // no Check needed, so no message
  await expect(open).toHaveCount(0);
  await page.click('.risk-btn[data-risk="medium"]');
  await expect(open).toContainText('same name as the Direct Supervisor');
  await page.click('#globalNotice .notice-close');
  await page.fill('#workTitle', 'Other work'); // a closed notice stays closed until the names change
  await page.click('label[for="sc3_yes"]');
  await expect(open).toHaveCount(0);
});

test('Complete (PDF) waits until the Checker is a different person', async ({ page }) => {
  await openForm(page, FORM);
  await page.click('.risk-btn[data-risk="medium"]');
  // Finish everything else: an answer that fits a medium risk for each question, and any value for each open field.
  await page.evaluate(() => {
    const open = (el) => !el.disabled && !el.closest('.hidden, [hidden]');
    const fire = (el) => ['input', 'change'].forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
    document.querySelectorAll('.check-row').forEach((row, i) => {
      const answer = row.closest('#card-sc') && i >= 7 ? 'no' : 'yes';
      const radio = row.querySelector(`input[type="radio"][value="${answer}" i]`);
      if (radio && open(radio)) radio.click();
    });
    document.querySelector('#card-ch .check-comments input[type="radio"][value="yes" i]').click(); // comments addressed
    document.querySelectorAll('.required-field-underline').forEach((line) => {
      const control = line.previousElementSibling;
      const field = control?.matches('input, textarea') ? control : control?.querySelector('select');
      if (!field || !open(field) || field.value) return;
      if (field.matches('select')) field.selectedIndex = 1;
      else field.value = field.type === 'date' ? '2026-12-29' : '1234567';
      fire(field);
    });
  });
  await page.fill('#engineer', 'Alex Smith');
  await page.fill('#checker', 'Alex Smith');
  const list = page.locator('#globalNotice');
  await page.click('#exportPdfBtn');
  await expect(list).toContainText('Finish 1 item');
  await expect(list).toContainText('the Checker must be a different person');
  await expect(page.locator('#checker')).toBeFocused();
  await page.fill('#checker', 'Sam Lee');
  await expect(list).toContainText('All items are done');
  const download = page.waitForEvent('download');
  await page.click('#exportPdfBtn');
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});

test('Deliverable loses its error mark once it is chosen', async ({ page }) => {
  await openForm(page, FORM);
  await page.click('#exportPdfBtn');
  await expect(page.locator('#deliverable')).toHaveAttribute('aria-invalid', 'true');
  await page.selectOption('#deliverable', 'Final Design');
  await expect(page.locator('#deliverable')).not.toHaveAttribute('aria-invalid', 'true');
});

test('work still counts as unsaved after Complete (PDF)', async ({ page }) => {
  await openForm(page, FORM);
  await page.fill('#workTitle', 'Finished work');
  await page.evaluate(() => {
    window.CheckFormAPI.instance.pdfValidation = () => true; // only what happens after the export matters here
  });
  const download = page.waitForEvent('download');
  await page.click('#exportPdfBtn');
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await expect(page.locator('#globalNotice')).toContainText('Choose Download draft too');
  let warned = false;
  page.on('dialog', (dialog) => {
    warned = true;
    dialog.accept();
  });
  await page.reload();
  expect(warned).toBe(true);
  await expect(page.locator('#draftNotice')).toBeVisible();
});
