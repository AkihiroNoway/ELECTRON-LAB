import type { Page } from '@playwright/test';
import { answer, clickPart, dragWire, expect, next, place, record, setValue, test } from './helpers';

const reading = (page: Page, part: string) => page.locator(`[data-component="${part}"] .reading`);
const completed = (page: Page) => expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();

/** グラフ欄の選択肢。グラフの説明文にも同じ語があるため、選択欄に限定する。 */
const axis = (page: Page, label: string) => page.locator('.graph-controls').getByRole('combobox', { name: label });

async function setSwitch(page: Page, name: string, state: string) {
  await clickPart(page, name);
  await page.getByRole('region', { name: '選択した部品' }).getByRole('combobox').first().selectOption(state);
}

/** 指定した2点の間に電圧計を置く。 */
async function probe(page: Page, at: string, ground: string) {
  await place(page, '電圧計', 700, 60);
  await dragWire(page, at, 'VM1.p');
  await dragWire(page, 'VM1.n', ground);
}

async function predict(page: Page, values: string[]) {
  const inputs = page.locator('.prediction input');
  for (const [i, v] of values.entries()) await inputs.nth(i).fill(v);
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await next(page);
}

test('Mission 005: LEDの抵抗を選び、ばらつきのある条件でも合格する', async ({ page }) => {
  await page.goto('/#/mission/M005');
  await expect(page.locator('[data-component="LED1"]')).toContainText('消灯');
  for (const v of ['0.5', '1', '2', '3', '4', '5']) {
    await setValue(page, 'V1', '起電力', v);
    await record(page);
  }
  await expect(page.locator('[data-component="LED1"]')).toContainText('点灯');
  await expect(reading(page, 'A1')).toHaveText('3 mA');
  await next(page);
  await answer(page, '必要な抵抗値', '500');
  await expect(page.getByText('LEDの電圧2 Vを引こう')).toBeVisible();
  await answer(page, '必要な抵抗値', '300');
  await answer(page, '抵抗の消費電力', '30 mW');
  await next(page);
  await setValue(page, 'R1', '抵抗値', '300');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('条件外が1個')).toBeVisible();
  await setValue(page, 'R1', '抵抗値', '330');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await next(page);
  await page.getByRole('button', { name: /よくない。順方向電圧は/ }).click();
  await next(page);
  await answer(page, '実際の電流', '8.46m');
  await answer(page, '比較: 電源5 V', '9.33m');
  await completed(page);
});

test('Mission 006: 2つの法則を、測定と計算で確かめる', async ({ page }) => {
  await page.goto('/#/mission/M006');
  await predict(page, ['12m', '4m', '22m']);
  await setSwitch(page, 'S1', 'true');
  await expect(reading(page, 'A0')).toHaveText('22 mA');
  await record(page);
  await next(page);
  await next(page);
  await answer(page, 'A2とA3へ向かう', '10m');
  await answer(page, '合成抵抗', '545');
  await answer(page, '消費電力の合計', '264m');
  await next(page);
  for (const v of ['1k', '4k', '6k']) {
    await setValue(page, 'R2', '抵抗値', v);
    await record(page);
  }
  await next(page);
  await page.getByRole('button', { name: /変わらない。R1/ }).click();
  await next(page);
  await predict(page, ['7', '5m', '2m']);
  await setSwitch(page, 'S1', 'true');
  await setSwitch(page, 'S2', 'true');
  await expect(reading(page, 'A3')).toHaveText('7 mA');
  await record(page);
  await setValue(page, 'V2', '起電力', '3');
  await expect(reading(page, 'A2')).toHaveText('-2 mA');
  await record(page);
  await next(page);
  await next(page);
  await answer(page, '中央の節点の電位', '5');
  await answer(page, 'R2の電流', '2m');
  await expect(page.getByText('符号が逆です')).toBeVisible();
  await answer(page, 'R2の電流', '-2m');
  await completed(page);
});

test('Mission 007: 値を画面に出さずに、自分で選んだ測定から推定する', async ({ page }) => {
  await page.goto('/#/mission/M007');
  await page.getByRole('button', { name: /1か所。/ }).click();
  await next(page);
  await expect(page.locator('[data-component="RX"]')).toContainText('値は不明');
  await clickPart(page, 'RX');
  await expect(page.getByRole('region', { name: '選択した部品' })).toContainText('値は伏せられています');
  await expect(page.getByRole('region', { name: '選択した部品' }).locator('.readouts')).toHaveCount(0);
  await record(page);
  await expect(page.getByText(/未達成/)).toBeVisible();
  await place(page, '電圧計', 650, 60);
  await dragWire(page, 'RX.a', 'VM1.p');
  await dragWire(page, 'VM1.n', 'RX.b');
  await expect(reading(page, 'VM1')).toHaveText('6.188 V');
  for (const v of ['3', '6', '9']) {
    await setValue(page, 'V1', '起電力', v);
    await record(page);
  }
  await page.getByRole('tab', { name: '掃引' }).click();
  await expect(page.getByText('掃引を使えません')).toBeVisible();
  await expect(page.locator('.lab')).not.toContainText('2.2 kΩ');
  await next(page);
  await answer(page, 'RXの推定値', '2190');
  await next(page);
  await page.getByRole('button', { name: /わずかな読取り誤差/ }).click();
  await next(page);
  await expect(reading(page, 'VM1')).toHaveText('4.286 V');
  await answer(page, '影響を無視', '909k');
  await answer(page, '補正したRX', '1M');
  await completed(page);
});

