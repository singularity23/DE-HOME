const { test, expect } = require('@playwright/test');
const { openForm } = require('./helpers');

// Cumulative Layout Shift while each form loads, measured as web.dev defines it: shifts within 500 ms of user input
// don't count. 0.1 is the "good" threshold (https://web.dev/articles/cls). Web fonts are blocked here, so this
// catches shifts the forms' own scripts cause, not font swaps.
for (const form of ['html/DE_Check_Review_Form.html', 'html/Load_Requirements_Form.html']) {
  test(`${form} loads without layout shift`, async ({ page }) => {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openForm(page, form);
    await page.waitForTimeout(1500); // let deferred work (editors, notices) settle
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });
}
