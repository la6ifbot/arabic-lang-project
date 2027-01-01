import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';

const topicIds: string[] = JSON.parse(readFileSync(new URL('./src/data/topics.json', import.meta.url), 'utf8')).map((t: { id: string }) => t.id);

const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
// Software WebGL so the 3D scene renders on GPU-less CI machines. And img.durar.space, the real image and
// audio host, is out of reach (its name leads nowhere): CloudFront's free plan counts every request, and the
// tests made thousands a run (the owner, 12 Dec 2026). A test that needs a file serves it with page.route,
// which answers before the browser looks for the host.
const args = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--host-resolver-rules=MAP img.durar.space 0.0.0.0',
];

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts', // tests/db holds the node:test database suite

  // CI renders the 3D sea in software, and one page load there can take up to 40 s on a slow
  // machine, so a test that loads the sea two or three times needs more than 45 s.
  timeout: process.env.CI ? 90_000 : 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { executablePath, args },
    trace: 'retain-on-failure',
    // Every test starts as a returning visitor, so “How it works” doesn't open over what it checks,
    // and the card's “tap the word” glow and hint don't show in its screenshots (tests/anatomy-3d.spec.ts checks them).
    // The first-card swipe nudge has been seen too (tests/gestures.spec.ts checks it), and every topic's
    // introduction (tests/topics.spec.ts checks them).
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4173',
          localStorage: [
            { name: 'durar-help-seen', value: '1' },
            { name: 'durar-word-tap', value: '{"tapped":true,"hinted":true}' },
            { name: 'durar.nudge.v1', value: '1' },
            // The app's daily goal is chosen, so its start screen stays away (tests/app-journey-mobile.spec.ts opens it).
            { name: 'durar-journey', value: '{"goal":5,"days":[],"seen":[]}' },
            { name: 'durar-topic-intros-seen', value: JSON.stringify(topicIds) },
          ],
        },
      ],
    },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /(mobile|layout)\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
    // Phones, tablet and desktop at every phone text size, both orientations (each test sets its device).
    { name: 'layout', use: { ...devices['Desktop Chrome'] }, testMatch: /layout\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run preview -- --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
