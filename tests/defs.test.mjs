import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { termsIn, pickRound, distractors, buildQuestion, record, known, loadRec, saveRec, DEFS_KEY } from '../js/defs.js';
import { indexGlossary } from '../js/terms.js';

const glossary = indexGlossary(JSON.parse(readFileSync(new URL('../glossary.json', import.meta.url), 'utf8')));
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('every term gets 4 distinct definitions with exactly one correct', () => {
  for (let k = 0; k < 3; k++) for (const t of glossary.terms) {
    const q = buildQuestion(t, glossary, rand);
    assert.equal(q.options.length, 4, t.id);
    assert.equal(q.options.filter((o) => o.correct).length, 1, t.id);
    assert.equal(new Set(q.options.map((o) => o.text)).size, 4, t.id);
    assert.equal(q.options.find((o) => o.correct).text, t.short);
  }
});

test('same-meaning pairs are never offered against each other', () => {
  for (let k = 0; k < 50; k++) {
    assert.ok(!distractors(glossary.byId['demand-strategies'], glossary, rand).some((o) => o.id === 'demand-options'));
    assert.ok(!distractors(glossary.byId['supply-options'], glossary, rand).some((o) => o.id === 'capacity-strategies'));
  }
});

test('distractors stay near the term: same chapter first', () => {
  const t = glossary.byId.mape;
  for (let k = 0; k < 20; k++) for (const o of distractors(t, glossary, rand)) assert.equal(o.chapter, 3);
});

test('termsIn filters by chapter', () => {
  const ts = termsIn(glossary.terms, [13, 15]);
  assert.ok(ts.length > 50);
  assert.ok(ts.every((t) => t.chapter === 13 || t.chapter === 15));
  assert.deepEqual(termsIn(glossary.terms, []), []);
});

test('pickRound puts missed terms first, then unseen, and caps the round', () => {
  const ts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const rec = { a: { r: 5, last: 'r' }, b: { w: 1, last: 'w' }, d: { r: 1, last: 'r' } };
  assert.deepEqual(pickRound(ts, rec, 4, rand).map((t) => t.id), ['b', 'c', 'd', 'a']);
  assert.equal(pickRound(ts, {}, 2, rand).length, 2);
});

test('record and known track the last answer', () => {
  let rec = record({}, 'x', false, 1);
  rec = record(rec, 'x', true, 2);
  assert.deepEqual(rec.x, { r: 1, w: 1, last: 'r', at: 2 });
  assert.equal(known([{ id: 'x' }, { id: 'y' }], rec), 1);
});

test('loadRec tolerates missing or bad storage', () => {
  const mem = (v) => ({ getItem: () => v, setItem() { throw new Error('full'); } });
  assert.deepEqual(loadRec(mem(null)), {});
  assert.deepEqual(loadRec(mem('not json')), {});
  assert.deepEqual(loadRec(mem('[1]')), {});
  assert.doesNotThrow(() => saveRec(mem(null), { a: 1 }));
  const store = {}; const s = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  saveRec(s, { a: { r: 1 } });
  assert.deepEqual(loadRec(s), { a: { r: 1 } });
  assert.ok(DEFS_KEY.startsWith('mse606.'));
});
