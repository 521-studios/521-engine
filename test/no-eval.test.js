// Security ruling (Devon, 2026-11-10): no runtime code compilation in the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const BANNED = [/\beval\s*\(/, /\bnew\s+Function\b/, /\bFunction\s*\(/, /\bset(Timeout|Interval)\s*\(\s*['"`]/];

test('src/ never compiles code at runtime', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const file of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    for (const re of BANNED) assert.doesNotMatch(src, re, `${file} matches ${re}`);
  }
});
