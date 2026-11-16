import { defineConfig } from '@playwright/test'

// Pruebas E2E contra el sitio real (nginx + API + PostgreSQL).
//   E2E_BASE_URL     URL del sitio (por defecto http://localhost:8080)
//   CHROMIUM_PATH    ruta a un Chromium propio (opcional; si no, usa `npx playwright install chromium`)
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:8080',
    viewport: { width: 1280, height: 800 },
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    },
  },
})
