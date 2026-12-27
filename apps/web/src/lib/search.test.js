import test from 'node:test';
import assert from 'node:assert/strict';
import { fromQuery, search, toQuery } from './search.js';

const list = [{ name: 'Rowan', role: 'Forest fox', kind: 'Woodland', category: 'woodland' }, { name: 'Maomao', role: 'Apothecary', kind: 'Anime', category: 'anime' }];
const names = (wish) => search(list, wish).map((c) => c.name);

test('it looks at names, roles and kinds, whatever the case', () => {
  assert.deepEqual(names({ text: ' ROW ' }), ['Rowan']);
  assert.deepEqual(names({ text: 'apoth' }), ['Maomao']);
  assert.deepEqual(names({ text: 'wood', category: 'anime' }), []);
  assert.deepEqual(names({}), ['Rowan', 'Maomao']);
});

test('the address carries the search there and back', () => {
  assert.equal(toQuery({ text: ' ', category: '' }), '');
  const wish = { text: 'a & b', category: 'anime' };
  assert.deepEqual(fromQuery(toQuery(wish)), wish);
  assert.deepEqual(fromQuery(''), { text: '', category: '' });
});
