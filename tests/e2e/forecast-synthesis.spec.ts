import { test, expect } from '@playwright/test';

test.describe('Forecaster Route Lifecycle & Forecast Synthesis', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const style = document.createElement('style');
      style.innerHTML = 'nextjs-portal { display: none !important; pointer-events: none !important; }';
      document.head?.appendChild(style);
    });
  });

  test('should load Alpine 45km route, toggle pacing presets, and synthesize weather forecast', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Forecaster/i);

    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await expect(loadAlpineBtn).toBeVisible();
    await loadAlpineBtn.click({ force: true });

    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible({ timeout: 5000 });

    // Activity Pacing Presets
    const trailRunBtn = page.getByRole('button', { name: /Trail Running/i });
    await expect(trailRunBtn).toBeVisible();
    await trailRunBtn.click({ force: true });

    const speedInput = page.locator('#forecaster-speed-input');
    await expect(speedInput).toHaveValue('9');

    // Quick Interval Presets
    const interval10kBtn = page.getByRole('button', { name: '10k', exact: true });
    await interval10kBtn.scrollIntoViewIfNeeded();
    if (isMobile) {
      await interval10kBtn.tap();
    } else {
      await interval10kBtn.click({ force: true });
    }
    const intervalInput = page.locator('#forecaster-interval-input');
    await expect(intervalInput).toHaveValue('10');

    // Model Selection Matrix modes
    const consensusBtn = page.getByRole('button', { name: /^Consensus$/i });
    await expect(consensusBtn).toBeVisible();
    await consensusBtn.click({ force: true });

    const compareBtn = page.getByRole('button', { name: /^Compare$/i });
    await expect(compareBtn).toBeVisible();
    await compareBtn.click({ force: true });

    // Map Basemap Switching
    if (isMobile) {
      await page.getByRole('button', { name: 'Map', exact: true }).click();
    }

    await page.getByRole('button', { name: /^Dark$/i }).first().click({ force: true });
    await page.getByRole('button', { name: /^Paper$/i }).first().click({ force: true });
    await page.getByRole('button', { name: /^Satellite$|^Sat$/i }).first().click({ force: true });

    if (isMobile) {
      await page.getByRole('button', { name: 'Setup', exact: true }).click();
    }

    // Forecast Generation
    const generateBtn = page.getByRole('button', { name: /Generate Forecast|Update Forecast/i });
    await expect(generateBtn).toBeEnabled();

    const weatherPromise = page
      .waitForResponse(
        (resp) => resp.url().includes('/api/weather') && resp.status() === 200,
        { timeout: 25000 }
      )
      .catch(() => null);

    await generateBtn.click({ force: true });
    await weatherPromise;

    await expect(
      page.getByRole('button', { name: /Update Forecast/i })
    ).toBeVisible({ timeout: 25000 });
  });

  test('should support navigating to Model Comparison and Export stages', async ({ page, isMobile }) => {
    await page.goto('/');

    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await loadAlpineBtn.click({ force: true });
    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible({ timeout: 5000 });

    if (isMobile) {
      await page.getByRole('button', { name: 'Models', exact: true }).tap();
    } else {
      await page.getByRole('button', { name: /Model Comparison/i }).first().click({ force: true });
    }

    await expect(page.getByText(/03 · Multi-Model Comparison/i).first()).toBeVisible();
    await expect(page.getByText(/Route Ensemble Cross-Section/i)).toBeVisible();
    await expect(page.getByText(/Waypoint & Pass Divergence Matrix/i)).toBeVisible();

    await page.getByRole('button', { name: 'Wind & Gusts' }).click({ force: true });
    await page.getByRole('button', { name: 'Precipitation' }).click({ force: true });

    if (!isMobile) {
      await page.getByRole('button', { name: /Export Dossier/i }).click({ force: true });
      await expect(
        page.getByText(/Export ready once a route and forecast are generated|04 · Export & Cue Sheet/i).first()
      ).toBeVisible();

      await page.getByRole('button', { name: /Map & Route/i }).click({ force: true });
      await expect(page.getByRole('button', { name: /^Paper$/i })).toBeVisible();
    }
  });

  test('should toggle theme (Light Paper <-> Dark Paper) and audio cleanly', async ({ page }) => {
    await page.goto('/');

    // Theme toggle
    const themeBtn = page.getByTitle(/Switch to Dark Paper|Switch to Light Paper/i);
    await expect(themeBtn).toBeVisible();
    await themeBtn.click({ force: true });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await themeBtn.click({ force: true });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Audio toggle
    const muteBtn = page.getByTitle(/Mute audio|Unmute audio/i);
    await expect(muteBtn).toBeVisible();
    await muteBtn.click({ force: true });
    await expect(page.getByTitle(/Unmute audio/i)).toBeVisible();
    await muteBtn.click({ force: true });
    await expect(page.getByTitle(/Mute audio/i)).toBeVisible();
  });

  test('should open Saved Route Archive modal and close cleanly', async ({ page }) => {
    await page.goto('/');

    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await loadAlpineBtn.click({ force: true });
    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible();

    const archiveBtn = page.getByRole('button', { name: /Archive/i }).first();
    await expect(archiveBtn).toBeVisible();
    await archiveBtn.click();

    await expect(page.getByText(/Saved Route Archive/i)).toBeVisible();
    await expect(page.getByText(/saved_expeditions/i)).toBeVisible();

    await page.getByTitle('Close Archive').click();
    await expect(page.getByText(/Saved Route Archive/i)).not.toBeVisible();
  });

  test('should support collapsing and expanding elevation graph drawer on map view', async ({ page, isMobile }) => {
    await page.goto('/');

    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await loadAlpineBtn.click({ force: true });
    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible();

    if (isMobile) {
      await page.getByRole('button', { name: 'Map', exact: true }).click();
    }

    const minimizeBtn = page.getByText(/▼ Minimize/i);
    await expect(minimizeBtn).toBeVisible();

    await minimizeBtn.click();
    await expect(page.getByText(/▲ Expand/i)).toBeVisible();

    await page.getByText(/▲ Expand/i).click();
    await expect(page.getByText(/▼ Minimize/i)).toBeVisible();
  });
});
