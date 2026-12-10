// Recipe loading, one at a time: runs the loading loops' Code nodes the way n8n runs a loop, against a fake Mealie.
// A node's latest output is what $('name') returns, as in n8n, so the "failures in a row" count carries from one recipe to the next.
const fs = require('fs');
const assert = require('assert');

function night(respond, respondRetry) {
  const runs = {};
  const record = (name, items) => { runs[name] = items; return items; };
  const $ = name => {
    if (!runs[name]) throw new Error('Referenced node is unexecuted: ' + name);
    const out = runs[name];
    return { all: () => out, first: () => out[0], last: () => out[out.length - 1] };
  };
  const runCode = (name, file, input) => {
    const fn = new Function('$', '$json', '$input', fs.readFileSync(file, 'utf8'));
    let out = fn($, input[0] && input[0].json, { all: () => input, first: () => input[0] });
    return record(name, Array.isArray(out) ? out : [out]);
  };
  let sent = 0, seconds = 0;
  const mealie = (name, item, fn, timeout) => {
    sent++;
    const r = fn(item.json.slug);
    seconds += r === 'hang' ? timeout : 0.05;
    const json = r === 'hang' ? { error: `timeout of ${timeout * 1000}ms exceeded` } : r === 'fail' ? { error: 'Request failed with status code 500' } : r;
    return record(name, [{ json }]);
  };
  // One loop: Loop -> Failures in a row -> Keep loading? -> Load recipe -> Note load result (or Skip) -> back to Loop; done -> Get full recipes
  const loop = (items, n, fn, timeout) => {
    const done = [];
    for (const it of items) {
      const c = runCode(n.check, n.checkFile, [it]);
      done.push(...(c[0].json.keepGoing === true
        ? runCode(n.note, n.noteFile, mealie(n.load, c[0], fn, timeout))
        : runCode(n.skip, 'skip_load.js', c)));
    }
    return runCode(n.out, 'loaded.js', done);
  };
  const list = record('List recipes', Array.from({ length: 670 }, (_, i) => ({ json: { slug: `recipe-${i}` } })));
  loop(list, { check: 'Failures in a row', checkFile: 'streak.js', load: 'Load recipe', note: 'Note load result', noteFile: 'note_load.js', skip: 'Skip, Mealie not answering', out: 'Get full recipes' }, respond, 30);
  const failed = runCode('Failed loads', 'failed_loads.js', runs['Get full recipes']);
  let secondTry = 0;
  if (failed[0].json.retry === true) {
    seconds += 30;
    secondTry = failed.length;
    loop(failed, { check: 'Failures in a row (retry)', checkFile: 'streak_retry.js', load: 'Reload recipe', note: 'Note reload result', noteFile: 'note_load_retry.js', skip: 'Skip, Mealie not answering (retry)', out: 'Get full recipes (retry)' }, respondRetry, 60);
  }
  const found = runCode('Find work', 'find.js', []).map(i => i.json);
  const work = found.find(x => !x.baseline);
  const loaded = [...runs['Get full recipes'], ...(runs['Get full recipes (retry)'] || [])].map(i => i.json);
  return { sent, secondTry, worked: found.filter(x => !x.baseline && !x.idle).length, unreadable: work.unreadable, minutes: Math.round(seconds / 60), loadError: work.loadError, leaked: loaded.some(r => '_streak' in r) };
}

const recipe = slug => ({ slug, name: slug, recipeIngredient: [{ note: '1 cup flour' }], notes: [], extras: {} });
const n = s => Number(s.split('-')[1]);
const cases = [
  ['Normal night', recipe, recipe, { sent: 670, secondTry: 0, unreadable: 0 }],
  ['Three loads fail', s => [10, 11, 400].includes(n(s)) ? 'fail' : recipe(s), recipe, { sent: 673, secondTry: 3, unreadable: 0 }],
  ['Four time out in a row, then fine', s => n(s) >= 20 && n(s) < 24 ? 'hang' : recipe(s), recipe, { sent: 674, secondTry: 4, unreadable: 0 }],
  ['Mealie stuck at the start, fine by the second try', s => n(s) < 50 ? 'hang' : recipe(s), recipe, { sent: 675, secondTry: 670, unreadable: 0 }],
  ['Mealie stuck all night', () => 'hang', () => 'hang', { sent: 10, secondTry: 670, unreadable: 670 }],
  ['Mealie down, refusing at once', () => 'fail', () => 'fail', { sent: 10, secondTry: 670, unreadable: 670 }],
];
for (const [label, first, second, want] of cases) {
  const r = night(first, second);
  console.log(`${label}: ${r.sent} requests, second try for ${r.secondTry}, ${r.worked} recipes to work on, ${r.unreadable} unreadable, about ${r.minutes} min waiting on Mealie${r.loadError ? ` (Mealie said: ${r.loadError})` : ''}`);
  for (const k of Object.keys(want)) assert.strictEqual(r[k], want[k], `${label}: ${k}`);
  assert.strictEqual(r.leaked, false, `${label}: the failure count leaked into a recipe`);
  assert.ok(r.minutes <= 10, `${label}: took too long`);
}
console.log('all loading checks passed');