test('Mission 008: 測定で仮説を絞り、根拠のない正解は合格にしない', async ({ page }) => {
  await page.goto('/#/mission/M008');
  await predict(page, ['6m', '6', '3']);
  await setSwitch(page, 'S1', 'true');
  await expect(reading(page, 'VM2')).toHaveText('3 V');
  await record(page);
  await next(page);

  await expect(reading(page, 'A0')).toHaveText('4 mA');
  await expect(page.locator('.potentials')).toHaveCount(0);
  await page.getByRole('radio', { name: 'R3の断線' }).check();
  await page.getByRole('button', { name: 'この仮説で結論を出す' }).click();
  await expect(page.getByText('同じ測定値になる仮説が他に2個')).toBeVisible();
  await probe(page, 'TP2.t', 'R4.b');
  await expect(reading(page, 'VM1')).toHaveText('0 V');
  await page.getByRole('button', { name: 'この測定で仮説を絞る' }).click();
  await expect(page.locator('.diagnosis-log')).toContainText('5個中1個');
  await page.getByRole('radio', { name: 'R4の断線' }).check();
  await page.getByRole('button', { name: 'この仮説で結論を出す' }).click();
  await expect(page.getByText('VM1は8 Vになるはずだが、測定値は0 Vだった。')).toBeVisible();
  await page.getByRole('radio', { name: 'R3の断線' }).check();
  await page.getByRole('button', { name: 'この仮説で結論を出す' }).click();
  await expect(page.getByText('特定できました。')).toBeVisible();
  await next(page);

  await probe(page, 'TP2.t', 'R4.b');
  await page.getByRole('radio', { name: /R4の抵抗値/ }).check();
  await page.getByRole('button', { name: 'この仮説で結論を出す' }).click();
  await expect(page.getByText('特定できました。')).toBeVisible();
  await next(page);
  await answer(page, 'R4の実際の抵抗値', '3k');
  await next(page);
  await page.getByRole('button', { name: /電源電圧がほぼそのまま/ }).click();
  await completed(page);
});

test('Mission 011: 電源の特性を求め、等価回路と最大電力まで進む', async ({ page }) => {
  await page.goto('/#/mission/M011');
  await expect(page.locator('[data-component="V1"]')).toContainText('値は不明');
  for (const v of ['10', '20', '50', '110']) {
    await setValue(page, 'RL', '抵抗値', v);
    await record(page);
  }
  await page.getByRole('tab', { name: 'グラフ' }).click();
  await axis(page, '横軸').selectOption({ label: 'A1 電流' });
  await axis(page, '縦軸').selectOption({ label: 'VM1 電圧' });
  await axis(page, '系列').selectOption('');
  await expect(page.locator('.slopes')).toContainText('傾き -10 Ω');
  await expect(page.locator('.slopes')).toContainText('切片 6 V');
  await next(page);
  await answer(page, '起電力(', '6');
  await answer(page, '内部抵抗', '10');
  await answer(page, '短絡したと仮定', '0.6');
  await next(page);
  await answer(page, 'テブナン等価電圧', '4');
  await answer(page, 'テブナン等価抵抗', '4k');
  await answer(page, 'ノートン等価電流', '1m');
  await next(page);

  // ノートン等価回路で組み立てる
  await place(page, '直流電流源', 160, 150);
  await setValue(page, 'I1', '電流', '1m');
  await place(page, '抵抗', 260, 150);
  await setValue(page, 'R1', '抵抗値', '4k');
  for (const [a, b] of [['I1.p', 'OUT.t'], ['R1.a', 'OUT.t'], ['I1.n', 'GND1.g'], ['R1.b', 'GND1.g']] as const) await dragWire(page, a, b);
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await next(page);

  await page.getByRole('tab', { name: '掃引' }).click();
  await page.getByLabel('始め').fill('1');
  await page.getByLabel('終わり').fill('100');
  await axis(page, '縦軸').selectOption({ label: 'RL 電力' });
  await expect(page.locator('.sweep .slopes')).toContainText('最大 900 mW(10 Ωのとき)');
  for (const v of ['5', '10', '20']) {
    await setValue(page, 'RL', '抵抗値', v);
    await record(page);
  }
  await page.getByRole('tab', { name: '記録の比較' }).click();
  const row = page.getByRole('row', { name: /RL 抵抗値/ });
  await expect(row).toContainText('10 Ω');
  await expect(row).toContainText('2');
  await next(page);
  await answer(page, '最大の電力を送る', '10');
  await answer(page, 'そのときの負荷の電力', '0.9');
  await answer(page, '効率', '0.9');
  await next(page);
  await page.getByRole('button', { name: /半分が内部で熱になる/ }).click();
  await completed(page);
});

test('掃引で条件を重ねて比べ、誤った範囲は理由を示す', async ({ page }) => {
  await page.goto('/#/lab/preset/max-power');
  await page.getByRole('tab', { name: '掃引' }).click();
  await axis(page, '変える量').selectOption({ label: 'RL 抵抗値' });
  await axis(page, '縦軸').selectOption({ label: 'RL 電力' });
  await page.getByLabel('始め').fill('1');
  await page.getByLabel('終わり').fill('100');
  await axis(page, '重ねる条件').selectOption({ label: 'V1 内部抵抗' });
  await page.getByLabel('値(3個まで)').fill('5, 10, 20');
  await expect(page.locator('.sweep .legend li')).toHaveCount(3);
  await expect(page.locator('.sweep .slopes')).toContainText('最大 1.8 W');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSVで保存' }).click()]);
  expect(file.suggestedFilename()).toMatch(/sweep.*\.csv$/);
  await page.getByLabel('終わり').fill('0.5');
  await expect(page.getByRole('alert')).toContainText('始めの値より大きく');
});
