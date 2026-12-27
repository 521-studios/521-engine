#!/usr/bin/env node
// Times bench/character.js in Node (doc 14 §9). JSON out; see bench/character.js.
import { performance } from 'node:perf_hooks';
import { run } from '../bench/character.js';

console.log(JSON.stringify({ where: `node ${process.version}`, ...run({ now: () => performance.now() }) }, null, 2));
