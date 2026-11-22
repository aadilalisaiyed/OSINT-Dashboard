import { test, expect } from '@playwright/test';
test('complete fixture-only investigation workflow and responsive layout', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Investigate. Analyze. Uncover.' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await page.screenshot({
    path: `outputs/atlasosint-landing-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Launch dashboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Investigation overview' })).toBeVisible();
  await page.getByRole('link', { name: 'New investigation', exact: true }).last().click();
  await page.getByLabel('Domain identifier').fill('example.com');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start investigation' }).click();
  await expect(page).toHaveURL(/\/investigations\/[\w-]+$/);
  await expect(page.getByText('Source query completed.')).toBeVisible();
  await expect(
    page.getByText('Fixture DNS — test data only', { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  await expect(
    page.getByRole('img', { name: 'Interactive evidence-backed relationship graph' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('button', { name: 'Fit graph', exact: true }).click();
  await page
    .getByLabel('Inspect a connection or entity')
    .selectOption({ label: 'ip: 192.0.2.1' });
  await expect(
    page.getByRole('heading', { name: 'Entity details', exact: true }),
  ).toBeVisible();
  await page
    .getByLabel('Inspect a connection or entity')
    .selectOption({ label: 'resolves_to: 192.0.2.1' });
  await expect(
    page.getByRole('heading', { name: 'Relationship details', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `outputs/atlasosint-graph-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Scan completed', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Findings', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Informational', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Evidence', exact: true }).click();
  await expect(page.getByRole('cell').filter({ hasText: '192.0.2.1' }).first()).toBeVisible();
  await page.getByLabel('Search evidence').fill('no-match');
  await expect(page.getByRole('heading', { name: 'No matching evidence' })).toBeVisible();
  await page.getByLabel('Search evidence').fill('192.0.2.1');
  await expect(page.getByRole('cell').filter({ hasText: '192.0.2.1' }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Evidence', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/atlasosint-.*\.json/);
  await page.getByRole('button', { name: 'Rescan', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Rescan', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByText('2 executions preserved')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await page.screenshot({
    path: `outputs/atlasosint-workspace-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Delete investigation', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Delete investigation', exact: true }).last().click();
  await expect(page).toHaveURL('/investigations');
  expect(errors).toEqual([]);
});
