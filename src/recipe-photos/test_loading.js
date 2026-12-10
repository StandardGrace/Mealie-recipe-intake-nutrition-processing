// Recipe loading, one at a time: runs the loading loops' Code nodes the way n8n runs a loop, against a fake Mealie,
// from "Need photos" through to "Pick recipes". A node's latest output is what $('name') returns, as in n8n.
const fs = require('fs');
const assert = require('assert');

function night(needing, respond, respondRetry) {
  const runs = {};
  const record = (name, items) => { runs[name] = items; return items; };
  const $ = name => {
    if (!runs[name]) throw new Error('Referenced node is unexecuted: ' + name);
    const out = runs[name];
    return { all: () => out, first: () => out[0], last: () => out[out.length - 1] };
  };
  const runCode = (name, file, input) => {
    const fn = new Function('$', '$json', '$input', fs.readFileSync(file, 'utf8'));
    const out = fn($, input[0] && input[0].json, { all: () => input, first: () => input[0] });
    return record(name, Array.isArray(out) ? out : [out]);
  };
  let sent = 0, seconds = 0;
  const mealie = (name, item, fn, timeout) => {
    sent++;
    const slug = item.json.slug;
    const r = slug === undefined ? 'fail' : fn(slug); // "nothing needs a photo" sends one request with no slug, as before
    seconds += r === 'hang' ? timeout : 0.05;
    const json = r === 'hang' ? { error: `timeout of ${timeout * 1000}ms exceeded` } : r === 'fail' ? { error: 'Request failed with status code 404' } : r;
    return record(name, [{ json }]);
  };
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
  record('Settings', [{ json: { previewOnly: true, maxPerRun: 90, retryAfterDays: 30, testSlugs: '' } }]);
  record('Get all recipes', [{ json: { items: Array.from({ length: 670 }, (_, i) => ({ slug: `recipe-${i}`, name: `Recipe ${i}`, image: i < needing ? null : 'abc', tags: [] })) } }]);
  const need = runCode('Need photos', 'need_photos.js', []);
  loop(need, { check: 'Failures in a row', checkFile: 'streak.js', load: 'Load recipe', note: 'Note load result', noteFile: 'note_load.js', skip: 'Skip, Mealie not answering', out: 'Get full recipes' }, respond, 30);
  const failed = runCode('Failed loads', 'failed_loads.js', runs['Get full recipes']);
  let secondTry = 0;
  if (failed[0].json.retry === true) {
    seconds += 30;
    secondTry = failed.length;
    loop(failed, { check: 'Failures in a row (retry)', checkFile: 'streak_retry.js', load: 'Reload recipe', note: 'Note reload result', noteFile: 'note_load_retry.js', skip: 'Skip, Mealie not answering (retry)', out: 'Get full recipes (retry)' }, respondRetry, 60);
  }
  const picked = runCode('Pick recipes', 'pick.js', []).map(i => i.json);
  const meta = picked[0];
  const loaded = [...runs['Get full recipes'], ...(runs['Get full recipes (retry)'] || [])].map(i => i.json);
  return { sent, secondTry, picked: meta.idle ? 0 : picked.length, eligible: meta.eligible, unreadable: meta.unreadable, minutes: Math.round(seconds / 60), leaked: loaded.some(r => '_streak' in r) };
}

const recipe = slug => ({ slug, name: slug, image: null, tags: [], extras: {}, recipeIngredient: [], notes: [] });
const cases = [
  ['Backlog of 120', 120, recipe, recipe, { sent: 120, secondTry: 0, picked: 90, eligible: 120, unreadable: 0 }],
  ['Backlog of 120, two loads fail', 120, s => ['recipe-3', 'recipe-50'].includes(s) ? 'fail' : recipe(s), recipe, { sent: 122, secondTry: 2, picked: 90, unreadable: 0 }],
  ['Mealie stuck all night', 120, () => 'hang', () => 'hang', { sent: 10, secondTry: 120, picked: 0, unreadable: 120 }],
  ['No recipe needs a photo', 0, recipe, recipe, { sent: 1, secondTry: 0, picked: 0, unreadable: 0 }],
];
for (const [label, needing, first, second, want] of cases) {
  const r = night(needing, first, second);
  console.log(`${label}: ${r.sent} requests, second try for ${r.secondTry}, ${r.picked} picked to search, ${r.unreadable} unreadable, about ${r.minutes} min waiting on Mealie`);
  for (const k of Object.keys(want)) assert.strictEqual(r[k], want[k], `${label}: ${k}`);
  assert.strictEqual(r.leaked, false, `${label}: the failure count leaked into a recipe`);
  assert.ok(r.minutes <= 10, `${label}: took too long`);
}
console.log('all loading checks passed');
