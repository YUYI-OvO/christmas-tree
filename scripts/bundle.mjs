import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');

const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
const bodyHtml = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8').trim();

const jsModules = [
  'palette.js',
  'landscape.js',
  'photons.js',
  'skyfire.js',
  'music.js',
  'app.js'
];

const publicPagesUrl = process.env.PUBLIC_PAGES_URL || 'https://yuyi-ovo.github.io/christmas-tree/';

const jsCombined = [
  `window.__PUBLIC_PAGES_URL__ = ${JSON.stringify(publicPagesUrl)};`,
  ...jsModules.map((file) => fs.readFileSync(path.join(srcDir, file), 'utf8'))
].join('\n\n');

if (/<\/script/i.test(jsCombined)) {
  throw new Error('Found unescaped </script inside JS bundle!');
}

const faviconHref = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpolygon points='16,2 20,12 30,13 22,20 24,30 16,24 8,30 10,20 2,13 12,12' fill='%23e3c99b'/%3E%3C/svg%3E";

const fullHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#091321" />
  <meta name="description" content="点亮属于你的冬夜代码圣诞树 — 40,200 粒子光树、极光雪山驯鹿夜景、星河展开、夜空烟花与专属祝福贺卡。" />
  <link rel="icon" href="${faviconHref}" />
  <title>点亮属于你的圣诞树 🎄</title>
  <style id="winter-tree-css">
${css}
  </style>
</head>
<body>
${bodyHtml}
  <template id="html-body-template">
${bodyHtml}
  </template>
  <script id="winter-tree-js">
${jsCombined}
  </script>
</body>
</html>
`;

const outPath = path.join(rootDir, 'index.html');
fs.writeFileSync(outPath, fullHtml, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(fullHtml) / 1024).toFixed(1)} KB) with 0 unescaped </script> tags.`);
