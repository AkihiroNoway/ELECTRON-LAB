import type { Page } from '@playwright/test';
import { answer, expect, next, record, test } from './helpers';

const measure = (page: Page, key: string) => page.locator(`[data-measure="${key}"] dd`);
const completed = (page: Page) => expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();
const passed = (page: Page) => expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
const judge = (page: Page) => page.getByRole('button', { name: 'この設計を判定する' }).click();
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();

async function setField(page: Page, label: string, value: string) {
  const input = page.getByRole('textbox', { name: label, exact: true });
  await input.fill(value);
  await input.press('Enter');
}

async function observe(page: Page, label: string, values: string[]) {
  for (const v of values) {
    await setField(page, label, v);
    await record(page);
  }
  await next(page);
}

async function predict(page: Page, values: string[]) {
  // 予測の前に、測定値と時間の操作が画面に出ていない。
  await expect(page.getByText('予測を記録すると、測定値を見られます。')).toBeVisible();
  await expect(page.locator('[data-measure]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '再生' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '現在の値を記録' })).toBeDisabled();
  const inputs = page.locator('.prediction input');
  for (const [i, v] of values.entries()) await inputs.nth(i).fill(v);
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await expect(page.locator('[data-measure]').first()).toBeVisible();
  await next(page);
}

test('電荷をドラッグと矢印キーで動かし、元に戻し、保存して開き直せる', async ({ page }) => {
  await page.goto('/#/field/preset/em-dipole');
  await expect(measure(page, 'V')).toHaveText('0 V');
  const q1 = page.locator('[data-body="q1"]');
  const box = (await q1.locator('circle').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect(measure(page, 'V')).not.toHaveText('0 V');
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(measure(page, 'V')).toHaveText('0 V');

  await page.locator('[data-body="probe"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('textbox', { name: '測定点 x' })).toHaveValue('10 mm');
  await setField(page, '測定点 x', '100 V');
  await expect(page.getByRole('alert')).toBeVisible();

  await page.getByRole('button', { name: '電荷を追加' }).click();
  await expect(page.locator('[data-body]')).toHaveCount(4);
  await page.getByRole('textbox', { name: '実験の名前' }).fill('3つの電荷');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('「3つの電荷」を保存しました。')).toBeVisible();
  await page.getByRole('link', { name: '1つの点電荷' }).click();
  await expect(page.locator('[data-body]')).toHaveCount(2);
  await page.getByRole('link', { name: '3つの電荷' }).click();
  await expect(page.locator('[data-body]')).toHaveCount(4);
});

test('磁石を動かすと、磁束が最大の時刻に起電力が0になる', async ({ page }) => {
  await page.goto('/#/field/preset/em-magnet');
  await page.getByLabel('時刻', { exact: true }).fill('400');
  await expect(page.getByTestId('lenz')).toContainText('反時計回り');
  await page.getByLabel('時刻', { exact: true }).fill('500');
  await expect(measure(page, 'flux')).toHaveText('12.57 μWb');
  await expect(measure(page, 'emf')).toHaveText('0 V');
  await page.getByRole('button', { name: '最初へ' }).click();
  await page.getByRole('button', { name: '再生' }).click();
  await expect(page.getByTestId('time')).not.toHaveText('t = 0 s');
  await page.getByRole('button', { name: '一時停止' }).click();
});

test('計算できない条件では理由を示し、適用範囲を超えると警告する', async ({ page }) => {
  await page.goto('/#/field/preset/em-charge');
  await setField(page, '測定点 x', '0');
  await expect(measure(page, 'E')).toHaveText('測定不能');
  await expect(page.getByText('大きさのない点では値が決まりません').first()).toBeVisible();
  await page.goto('/#/field/preset/em-selector');
  await setField(page, '電場(上向きが正)', '1 MV/m');
  await expect(page.getByTestId('field-status')).toContainText('光速の10 %');
  await tab(page, '計算の根拠');
  await expect(page.getByText('無視した現象', { exact: true })).toBeVisible();
});

test('Mission 016: 電場を測って予測し、打ち消す', async ({ page }) => {
  await page.goto('/#/mission/M016');
  await observe(page, '測定点 x', ['5 cm', '10 cm', '20 cm']);
  await predict(page, ['449', '89.9']);
  await next(page);
  await page.getByRole('button', { name: '電位は0だが、電場があるので右向きの力を受ける' }).click();
  await next(page);
  await answer(page, '2つの電荷の間に働く力の大きさ', '21.6 uN');
  await answer(page, '半径3 cmの球面を貫く電束', '226');
  await next(page);
  await judge(page);
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  const q2 = page.locator('[data-body="q2"]');
  await q2.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown');
  await expect(page.getByText('条件を変更したため、再判定が必要です')).toBeVisible();
  await judge(page);
  await passed(page);
  await completed(page);
  // 作業中の配置は、開き直しても残る。
  await page.waitForTimeout(600);
  await page.reload();
  await expect(measure(page, 'E')).toHaveText('0 V/m');
});

test('Mission 017: 直線電流の磁場と力を予測し、磁場を打ち消す', async ({ page }) => {
  await page.goto('/#/mission/M017');
  await observe(page, '測定点 x', ['5 cm', '10 cm', '20 cm']);
  await predict(page, ['53.3 uT', '200 uN/m']);
  await next(page);
  await page.getByRole('button', { name: /ほとんど打ち消し合い/ }).click();
  await next(page);
  await answer(page, '円周に沿った磁場の合計', '7.54 uT·m');
  await next(page);
  await page.getByRole('button', { name: 'I2: 5 A' }).click();
  await setField(page, 'I2の電流', '10');
  await setField(page, 'I2の位置 y', '0');
  await judge(page);
  await passed(page);
  await completed(page);
});

test('Mission 018: 半径を予測し、炭素12と炭素14を分ける', async ({ page }) => {
  await page.goto('/#/mission/M018');
  await observe(page, '初速', ['5e5', '1e6', '2e6']);
  await predict(page, ['10.4 cm', '328 ns']);
  await next(page);
  await page.getByRole('button', { name: /速さは変わらず/ }).click();
  await next(page);
  await answer(page, '直進する電子の速さ', '1e6');
  await next(page);
  await judge(page);
  await expect(page.getByText('試験条件: 炭素14のイオン(14.003 u)')).toBeVisible();
  await setField(page, '磁場(手前向きが正)', '0.1');
  await expect(measure(page, 'landing')).toHaveText('248.7 mm');
  await judge(page);
  await passed(page);
  await completed(page);
});

test('Mission 019: 起電力を予測し、発電機を設計する', async ({ page }) => {
  await page.goto('/#/mission/M019');
  await observe(page, '磁石の速さ', ['0.5', '1', '2']);
  await predict(page, ['129.5 mV', '12.57 uWb']);
  await next(page);
  await page.getByRole('button', { name: /磁束の変化が一瞬止まるので/ }).click();
  await next(page);
  await page.getByRole('button', { name: '磁石を押し返す向き' }).click();
  await next(page);
  await answer(page, '起電力の最大値', '62.8');
  await answer(page, '起電力の実効値', '44.4');
  await next(page);
  await expect(page.getByRole('textbox', { name: '磁場 (固定)' })).toBeDisabled();
  await setField(page, 'コイルの面積', '0.02');
  await setField(page, 'コイルの巻数', '75');
  await judge(page);
  await passed(page);
  await completed(page);
});

test('Mission 020: 波長を予測し、アンテナの基板を選ぶ', async ({ page }) => {
  await page.goto('/#/mission/M020');
  await observe(page, '周波数', ['500 MHz', '1 GHz', '2 GHz']);
  await predict(page, ['2e8', '8.33 cm']);
  await next(page);
  await page.getByRole('button', { name: /電磁場の変化が伝わり/ }).click();
  await next(page);
  await answer(page, '磁場の振幅', '0.2 uT');
  await answer(page, '1 m²を通る平均の電力', '4.78');
  await next(page);
  await setField(page, '媒質の比誘電率', '4');
  await setField(page, '周波数', '1.5 GHz');
  await judge(page);
  await passed(page);
  await completed(page);
});
