// dist-single/ の JS と CSS を1つのHTMLへ埋め込み、サーバーなしで開けるファイルを作る。
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../dist-single/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let html = readFileSync(join(dir, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, file) => {
  const css = readFileSync(join(dir, file), 'utf8');
  return `<style>${css.replaceAll('</style', '<\\/style')}</style>`;
});
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, file) => {
  const js = readFileSync(join(dir, file), 'utf8');
  return `<script type="module">${js.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')}</script>`;
});

if (/(?:src|href)="\.\//.test(html)) {
  throw new Error('埋め込まれていない外部ファイルが残っています。');
}
writeFileSync(join(dir, 'electron-lab.html'), html);
rmSync(join(dir, 'assets'), { recursive: true, force: true });
rmSync(join(dir, 'index.html'));
console.log('dist-single/electron-lab.html を作成しました。');
