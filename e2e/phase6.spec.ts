import type { Page } from '@playwright/test';
import { answer, clickPart, dragWire, expect, next, place, record, setValue, test } from './helpers';

const reading = (page: Page, part: string) => page.locator(`[data-component="${part}"] .reading`);
const completed = (page: Page) => expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();
const passed = (page: Page) => expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
const judge = (page: Page) => page.getByRole('button', { name: 'この設計を判定する' }).click();
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).click();

async function setField(page: Page, label: string | RegExp, value: string) {
  const input = page.getByRole('textbox', { name: label });
  await input.fill(value);
  await input.press('Enter');
}

/** 部品の値を順に変えて記録し、次の手順へ進む。 */
async function observe(page: Page, part: string, label: string, values: string[]) {
  for (const v of values) {
    await setValue(page, part, label, v);
    await record(page);
  }
  await next(page);
}

async function predict(page: Page, values: string[]) {
  const inputs = page.locator('.prediction input');
  for (const [i, v] of values.entries()) await inputs.nth(i).fill(v);
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await next(page);
}

test('特性曲線に動作点と負荷線を表示し、温度を変えると電圧が下がる', async ({ page }) => {
  await page.goto('/#/lab/preset/diode');
  await expect(reading(page, 'VM1')).toHaveText('638.1 mV');
  await tab(page, '特性曲線');
  await expect(page.getByText('D1の特性曲線')).toBeVisible();
  await expect(page.getByText('直流の負荷線').first()).toBeVisible();
  await setValue(page, 'D1', '温度', '77');
  await expect(reading(page, 'VM1')).toHaveText(/^54\d\.\d mV$/);

  await page.goto('/#/lab/preset/common-emitter');
  await clickPart(page, 'Q1');
  const inspector = page.getByRole('region', { name: '選択した部品' });
  await expect(inspector).toContainText('活性領域');
  await expect(inspector).toContainText('1.325 mA');
});

test('コンパレータは切り替わる波形を最初に表示し、定常状態では計算できない理由を示す', async ({ page }) => {
  await page.goto('/#/lab/preset/schmitt');
  await expect(page.getByRole('checkbox', { name: '定常状態' })).not.toBeChecked();
  await expect(page.getByText('U1 出力電圧').first()).toBeVisible();
  await page.getByRole('checkbox', { name: '定常状態' }).check();
  await expect(page.getByText('オペアンプの出力が、出せる電圧の範囲を超えます。').first()).toBeVisible();
});

test('トランジスタを置き、3つの端子に配線できる', async ({ page }) => {
  await page.goto('/#/lab');
  await place(page, '直流電圧源', 120, 200);
  await place(page, 'NPNトランジスタ', 320, 200);
  await place(page, '接地(基準電位)', 320, 300);
  for (const [a, b] of [['V1.p', 'Q1.c'], ['V1.n', 'GND1.g'], ['Q1.e', 'GND1.g'], ['Q1.b', 'GND1.g']] as const) await dragWire(page, a, b);
  await clickPart(page, 'Q1');
  await expect(page.getByRole('region', { name: '選択した部品' })).toContainText('遮断');
});

test('Mission 021: 空乏層を観察し、ダイオードの電圧を計算する', async ({ page }) => {
  await page.goto('/#/mission/M021');
  for (const v of ['-5', '-1', '0.4']) {
    await setField(page, /^加える電圧/, v);
    await record(page);
  }
  await next(page);
  await expect(page.locator('[data-measure]')).toHaveCount(0);
  await predict(page, ['860n']);
  await next(page);
  await page.getByRole('button', { name: /^n型側/ }).click();
  await next(page);
  // ここから回路の画面に替わり、場の実験の記録は混ざらない。
  await expect(reading(page, 'A1')).toHaveText('10 mA');
  await expect(page.getByRole('tab', { name: '測定記録(0)' })).toBeVisible();
  await answer(page, '電流が約10 mA', '0.6');
  await expect(page.getByText('電圧を一定とみなしている').first()).toBeVisible();
  await answer(page, '電流が約10 mA', '0.66');
  await answer(page, '電流は何倍', '48');
  await next(page);
  for (const v of ['0', '27', '77']) {
    await setValue(page, 'D1', '温度', v);
    await record(page);
  }
  await completed(page);
});

