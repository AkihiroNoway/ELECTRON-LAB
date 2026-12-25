import { expect, test as base, type Page } from '@playwright/test';

/** 画面のエラーとコンソールの警告が1件でもあれば失敗させる。 */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
    await use(page);
    expect(problems).toEqual([]);
  },
});
export { expect };

export async function dragWire(page: Page, from: string, to: string): Promise<void> {
  const center = async (id: string) => {
    const box = (await page.locator(`[data-terminal="${id}"]`).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const a = await center(from);
  const b = await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y);
  await page.mouse.up();
}

export async function place(page: Page, name: string, x: number, y: number): Promise<void> {
  await page.getByRole('region', { name: '部品ライブラリ' }).getByRole('button', { name, exact: true }).click();
  await page.getByTestId('canvas').click({ position: { x, y } });
}

/** 部品の中央をクリックする。記号の図形が重なるため、要素ではなく座標を指定する。 */
export async function clickPart(page: Page, component: string): Promise<void> {
  const box = (await page.locator(`[data-component="${component}"] .hit`).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function setValue(page: Page, component: string, label: string, value: string): Promise<void> {
  await clickPart(page, component);
  const input = page.getByRole('region', { name: '選択した部品' }).getByLabel(label, { exact: true });
  await input.fill(value);
  await input.press('Enter');
}

export const record = (page: Page) => page.getByRole('button', { name: '現在の値を記録' }).click();
export async function next(page: Page): Promise<void> {
  const current = page.locator('.steps [aria-current="step"]');
  const before = await current.innerText();
  await page.getByRole('button', { name: '次へ', exact: true }).click();
  await expect(current).not.toHaveText(before);
  // 次の手順の回路は端末内の保存領域から非同期に読み込まれる。
  await page.waitForTimeout(200);
}

export async function answer(page: Page, prompt: string | RegExp, value: string): Promise<void> {
  const form = page.locator('form.numeric').filter({ hasText: prompt });
  await form.getByRole('textbox').fill(value);
  await form.getByRole('button', { name: '答え合わせ' }).click();
}

export async function explain(page: Page, text: string): Promise<void> {
  await page.getByLabel('自分の説明').fill(text);
  await page.getByRole('button', { name: '説明を保存して自己評価する' }).click();
  await expect(page.getByRole('heading', { name: '自己評価' })).toBeVisible();
}
