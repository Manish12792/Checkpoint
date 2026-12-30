import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlatforms } from '../src/utils/platforms.js';

test('platform aliases share one slot and current platforms come first', () => {
  const names = normalizePlatforms([
    'PlayStation 3', 'PC (Microsoft Windows)', ' Xbox Series S/X ', 'PS4', 'pc',
    'PlayStation 4', 'Xbox Series X|S', 'PlayStation 5', 'ps5', 'XBOX SERIES X/S'
  ]);
  assert.deepEqual(names, ['PS5', 'PS4', 'Xbox Series X|S', 'PC', 'PS3']);
});

test('unknown platform names keep the first spelling and relative order', () => {
  assert.deepEqual(normalizePlatforms(['Linux', '', 'Mac', ' linux ', null]), ['Linux', 'Mac']);
  assert.deepEqual(normalizePlatforms(), []);
});
