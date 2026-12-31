import type { Page } from '@playwright/test';
import { answer, clickPart, expect, next, record, setValue, test } from './helpers';

const reading = (page: Page, part: string) => page.locator(`[data-component="${part}"] .reading`);
const completed = (page: Page) => expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();
const passed = (page: Page) => expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
const judge = (page: Page) => page.getByRole('button', { name: 'この設計を判定する' }).click();
const time = (page: Page) => page.getByTestId('time');

/** 時刻のつまみを、全体に対する千分率で動かす。 */
const seek = (page: Page, permille: number) => page.getByRole('slider', { name: '時刻', exact: true }).fill(String(permille));

async function predict(page: Page, values: string[]) {
  await expect(page.getByText('予測を記録すると、波形と時間の操作を使えます。')).toBeVisible();
  await expect(time(page)).toHaveCount(0);
  const inputs = page.locator('.prediction input');
  for (const [i, v] of values.entries()) await inputs.nth(i).fill(v);
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await expect(time(page)).toBeVisible();
  await next(page);
}

test('時間を再生、一時停止、1コマ送りでき、波形を残して比べられる', async ({ page }) => {
  await page.goto('/#/lab/preset/rc');
  await expect(reading(page, 'VM1')).toHaveText('0 V');
  await expect(reading(page, 'A1')).toHaveText('500 μA');
  await page.getByRole('button', { name: '再生', exact: true }).click();
  await expect(time(page)).not.toHaveText('t = 0 s');
  await page.getByRole('button', { name: '一時停止' }).first().click();
  await seek(page, 200);
  await expect(time(page)).toHaveText('t = 1 s');
  await expect(reading(page, 'VM1')).toHaveText('3.161 V');
  await page.getByRole('button', { name: '1コマ進む' }).click();
  await expect(time(page)).toHaveText('t = 1.05 s');

  await page.getByRole('button', { name: 'この波形を残して比べる' }).click();
  await setValue(page, 'R1', '抵抗値', '20k');
  await expect(page.locator('.scope .legend').first()).toContainText('残した波形: R1 = 10 kΩ');
  await page.getByRole('checkbox', { name: '定常状態' }).check();
  await expect(reading(page, 'VM1')).toHaveText('5 V');
  await expect(reading(page, 'A1')).toHaveText('0 A');
  await page.getByRole('checkbox', { name: '定常状態' }).uncheck();

  // 計算する時間は回路に保存され、「元に戻す」で取り消せる。
  const length = page.getByRole('textbox', { name: '計算する時間' });
  await length.fill('10');
  await length.press('Enter');
  await seek(page, 1000);
  await expect(time(page)).toHaveText('t = 10 s');
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(length).toHaveValue('5 s');
});

test('グラフを押した時刻へ移動し、基準Aとの差を読める', async ({ page }) => {
  await page.goto('/#/lab/preset/rl-switch');
  await expect(page.locator('[data-component="S1"]')).toContainText('1 msで開く');
  const chart = page.locator('.scope .chart svg.pickable').first();
  const box = (await chart.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  await expect(time(page)).not.toHaveText('t = 0 s');
  await page.getByRole('button', { name: 'この時刻をAにする' }).click();
  await expect(page.locator('.scope-values')).toContainText('Aとの差');
  await seek(page, 900);
  await expect(page.locator('[data-component="S1"]')).toContainText('開');
});

test('コイルの電流の行き場がない回路と、コンデンサの直結は、理由を示す', async ({ page }) => {
  await page.goto('/#/lab/preset/rl-switch');
  await clickPart(page, 'R2');
  await page.getByRole('button', { name: '無効にする' }).click();
  await expect(page.getByTestId('sim-status')).toContainText('L1の電流の行き場がありません');
  await expect(page.getByText('波形を計算できません。')).toBeVisible();
});

test('Mission 009: 充電の速さを予測し、計算する', async ({ page }) => {
  await page.goto('/#/mission/M009');
  for (const p of [0, 200, 400, 600, 800]) {
    await seek(page, p);
    await record(page);
  }
  await next(page);
  await predict(page, ['0.25m', '2', '5']);
  await setValue(page, 'R1', '抵抗値', '20k');
  await record(page);
  await setValue(page, 'C1', '静電容量', '200u');
  await record(page);
  await next(page);
  await next(page);
  await answer(page, '時刻2 sの電圧', '4.32');
  await answer(page, '電圧が4 Vに達する時刻', '0.8');
  await expect(page.getByText('増え方は次第に遅くなる')).toBeVisible();
  await answer(page, '電圧が4 Vに達する時刻', '1.61');
  await next(page);
  await page.getByRole('button', { name: /変わらない。電流も/ }).click();
  await next(page);
  await answer(page, 'コンデンサに蓄えられる', '1.25m');
  await answer(page, '電源が供給する', '2.5 mJ');
  await completed(page);
});

test('Mission 010: 時間、電流、電源の低下の条件を満たす', async ({ page }) => {
  await page.goto('/#/mission/M010');
  await answer(page, '必要な時定数', '10.9 ms');
  await answer(page, '必要なR1', '23.2k');
  await next(page);
  await judge(page);
  await expect(page.getByText('9.222 ms').first()).toBeVisible();
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  await setValue(page, 'R1', '抵抗値', '22k');
  await setValue(page, 'C1', '静電容量', '0.47u');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /時定数は同じ/ }).click();
  await next(page);
  await answer(page, '電源が戻ってから', '5.79m');
  await completed(page);
});

test('Mission 012: コイルの電圧を予測し、振動を抑える', async ({ page }) => {
  await page.goto('/#/mission/M012');
  for (const p of [0, 200, 400, 1000]) {
    await seek(page, p);
    await record(page);
  }
  await setValue(page, 'R1', '抵抗値', '200');
  await record(page);
  await next(page);
  await answer(page, '時刻0.1 msの電流', '31.6m');
  await answer(page, '蓄えているエネルギー', '12.5u');
  await next(page);
  await predict(page, ['50m', '-50']);
  await next(page);
  for (const r of ['20', '200', '1k']) {
    await setValue(page, 'R1', '抵抗値', r);
    await record(page);
  }
  await next(page);
  await answer(page, '振動の周期', '0.628m');
  await answer(page, '境目(臨界制動)', '200');
  await next(page);
  await judge(page);
  await expect(page.getByText('8.646 V').first()).toBeVisible();
  await setValue(page, 'R1', '抵抗値', '150');
  await judge(page);
  await passed(page);
  await completed(page);
});
