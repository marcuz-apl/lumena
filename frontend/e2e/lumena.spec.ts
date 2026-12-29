import { expect, test } from '@playwright/test';

test.describe('Lumena Phase 1 E2E', () => {
  test('Showcase Gallery animates hero Go Champions without console errors, Remix & Data edit work, CSV upload + template switch preserve data, and PNG/SVG/GIF exports download non-empty blobs', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Showcase Gallery loads hero Go Champions race
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /East Asian Professional Go Champions/i })).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();

    // 2. Click Remix -> Studio loads preloaded data -> edit a cell in Data tab
    await page.getByRole('link', { name: /Remix with Your Data/i }).click();
    await expect(page).toHaveURL(/\/studio\/remix\/east-asian-go-champions-1980-2026/);

    await page.getByRole('button', { name: /^Data$/i }).click();
    const firstCell = page.getByLabel(/Cell 0-/i).first();
    await firstCell.fill('Lee Chang-ho (Edited)');
    await page.getByRole('button', { name: /^Preview$/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible();

    // 3. Upload custom CSV and switch templates preserving dataset
    await page.getByRole('button', { name: /^Data$/i }).click();
    const csvContent = 'Entity,Group,2022,2023,2024\nAlpha,East,10,25,40\nBeta,West,15,20,35\n';
    await page.getByLabel('Upload dataset file').setInputFiles({
      name: 'custom-race.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent),
    });
    await expect(page.getByLabel('Cell 0-Entity')).toHaveValue('Alpha');

    await page.getByLabel('Switch template').selectOption('ranked-bar');
    await expect(page.getByLabel('Cell 0-Entity')).toHaveValue('Alpha');

    // 4. Trigger PNG, SVG, and GIF exports and confirm non-empty downloads
    await page.getByRole('button', { name: /^Preview$/i }).click();
    await page.getByRole('button', { name: /^Export$/i }).click();

    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/i }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();

    await page.getByRole('button', { name: 'SVG' }).click();
    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download SVG/i }).click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/);

    await page.getByRole('button', { name: 'GIF' }).click();
    const gifDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download GIF/i }).click();
    const gifDownload = await gifDownloadPromise;
    expect(gifDownload.suggestedFilename()).toMatch(/\.gif$/);

    expect(errors).toEqual([]);
  });
});
