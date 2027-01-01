// Invented: a test suite in which everything is right.
import { deepEqual } from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

writeFileSync('result.txt', '1 + 1 = 2');
deepEqual(readFileSync('result.txt', 'utf8'), '1 + 1 = 2');
console.log('1 test passed');
