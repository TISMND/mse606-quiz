// Definitions quiz: pure logic, no DOM. A term is shown and the student picks its definition
// from four glossary `short` texts. Results live only in localStorage (DEFS_KEY), never in the
// synced user document, so nothing here touches saved fields other code reads.

export const DEFS_KEY = 'mse606.defs';
export const ROUND = 15;

// Pairs whose definitions say the same thing in different words: never offer one as a wrong
// answer for the other.
const NEVER = [
  ['demand-strategies', 'demand-options'],
  ['capacity-strategies', 'supply-options'],
];
const never = new Set(NEVER.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));

function shuffle(a, rand) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function termsIn(terms, chapters) {
  const set = new Set(chapters.map(Number));
  return terms.filter((t) => set.has(Number(t.chapter)) && t.short);
}

// rec: { [termId]: { r, w, last: 'r'|'w', at } }. Missed-last-time first, then unseen, then
// ones answered right fewer than twice, then the rest; random within each group.
export function pickRound(terms, rec = {}, n = ROUND, rand = Math.random) {
  const groups = [[], [], [], []];
  for (const t of terms) {
    const s = rec[t.id];
    groups[!s ? 1 : s.last === 'w' ? 0 : (s.r || 0) < 2 ? 2 : 3].push(t);
  }
  return groups.flatMap((g) => shuffle(g, rand)).slice(0, n);
}

// Three wrong definitions for term t: at most one from its "don't confuse with" list (the hard
// one), then terms from the same chapter, then the nearest chapters.
export function distractors(t, glossary, rand = Math.random) {
  const ok = (o) => o && o.id !== t.id && o.short && o.short !== t.short && o.term !== t.term && !never.has(`${t.id}|${o.id}`);
  const confused = shuffle((t.confusedWith || []).map((c) => glossary.byId[c.id]).filter(ok), rand).slice(0, 1);
  const used = new Set(confused.map((o) => o.id));
  const rest = shuffle(glossary.terms.filter((o) => ok(o) && !used.has(o.id)), rand)
    .sort((a, b) => Math.abs(a.chapter - t.chapter) - Math.abs(b.chapter - t.chapter));
  return [...confused, ...rest].slice(0, 3);
}

export function buildQuestion(t, glossary, rand = Math.random) {
  const opts = [t, ...distractors(t, glossary, rand)].map((o) => ({ id: o.id, text: o.short, correct: o.id === t.id }));
  return { term: t, options: shuffle(opts, rand) };
}

export function record(rec, id, correct, now = Date.now()) {
  const s = rec[id] || {};
  return { ...rec, [id]: { r: (s.r || 0) + (correct ? 1 : 0), w: (s.w || 0) + (correct ? 0 : 1), last: correct ? 'r' : 'w', at: now } };
}

export function known(terms, rec) {
  return terms.filter((t) => rec[t.id]?.last === 'r').length;
}

export function loadRec(storage) {
  try {
    const v = JSON.parse(storage.getItem(DEFS_KEY));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function saveRec(storage, rec) {
  try { storage.setItem(DEFS_KEY, JSON.stringify(rec)); } catch { /* private mode: keep in memory */ }
}
