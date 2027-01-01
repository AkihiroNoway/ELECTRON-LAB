import { answer, dragWire, expect, explain, next, place, record, setValue, test } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Mission 001～004を順に完了し、履歴と習熟度に反映される', async ({ page }) => {
  test.setTimeout(180_000);

  // Mission 001
  await page.goto('/#/');
  await page.getByRole('link', { name: '始める' }).click();
  await expect(page.locator('[data-component="A1"] .reading')).toHaveText('5 mA');
  await record(page);
  for (const v of ['2', '4', '8']) {
    await setValue(page, 'V1', '起電力', v);
    await record(page);
  }
  await next(page);
  await page.getByRole('textbox', { name: /10 Vのときの電流/ }).fill('10m');
  await page.getByRole('textbox', { name: /抵抗の消費電力/ }).fill('50 mW');
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await next(page);
  await setValue(page, 'V1', '起電力', '10');
  await record(page);
  await next(page);
  await expect(page.getByRole('row', { name: /抵抗の消費電力/ })).toContainText('50 mW');
  await expect(page.getByRole('row', { name: /抵抗の消費電力/ })).toContainText('-50 %');
  await expect(page.getByText('電力は2倍ではなく4倍になる')).toBeVisible();
  await next(page);
  await setValue(page, 'R1', '抵抗値', '2k');
  for (const v of ['2', '6', '10']) {
    await setValue(page, 'V1', '起電力', v);
    await record(page);
  }
  await page.getByRole('tab', { name: 'グラフ' }).click();
  await expect(page.locator('.slopes')).toContainText('傾き 1 mS');
  await expect(page.locator('.slopes')).toContainText('傾き 500 μS');
  await page.getByRole('button', { name: '軸を入れ替える' }).click();
  await expect(page.locator('.slopes')).toContainText('傾き 2 kΩ');
  await next(page);
  await page.getByRole('button', { name: /ヒント1/ }).click();
  await answer(page, '縦軸が電流のときの傾き', '1000');
  await expect(page.getByText('軸の取り方を確認しよう')).toBeVisible();
  await answer(page, '縦軸が電流のときの傾き', '1 mS');
  await answer(page, '縦軸を電圧にしたときの傾き', '1k');
  await next(page);
  await page.getByRole('button', { name: /5 mAより小さい/ }).click();
  await expect(page.getByText('電荷は途中で消えないので')).toBeVisible();
  await page.getByRole('button', { name: /ちょうど5 mA/ }).click();
  await next(page);
  await answer(page, '流れる電流', '50 mA');
  await answer(page, '抵抗の消費電力', '0.6');
  await expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();
  await next(page);
  await explain(page, '電流は電圧に比例する。');

  // Mission 002
  await page.getByRole('link', { name: /次のミッション/ }).click();
  await expect(page.getByRole('heading', { name: '2本つなぐとどうなるか' })).toBeVisible();
  await page.getByRole('button', { name: 'スキップ' }).click();
  await place(page, '抵抗', 380, 90);
  await place(page, '抵抗', 380, 200);
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('未達成の条件があります。')).toBeVisible();
  for (const [a, b] of [['A.t', 'R1.a'], ['A.t', 'R2.a'], ['R1.b', 'B.t'], ['R2.b', 'B.t']] as const) await dragWire(page, a, b);
  await expect(page.locator('[data-component="OM1"] .reading')).toHaveText('50 Ω');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await next(page);
  await next(page);
  await page.getByRole('button', { name: /わずかに小さくなる/ }).click();
  await next(page);
  await expect(page.locator('[data-component="R1"]')).toHaveCount(0);
  await place(page, '抵抗', 260, 130);
  await place(page, '抵抗', 450, 70);
  await place(page, '抵抗', 450, 200);
  for (const [a, b] of [['A.t', 'R1.a'], ['R1.b', 'R2.a'], ['R1.b', 'R3.a'], ['R2.b', 'B.t'], ['R3.b', 'B.t']] as const) await dragWire(page, a, b);
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await next(page);
  await answer(page, '合成抵抗', '200');
  await expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();

  // Mission 003
  await page.getByRole('link', { name: /次のミッション/ }).click();
  await page.getByRole('button', { name: 'スキップ' }).click();
  await expect(page.locator('[data-component="VM1"] .reading')).toHaveText('2 V');
  await record(page);
  for (const v of ['10', '15']) {
    await setValue(page, 'V1', '起電力', v);
    await record(page);
  }
  await next(page);
  await next(page);
  await expect(page.locator('[data-component="VM1"] .reading')).toHaveText('2 V');
  await setValue(page, 'R1', '抵抗値', '30k');
  await setValue(page, 'R2', '抵抗値', '20k');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await expect(page.locator('.design-result')).toContainText('12 kΩ');
  await next(page);
  await answer(page, '出力抵抗', '1.2k');
  await next(page);
  await page.getByRole('button', { name: /1\/10になる/ }).click();
  await expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();

  // Mission 004
  await page.getByRole('link', { name: /次のミッション/ }).click();
  await page.getByRole('textbox', { name: /出力電圧/ }).fill('1.25');
  await page.getByRole('textbox', { name: /負荷に流れる電流/ }).fill('0.625 mA');
  await page.getByRole('button', { name: '予測を記録する' }).click();
  await next(page);
  await page.getByRole('button', { name: '縮小' }).click();
  await place(page, '抵抗', 620, 240);
  await dragWire(page, 'OUT.t', 'R3.a');
  await dragWire(page, 'R3.b', 'GND1.g');
  await expect(page.locator('[data-component="VM1"] .reading')).toHaveText('1.25 V');
  await expect(page.locator('[data-component="A1"] .reading')).toHaveText('1.25 mA');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await next(page);
  await next(page);
  await page.getByRole('button', { name: /全体の抵抗が5 kΩから4 kΩに減った/ }).click();
  await next(page);
  await answer(page, '負荷が1.2 kΩ', '1');
  await answer(page, '負荷が10.8 kΩ', '1.8');
  await next(page);
  await setValue(page, 'R1', '抵抗値', '470');
  await setValue(page, 'R2', '抵抗値', '330');
  await page.getByRole('button', { name: 'この設計を判定する' }).click();
  await expect(page.getByText('合格: すべての条件を満たしています。')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ミッション完了' })).toBeVisible();

  // 履歴は再読み込み後も残る
  await page.goto('/#/');
  await page.reload();
  await expect(page.getByText('4/12')).toBeVisible();
  await expect(page.locator('.figures')).toContainText('Junior Engineer');
  await expect(page.getByText(/直流回路解析: /)).toBeVisible();
  await expect(page.getByRole('link', { name: '電流は抵抗を通過すると消費される' })).toBeVisible();
  await page.getByRole('link', { name: '学習記録' }).click();
  await expect(page.getByRole('cell', { name: /M001 グラフの傾きを読む/ }).first()).toBeVisible();

  // 書き出しと読込み
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSONに書き出す' }).click()]);
  await page.getByTestId('import-file').setInputFiles(await download.path());
  await expect(page.getByText(/件のデータを読み込みました/)).toBeVisible();
  await page.getByTestId('import-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
  await expect(page.getByText('JSONとして読み取れません')).toBeVisible();

  // 復習
  await page.getByRole('link', { name: '復習', exact: true }).click();
  await page.getByRole('button', { name: '予定を早めて全問解く' }).click();
  await answer(page, '抵抗に8 Vを加えると', '400');
  await expect(page.locator('form.numeric').first()).toContainText('正解');
});

test('途中で閉じても、同じ手順と回路から再開できる', async ({ page }) => {
  await page.goto('/#/mission/M003');
  await page.getByRole('button', { name: 'スキップ' }).click();
  await setValue(page, 'V1', '起電力', '9');
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole('heading', { name: '電源電圧を変えて比を調べる' })).toBeVisible();
  await expect(page.locator('[data-component="V1"]')).toContainText('9 V');
  await page.goto('/#/');
  await expect(page.getByRole('link', { name: '再開する' })).toBeVisible();
});
