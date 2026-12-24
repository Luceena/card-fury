import { defineConfig } from "@playwright/test";

// PW_CHANNEL=chrome usa o Chrome já instalado em vez do navegador do Playwright.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:2599", channel: process.env.PW_CHANNEL, actionTimeout: 5_000 },
  webServer: {
    command: "npm run build && npm start",
    env: { PORT: "2599" },
    url: "http://localhost:2599",
  },
});
