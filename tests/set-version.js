/* Browsers keep our files for about 10 minutes, so a page could load with an
   older stylesheet or script. Every page therefore asks for "styles.css?v=…",
   and the version changes whenever any of those files change.
   After changing anything in css/ or js/, run:  node tests/set-version.js
   (node tests/run-tests.js fails if you forget.) */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');

const filesIn = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .flatMap((f) => f.isDirectory() ? filesIn(`${dir}/${f.name}`) : /\.(css|js)$/.test(f.name) ? [`${dir}/${f.name}`] : []).sort();

function version() {
  const hash = crypto.createHash('sha256');
  for (const file of [...filesIn('css'), ...filesIn('js')]) hash.update(file).update(fs.readFileSync(path.join(ROOT, file)));
  return hash.digest('hex').slice(0, 8);
}

const LINK = /((?:href|src)="(?:css|js)\/[^"?]+\.(?:css|js))(?:\?v=[^"]*)?"/g;
const pages = () => fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
const stamped = (html, v) => html.replace(LINK, `$1?v=${v}"`);
const outOfDate = () => pages().filter((f) => { const html = fs.readFileSync(path.join(ROOT, f), 'utf8'); return stamped(html, version()) !== html; });

if (require.main === module) {
  const v = version();
  for (const f of outOfDate()) fs.writeFileSync(path.join(ROOT, f), stamped(fs.readFileSync(path.join(ROOT, f), 'utf8'), v));
  console.log(`Every page now uses version ${v}.`);
}
module.exports = { outOfDate };
