// Definitions quiz screen. Loaded with a dynamic import by app.js after the glossary; menu.js and
// app.js only reach it through ctx.defsUI?.…, so if this file fails to load the button is hidden.
import { termsIn, pickRound, buildQuestion, record, known, loadRec, saveRec, ROUND } from './defs.js';
import { setKeys } from './quiz.js';
import { esc, setFooter } from './ui.js';
import { pulse, shake, sparks } from './effects.js';

if (!document.querySelector('link[data-defs-css]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'defs.css';
  l.dataset.defsCss = '1';
  document.head.appendChild(l);
}

const pool = (ctx, prefs) => termsIn(ctx.glossary?.terms || [], prefs.chapters);

// Menu button: "Definitions quiz", with how many of the chosen chapters' terms are known.
export function menuButtonHTML(ctx, prefs) {
  const terms = pool(ctx, prefs);
  const k = known(terms, loadRec(localStorage));
  return `<button class="btn ghost" data-act="defs" ${terms.length ? '' : 'disabled'}>Definitions Quiz<small>${terms.length
    ? `Pick the right definition · ${k} of ${terms.length} terms right last time`
    : 'Select chapters first'}</small></button>`;
}

// The term's extra detail (plain-English note, look-alikes, exam trap), shown after answering.
function detailHTML(t, ctx) {
  const parts = [];
  if (t.more) parts.push(`<p>${esc(t.more)}</p>`);
  const cw = (t.confusedWith || []).map((c) => [ctx.glossary.byId[c.id], c.note]).filter(([o]) => o);
  if (cw.length) parts.push(`<h5>Don't confuse with</h5>${cw.map(([o, note]) => `<div class="tvs"><b>${esc(o.term)}</b>: ${esc(note)}</div>`).join('')}`);
  if (t.trap) parts.push(`<h5>Exam trap</h5><div class="ttrap">${esc(t.trap)}</div>`);
  return parts.length ? `<div class="dmore tmore">${parts.join('')}</div>` : '';
}

export function runDefs(ctx, prefs) {
  const terms = pool(ctx, prefs);
  let rec = loadRec(localStorage);
  let round, i, q, answered, results;

  const leave = () => { setKeys(null); document.removeEventListener('click', onFooter); };

  const start = () => {
    round = pickRound(terms, rec, ROUND);
    i = 0; results = [];
    show();
  };

  const show = () => {
    q = buildQuestion(round[i], ctx.glossary);
    answered = false;
    const t = q.term;
    ctx.root.innerHTML = `
      <div class="topbar"><button class="pill" data-act="quit">✕ Quit</button>
        <span>Definitions · ${i + 1} of ${round.length}</span></div>
      <div class="progress"><i style="width:${(i / round.length) * 100}%"></i></div>
      <div class="qwrap">
        <div class="verdict"></div>
        <div class="qtag">Ch ${t.chapter} · ${esc(ctx.chapters[t.chapter] || '')}</div>
        <div class="q dq">What is <b>${esc(t.term)}</b>?</div>
        <div class="hint">Pick the definition</div>
        <div class="opts">${q.options.map((o, pos) => `<button class="opt radio" data-pos="${pos}">
          <span class="box"></span><span class="key">${pos + 1}</span>${esc(o.text)}</button>`).join('')}</div>
      </div>`;
    setFooter(null);
    window.scrollTo(0, 0);
  };

  const answer = (pos) => {
    if (answered) return;
    answered = true;
    const pick = q.options[pos], ok = pick.correct, t = q.term;
    results.push({ term: t, correct: ok });
    rec = record(rec, t.id, ok);
    saveRec(localStorage, rec);
    ctx.root.querySelectorAll('.opt').forEach((b, j) => {
      const o = q.options[j];
      b.disabled = true;
      b.querySelector('.key')?.remove();
      b.classList.add(o.correct ? (j === pos ? 'right' : 'missed') : j === pos ? 'wrong' : 'dim');
      if (!o.correct && j === pos) b.insertAdjacentHTML('beforeend', `<div class="dwas">That's <b>${esc(ctx.glossary.byId[o.id]?.term || '')}</b></div>`);
    });
    const v = ctx.root.querySelector('.verdict');
    v.textContent = ok ? 'Nailed it' : 'Not quite';
    v.className = `verdict ${ok ? 'good' : 'bad'}`;
    ctx.root.querySelector('.qwrap').insertAdjacentHTML('beforeend', detailHTML(t, ctx));
    pulse(ok ? 'good' : 'bad');
    if (ok) { const r = v.getBoundingClientRect(); sparks(r.left + Math.min(r.width, 120) / 2 + 20, r.top + r.height / 2); }
    else shake(ctx.root.querySelector('.qwrap'));
    setFooter(`<button class="btn primary" data-act="dnext">${i + 1 < round.length ? 'Next term →' : 'See results →'}</button>`);
  };

  const next = () => { i++; if (i < round.length) show(); else summary(); };

  const summary = () => {
    setFooter(null);
    const right = results.filter((r) => r.correct).length;
    const missed = results.filter((r) => !r.correct).map((r) => r.term);
    ctx.root.innerHTML = `
      <div class="brand">Definitions round done</div>
      <div class="score"><b>${Math.round((right / results.length) * 100)}%</b><span>${right} of ${results.length} right · ${known(terms, rec)} of ${terms.length} terms in your chapters right last time</span></div>
      <div class="lbl">${missed.length ? 'Missed: read these once more' : 'Missed'}</div>
      ${missed.length ? missed.map((t) => `<div class="tcard open dcard"><div class="tt"><span class="tn">${esc(t.term)}</span><span class="tc">Ch ${t.chapter}</span></div>
        <div class="td">${esc(t.short)}</div>${detailHTML(t, ctx)}</div>`).join('') : '<div class="empty">Nothing missed. 🎯</div>'}
      <button class="btn primary" data-act="again">Another round</button>
      <button class="btn ghost" data-act="menu">Back to menu</button>`;
    window.scrollTo(0, 0);
  };

  const onFooter = (e) => { if (e.target.closest('.footer [data-act="dnext"]')) next(); };
  document.addEventListener('click', onFooter);

  ctx.root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pos != null && !b.disabled) return answer(+b.dataset.pos);
    const act = b.dataset.act;
    if (act === 'quit') { if (results.length) summary(); else { leave(); ctx.go('menu'); } }
    if (act === 'again') start();
    if (act === 'menu') { leave(); ctx.go('menu'); }
  };

  setKeys((e) => {
    if (e.target.matches?.('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ctx.root.querySelector('.dq')) return;
    if (!answered && /^[1-4]$/.test(e.key)) { e.preventDefault(); answer(+e.key - 1); }
    else if (answered && e.key === 'Enter') { e.preventDefault(); next(); }
  });

  ctx.redraw = null;
  start();
}
