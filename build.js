// Folds the source files into one self-contained page: docs/index.html
import { readFileSync, writeFileSync } from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const font = f => `data:font/woff2;base64,${readFileSync(new URL(`src/fonts/${f}`, import.meta.url)).toString('base64')}`;
const js = ['engine', 'calibration', 'checks', 'data', 'lab', 'rooms', 'app']
  .map(f => read(`src/${f}.js`).replace(/^import[\s\S]*?from '[^']+';\n/gm, '').replace(/^export \{.*\};\n/gm, '').replace(/^export /gm, ''))
  .join('\n').replace(/<\/script/g, '<\\/script');
const css = read('src/style.css').replace(/url\(fonts\/([^)]+)\)/g, (_, f) => `url(${font(f)})`);
const html = read('src/index.html').replace('/*CSS*/', () => css).replace('/*SIGN*/', () => read('src/signature.js').replace(/<\/script/g, '<\\/script')).replace('/*JS*/', () => js);
writeFileSync(new URL('docs/index.html', import.meta.url), html);
writeFileSync(new URL('docs/.nojekyll', import.meta.url), '');
console.log(`docs/index.html ${(html.length / 1024).toFixed(0)} KB`);
