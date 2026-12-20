// Browser smoke tests for the SharePoint forms. Based on the Playwright docs' recommended setup:
// https://playwright.dev/docs/test-configuration and https://playwright.dev/docs/test-webserver
const { defineConfig, devices } = require('@playwright/test');

const PORT = 4173;

module.exports = defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // SharePoint serves the forms over HTTP(S), so serve SiteAssets the same way rather than from file://.
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory sites/de/SiteAssets`,
    url: `http://127.0.0.1:${PORT}/html/DE_Check_Review_Form.html`,
    reuseExistingServer: !process.env.CI,
  },
});
