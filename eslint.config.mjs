import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { files: ["**/*.{js,mjs,cjs}"], plugins: { js }, extends: ["js/recommended"], languageOptions: { globals: globals.browser } },
  // Node-side code: PDF server, review tools, and jsdom-based tests.
  {
    files: ["pdf-generator/**/*.js", "tools/**/*.mjs", "**/*.test.js", "eslint.config.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  // Playwright browser tests: Node, plus browser globals inside page.evaluate callbacks.
  {
    files: ["e2e/**/*.js", "playwright.config.js"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
]);
