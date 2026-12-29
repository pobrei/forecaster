import { test, expect } from '@playwright/test';

test.describe('Forecaster Workstation Smoke Tests', () => {
  test('should load the workstation and render the split-screen Monograph layout', async ({ page, isMobile }) => {
    await page.goto('/');

    // Check title contains Forecaster
    await expect(page).toHaveTitle(/Forecaster/i);

    // Verify editorial header
    await expect(page.getByText(/Forecaster\./i).first()).toBeVisible();

    // Verify Left Panel numbered sections
    await expect(page.getByText(/GPX Track/i).first()).toBeVisible();
    await expect(page.getByText(/Pacing & Departure/i)).toBeVisible();
    await expect(page.getByText(/Weather Models/i)).toBeVisible();

    // If mobile, switch to map tab to verify map stage
    if (isMobile) {
      await page.getByRole('button', { name: 'Map', exact: true }).click();
    }

    // Verify Right Stage zero-state prompt
    await expect(page.getByText(/Route Weather Map/i)).toBeVisible();
  });

  test('should load Alpine 45km test route and calculate pacing telemetry', async ({ page }) => {
    await page.goto('/');

    // Click "Load Sample (Alpine 45km)" button
    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await expect(loadAlpineBtn).toBeVisible();
    await loadAlpineBtn.click({ force: true });

    // Verify route loaded in left rail
    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/ETA/i).first()).toBeVisible();
    await expect(page.getByText(/points/i).first()).toBeVisible();

    // Verify Primary CTA is enabled
    const synthesizeBtn = page.getByRole('button', { name: /Generate Forecast/i });
    await expect(synthesizeBtn).toBeEnabled();
  });

  test('should allow manual speed and interval configuration', async ({ page }) => {
    await page.goto('/');

    const decreaseSpeedBtn = page.getByTitle(/Decrease speed/i);
    const increaseSpeedBtn = page.getByTitle(/Increase speed/i);
    await expect(decreaseSpeedBtn).toBeVisible();
    await expect(increaseSpeedBtn).toBeVisible();

    await expect(page.getByRole('button', { name: '2k', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '5k', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '10k', exact: true })).toBeVisible();
  });

  test('should render map HUD controls and basemap selector', async ({ page, isMobile }) => {
    await page.goto('/');

    const loadAlpineBtn = page.getByRole('button', { name: /Load Sample \(Alpine 45km\)/i }).first();
    await loadAlpineBtn.click({ force: true });
    await expect(page.locator('aside').getByText(/45\.0 km/i)).toBeVisible({ timeout: 5000 });

    if (isMobile) {
      await page.getByRole('button', { name: 'Map', exact: true }).click();
    }

    // Check basemap switcher buttons
    await expect(page.getByRole('button', { name: /^Paper$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Dark$/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Satellite$|^Sat$/i })).toBeVisible();

    // Check Map HUD toggle controls (VECTORS & CLOUDS)
    await expect(page.getByRole('button', { name: 'VECTORS', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'CLOUDS', exact: true })).toBeVisible();
  });
});
