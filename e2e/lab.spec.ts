import { clickPart, dragWire, expect, place, record, setValue, test } from './helpers';

test('空の状態から回路を組み立て、測定し、保存して読み戻せる', async ({ page }) => {
  await page.goto('/#/lab');
  await expect(page.getByTestId('sim-status')).toContainText('部品がありません');

  await place(page, '直流電圧源', 160, 200);
  await place(page, '抵抗', 330, 100);
  await place(page, '接地(基準電位)', 160, 320);
  await expect(page.getByTestId('sim-status')).toContainText('配線された部品がありません');

  await dragWire(page, 'V1.p', 'R1.a');
  await dragWire(page, 'R1.b', 'V1.n');
  await expect(page.getByTestId('sim-status')).toContainText('基準電位(接地)が接続されていません');
  await dragWire(page, 'V1.n', 'GND1.g');
  await expect(page.getByTestId('sim-status')).toContainText('計算済み');

  await setValue(page, 'V1', '起電力', '12');
  await setValue(page, 'R1', '抵抗値', '2.4k');
  const inspector = page.getByRole('region', { name: '選択した部品' });
  await expect(inspector).toContainText('5 mA');
  await expect(inspector).toContainText('60 mW');

  await setValue(page, 'R1', '抵抗値', '-5');
  await expect(inspector.getByRole('alert')).toContainText('範囲');
  await expect(inspector).toContainText('5 mA');

  await page.getByLabel('回路の名前').fill('自作の回路');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('「自作の回路」を保存しました。')).toBeVisible();
  await record(page);
  await expect(page.getByRole('tab', { name: '測定記録(1)' })).toBeVisible();

  await page.getByRole('button', { name: '回路を空にする' }).click();
  await expect(page.locator('[data-component="R1"]')).toHaveCount(0);
  await page.reload();
  await page.getByRole('link', { name: '自作の回路' }).click();
  await expect(page.locator('[data-component="R1"]')).toContainText('2.4 kΩ');
  await expect(page.getByTestId('wire')).toHaveCount(3);
  await expect(page.getByTestId('sim-status')).toContainText('計算済み');
});

test('移動、回転、元に戻す、削除をキーボードとマウスで行える', async ({ page }) => {
  await page.goto('/#/lab/preset/divider');
  const r1 = page.locator('[data-component="R1"]');
  const start = await r1.getAttribute('transform');
  const readings = page.locator('[data-component="VM1"] .reading');
  await expect(readings).toHaveText('2 V');

  const box = (await r1.locator('.hit').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 40, { steps: 6 });
  await page.mouse.up();
  expect(await r1.getAttribute('transform')).not.toBe(start);
  await expect(readings).toHaveText('2 V');

  await page.keyboard.press('Control+z');
  expect(await r1.getAttribute('transform')).toBe(start);
  await page.keyboard.press('r');
  await expect(readings).toHaveText('2 V');
  await page.keyboard.press('Delete');
  await expect(r1).toHaveCount(0);
  await expect(readings).toHaveText('0 V');
  await page.keyboard.press('Control+z');
  await expect(r1).toHaveCount(1);
  await expect(readings).toHaveText('2 V');

  await clickPart(page, 'R1');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(page.locator('[data-component="R3"]')).toHaveCount(1);
});

test('配線の途中へ接続すると接続点ができ、交差しただけでは接続しない', async ({ page }) => {
  await page.goto('/#/lab/preset/ohm');
  await page.getByRole('button', { name: '縮小' }).click();
  const box = (await page.getByTestId('canvas').boundingBox())!;
  await place(page, '抵抗', box.width / 2, box.height - 40);
  await expect(page.getByTestId('sim-status')).toContainText('R2はどこにも配線されていません');

  const terminal = (await page.locator('[data-terminal="R2.a"]').boundingBox())!;
  await page.mouse.click(terminal.x + terminal.width / 2, terminal.y + terminal.height / 2);
  // V1の負極から接地へ下りる配線の中ほどをクリックする。
  const n = (await page.locator('[data-terminal="V1.n"]').boundingBox())!;
  const g = (await page.locator('[data-terminal="GND1.g"]').boundingBox())!;
  await page.mouse.click(n.x + n.width / 2, (n.y + g.y + n.height) / 2);
  await expect(page.locator('[data-component="J1"]')).toHaveCount(1);
  await expect(page.getByTestId('sim-status')).toContainText('R2の端子2が未接続です');
});

test('異常な回路では値を出さず、原因と対処を表示する', async ({ page }) => {
  await page.goto('/#/lab/preset/ohm');
  await expect(page.getByTestId('sim-status')).toContainText('計算済み');
  await dragWire(page, 'V1.p', 'V1.n');
  await expect(page.getByTestId('sim-status')).toContainText('理想電圧源が短絡しています');
  await expect(page.locator('[data-component="A1"] .reading')).toHaveText('--');
  await expect(page.getByRole('button', { name: '現在の値を記録' })).toBeDisabled();
  await expect(page.locator('body')).not.toContainText(/NaN|Infinity/);
  await page.getByRole('tab', { name: /診断/ }).click();
  await expect(page.locator('.diagnostics')).toContainText('発火の危険');
  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-component="A1"] .reading')).toHaveText('5 mA');
});

test('部品をドラッグして配置できる', async ({ page }) => {
  await page.goto('/#/lab');
  await page
    .getByRole('region', { name: '部品ライブラリ' })
    .getByRole('button', { name: '抵抗', exact: true })
    .dragTo(page.getByTestId('canvas'), { targetPosition: { x: 300, y: 200 } });
  await expect(page.locator('[data-component="R1"]')).toHaveCount(1);
});