test('Mission 022: 変動を見積もり、平滑コンデンサを選ぶ', async ({ page }) => {
  await page.goto('/#/mission/M022');
  // 時刻0では出力が0 Vなので、次の充電の直前に合わせて記録する。
  for (const v of ['100u', '330u', '1m']) {
    await setValue(page, 'C1', '静電容量', v);
    await page.getByLabel('時刻', { exact: true }).fill('950');
    await expect(reading(page, 'VM1')).not.toHaveText('0 V');
    await record(page);
  }
  await next(page);
  await predict(page, ['9.34']);
  await next(page);
  await answer(page, '次の充電の直前', '9.11');
  await next(page);
  await judge(page);
  await expect(page.getByText('合格: すべての条件を満たしています。')).toHaveCount(0);
  await setValue(page, 'C1', '静電容量', '470u');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /^充電の間隔が半分/ }).click();
  await completed(page);
});

test('Mission 023: 飽和させるベース抵抗を選ぶ', async ({ page }) => {
  await page.goto('/#/mission/M023');
  await observe(page, 'VIN', '起電力', ['0', '0.8', '1.5', '3.3']);
  await predict(page, ['2.53m', '99m']);
  await next(page);
  await answer(page, '負荷の電流', '57.8m');
  await answer(page, 'Q1で消費される電力', '0.293');
  await next(page);
  await judge(page);
  await expect(page.getByText('合格: すべての条件を満たしています。')).toHaveCount(0);
  await setValue(page, 'RB', '抵抗値', '680');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /^ほぼ0になる/ }).click();
  await completed(page);
});

test('Mission 024: 動作点と増幅率を求め、20倍に合わせる', async ({ page }) => {
  await page.goto('/#/mission/M024');
  await observe(page, 'VS', '振幅(最大値)', ['2m', '10m', '50m']);
  await predict(page, ['1.33m', '47.6']);
  await next(page);
  await answer(page, '増幅率の大きさ', '13.2');
  await next(page);
  await setValue(page, 'RE1', '抵抗値', '220');
  await setValue(page, 'RE', '抵抗値', '780');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /^12 Vの直流電源/ }).click();
  await completed(page);
});

test('Mission 025: 2段に分けて、100倍の増幅を50 kHzまで保つ', async ({ page }) => {
  await page.goto('/#/mission/M025');
  await observe(page, 'R2', '抵抗値', ['5k', '10k', '20k']);
  await predict(page, ['5.3', '0.354m']);
  await next(page);
  await answer(page, '回路の増幅率', '16.6');
  await next(page);
  await judge(page);
  await expect(page.getByText('合格: すべての条件を満たしています。')).toHaveCount(0);

  // U1の出力をOUTから外し、2段目の回路を通す。
  await page.locator('.wire-hit').last().click({ force: true });
  await page.keyboard.press('Delete');
  await place(page, 'オペアンプ', 470, 60);
  await place(page, '抵抗', 470, 30);
  await place(page, '抵抗', 430, 170);
  await expect(page.locator('[data-component="R2"]')).toBeVisible();
  for (const [a, b] of [['U1.o', 'U2.p'], ['R1.a', 'U2.m'], ['R1.b', 'U2.o'], ['R2.a', 'U2.m'], ['R2.b', 'GND1.g'], ['U2.o', 'OUT.t']] as const) await dragWire(page, a, b);
  await setValue(page, 'RF1', '抵抗値', '9k');
  await setValue(page, 'R1', '抵抗値', '9k');
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /^0 Vから離れる/ }).click();
  await completed(page);
});

test('Mission 026: 1 kHzで発振する回路を作る', async ({ page }) => {
  await page.goto('/#/mission/M026');
  await observe(page, 'RF', '抵抗値', ['19k', '20.5k', '22k']);
  await predict(page, ['628u']);
  await next(page);
  await answer(page, '発振の周期', '2.2m');
  await next(page);
  for (const [part, value] of [['RF', '20.5k'], ['R1', '16k'], ['R2', '16k']] as const) await setValue(page, part, '抵抗値', value);
  await judge(page);
  await passed(page);
  await next(page);
  await page.getByRole('button', { name: /^抵抗で失われる分/ }).click();
  await completed(page);
});
