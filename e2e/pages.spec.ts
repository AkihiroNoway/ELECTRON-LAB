import { expect, test } from './helpers';

test('カリキュラム全体を表示し、実装済みと未実装を区別する', async ({ page }) => {
  await page.goto('/#/curriculum');
  await expect(page.locator('.world-map .node')).toHaveCount(20);
  await expect(page.locator('.world-map .node.available')).toHaveCount(6);
  await page.getByRole('link', { name: /W07 [^、]+、未実装/ }).click();
  await expect(page.getByText('未実装(Phase 6予定)', { exact: true })).toBeVisible();
});

test('誤概念の学習を、予想から再確認まで進められる', async ({ page }) => {
  await page.goto('/#/review/misconception/current-consumed');
  await page.getByRole('button', { name: 'AもBも同じ。' }).click();
  await page.getByRole('button', { name: '電位', exact: true }).click();
  await expect(page.getByText('抵抗で電位が下がる')).toBeVisible();
  await page.getByRole('link', { name: '実験室で開く' }).click();
  await expect(page.locator('[data-component="A1"] .reading')).toHaveText('2.5 mA');
  await expect(page.locator('[data-component="A2"] .reading')).toHaveText('2.5 mA');
});

const PAGES = ['', 'curriculum', 'lab/preset/bridge', 'mission/M004', 'mission/M008', 'mission/M012', 'lab/preset/rlc', 'mission/M014', 'lab/preset/three-phase', 'field/preset/em-dipole', 'field/preset/em-magnet', 'mission/M018', 'review', 'reference', 'records'];
for (const size of ['small', 'medium', 'large'] as const) {
  test(`文字の大きさ ${size} でも横にはみ出さない`, async ({ page }) => {
    await page.goto('/#/');
    await page.getByLabel('文字の大きさ').selectOption(size);
    for (const path of PAGES) {
      await page.goto(`/#/${path}`);
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
      await expect(page.locator('.katex-error')).toHaveCount(0);
      expect(await page.locator('#root').textContent(), `${path} に数式の記法が残っている`).not.toContain('$');
    }
  });
}
