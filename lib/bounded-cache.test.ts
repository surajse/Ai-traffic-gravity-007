import assert from 'node:assert/strict';
import test from 'node:test';
import { BoundedTtlCache } from './bounded-cache';

test('BoundedTtlCache rejects invalid maxEntries and ttlMs constructor bounds', () => {
  assert.throws(() => new BoundedTtlCache<string>(0, 1000), RangeError);
  assert.throws(() => new BoundedTtlCache<string>(-2, 1000), RangeError);
  assert.throws(() => new BoundedTtlCache<string>(1.5, 1000), RangeError);
  assert.throws(() => new BoundedTtlCache<string>(10, 0), RangeError);
  assert.throws(() => new BoundedTtlCache<string>(10, Number.NaN), RangeError);
});

test('BoundedTtlCache expires entries past TTL and prunes expired items on set', () => {
  const cache = new BoundedTtlCache<string>(3, 100);
  cache.set('a', 'alpha', 1000);
  cache.set('b', 'beta', 1050);

  assert.equal(cache.get('a', 1099), 'alpha');
  assert.equal(cache.get('a', 1100), undefined);
  assert.equal(cache.size(), 1);

  cache.set('c', 'gamma', 1200);
  // 'b' expired at 1150 and must be pruned before storing 'c'.
  assert.equal(cache.size(), 1);
  assert.equal(cache.get('c', 1250), 'gamma');
});

test('BoundedTtlCache refreshes LRU order on get and evicts oldest entry past maxEntries', () => {
  const cache = new BoundedTtlCache<number>(2, 1000);
  cache.set('first', 1, 0);
  cache.set('second', 2, 10);

  // Accessing 'first' moves it to most-recently-used.
  assert.equal(cache.get('first', 20), 1);

  // Inserting 'third' must evict 'second' (oldest untouched), keeping 'first' and 'third'.
  cache.set('third', 3, 30);
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('second', 40), undefined);
  assert.equal(cache.get('first', 40), 1);
  assert.equal(cache.get('third', 40), 3);

  cache.clear();
  assert.equal(cache.size(), 0);
  assert.equal(cache.get('first', 40), undefined);
});
