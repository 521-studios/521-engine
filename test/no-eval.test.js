// Security ruling (Devon, 2026-11-10): no runtime code compilation in the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const BANNED = [
  /\beval\s*\(/,
  /\bnew\s+Function\b/,
  /\bFunction\s*\(/,
  /\bset(Timeout|Interval)\s*\(\s*['"`]/,
  /\[\s*['"`]eval['"`]\s*\]/,
  /['"`](node:)?vm['"`]/,
  /\bimport\s*\(/,
];

const hits = (src) => BANNED.filter((re) => re.test(src));

test('the ban catches each pattern', () => {
  for (const bad of ['eval("1")', 'new Function("x")', 'Function("x")()', 'setTimeout("x()", 0)',
    'globalThis["eval"]("1")', "import vm from 'node:vm'", "import('./x.js')"]) {
    assert.ok(hits(bad).length > 0, `not caught: ${bad}`);
  }
  assert.equal(hits('const evaluate = 1; setTimeout(fn, 0);').length, 0);
});

test('src/ and pf2e/ (its records included) never compile code at runtime', () => {
  for (const d of ['../src/', '../pf2e/']) {
    const dir = new URL(d, import.meta.url);
    for (const file of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'))) {
      assert.deepEqual(hits(readFileSync(new URL(file, dir), 'utf8')), [], `${d}${file}`);
    }
  }
});
