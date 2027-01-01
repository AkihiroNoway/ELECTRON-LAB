import type { Page } from '@playwright/test';
import { answer, expect, next, record, setValue, test } from './helpers';

const reading = (page: Page, part: string) => page.locator(`[data-component="${part}"] .reading`);
const completed = (page: Page) => expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();
const passed = (page: Page) => expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
const judge = (page: Page) => page.getByRole('button', { name: 'この設計を判定する' }).click();
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
const row = (page: Page, part: string) => page.locator('.ac-panel tbody tr').filter({ has: page.getByRole('rowheader', { name: part }) });

async function predict(page: Page, values: string[]) {
  const inputs = page.locator('.prediction input');
  for (const [i, v] of values.entries()) await inputs.nth(i).fill(v);
  // 予測の前に、結果が画面に出ていない。
  await tab(page, 'フェーザと電力');
  await expect(page.locator('.ac-panel')).toHaveCount(0);
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await expect(page.locator('.ac-panel')).toBeVisible();
  await next(page);
}

test('実効値、フェーザ図、電力を表示し、時間変化に切り替えられる', async ({ page }) => {
  await page.goto('/#/lab/preset/ac-rl');
  await expect(reading(page, 'A1')).toHaveText('14.14 mA rms');
  await tab(page, 'フェーザと電力');
  await expect(row(page, 'V1')).toContainText('0.6');
  await expect(row(page, 'A1')).toContainText('-53.1°');
  await expect(page.locator('.phasor line.vector, .phasor path.vector')).toHaveCount(3);
  await page.getByRole('checkbox', { name: '時刻に合わせて回す' }).check();
  await record(page);
  await tab(page, '測定記録');
  await expect(page.getByRole('columnheader', { name: /A1 位相/ })).toBeVisible();

  // 電源を入れた直後からの時間変化では、瞬時値を表示する。
  await page.getByRole('checkbox', { name: '定常状態' }).uncheck();
  await expect(reading(page, 'A1')).toHaveText('0 A');
  await tab(page, 'フェーザと電力');
  await expect(page.getByText('「定常状態」を選ぶと、フェーザ図と電力を表示します。')).toBeVisible();
});

test('周波数を掃引し、利得と位相のグラフを描く', async ({ page }) => {
  await page.goto('/#/lab/preset/ac-rc');
  await tab(page, '掃引');
  await expect(page.getByText('V1 周波数とOUT 利得の関係(掃引)').first()).toBeVisible();
  await expect(page.getByText('V1 周波数と位相の関係(掃引)').first()).toBeVisible();
});

test('Mission 013: 実効値と位相を測り、RL回路の電流を予測する', async ({ page }) => {
  await page.goto('/#/mission/M013');
  for (const v of ['10', '20', '5']) {
    await setValue(page, 'V1', '振幅(最大値)', v);
    await record(page);
  }
  await next(page);
  await answer(page, '電圧の実効値', '7.07');
  await answer(page, '抵抗の平均電力', '0');
  await expect(page.getByText('向きによらず正である')).toBeVisible();
  await answer(page, '抵抗の平均電力', '0.5');
  await next(page);
  for (const f of ['100', '1k', '1.59k', '10k']) {
    await setValue(page, 'V1', '周波数', f);
    await record(page);
  }
  await next(page);
  await predict(page, ['14.1m', '-53.1']);
  await next(page);
  await page.getByRole('button', { name: /受け取ったエネルギーをすべて返す/ }).click();
  await completed(page);
});

test('Mission 014: 共振周波数を探し、10 kHzだけを取り出す', async ({ page }) => {
  await page.goto('/#/mission/M014');
  for (const f of ['1k', '1.3k', '1.592k', '2k', '3k']) {
    await setValue(page, 'V1', '周波数', f);
    await record(page);
  }
  await next(page);
  await answer(page, '共振周波数', '1.59k');
  await answer(page, 'C1の電圧の実効値', '14.1');
  await next(page);
  await predict(page, ['7.07m', '70.7m']);
  await next(page);
  await judge(page);
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  await setValue(page, 'C1', '静電容量', '27n');
  await setValue(page, 'R1', '抵抗値', '82');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /帯域幅は半分になる/ }).click();
  await completed(page);
});

test('Mission 015: 力率を改善する', async ({ page }) => {
  await page.goto('/#/mission/M015');
  await answer(page, '皮相電力', '200');
  await answer(page, '有効電力', '120');
  await answer(page, '無効電力', '160');
  await next(page);
  for (const c of ['10u', '33u', '51u', '100u']) {
    await setValue(page, 'C1', '静電容量', c);
    await record(page);
  }
  await next(page);
  await predict(page, ['1.2']);
  await next(page);
  await judge(page);
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  await setValue(page, 'C1', '静電容量', '68u');
  await judge(page);
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  await setValue(page, 'C1', '静電容量', '47u');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /電線の損失が減る/ }).click();
  await completed(page);
});
