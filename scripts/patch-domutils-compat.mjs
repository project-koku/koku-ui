#!/usr/bin/env node
/**
 * domutils@4 stopped re-exporting isTag/isText/… from domhandler.
 * css-select still expects those on the default adapter object used by
 * html-webpack-plugin → pretty-error → renderkid. Re-attach them after install
 * so the CVE pin (overrides.domutils = 4.1.2) stays compatible.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let domutilsDir;
try {
  domutilsDir = path.dirname(require.resolve('domutils/package.json'));
} catch {
  // package.json may be export-blocked; resolve main then walk up
  try {
    const main = require.resolve('domutils');
    domutilsDir = path.dirname(main);
    while (domutilsDir !== '/' && !fs.existsSync(path.join(domutilsDir, 'package.json'))) {
      domutilsDir = path.dirname(domutilsDir);
    }
  } catch {
    console.warn('[patch-domutils-compat] domutils not installed; skip');
    process.exit(0);
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(domutilsDir, 'package.json'), 'utf8'));
if (!String(pkg.version).startsWith('4.')) {
  console.warn(`[patch-domutils-compat] unexpected domutils@${pkg.version}; skip`);
  process.exit(0);
}

const marker = '/* koku-ui:domutils-compat */';
const targets = [
  path.join(domutilsDir, 'dist', 'index.js'),
  path.join(domutilsDir, 'dist', 'esm', 'index.js'),
].filter((f) => fs.existsSync(f));

const cjsSnippet = `
${marker}
import { hasChildren, isCDATA, isComment, isDocument, isTag, isText } from "domhandler";
export { hasChildren, isCDATA, isComment, isDocument, isTag, isText };
`;

// dist/index.js is ESM (export * from ...). Append re-exports.
for (const file of targets) {
  const src = fs.readFileSync(file, 'utf8');
  if (src.includes(marker)) {
    console.log(`[patch-domutils-compat] already patched ${path.relative(process.cwd(), file)}`);
    continue;
  }
  if (!src.includes('export *')) {
    console.warn(`[patch-domutils-compat] unexpected format in ${file}; skip`);
    continue;
  }
  fs.writeFileSync(file, `${src.trimEnd()}\n${cjsSnippet}`);
  console.log(`[patch-domutils-compat] patched ${path.relative(process.cwd(), file)}`);
}
