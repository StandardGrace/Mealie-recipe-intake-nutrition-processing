const run = require('../test-harness/run.js');
const ing = t => ({ note: t, disableAmount: true });
const r = { slug: 'n', name: 'New', recipeServings: 2, tags: [], notes: [], extras: {}, nutrition: {}, recipeIngredient: [ing('2 cups flour')], recipeInstructions: [] };
const nodes = { Settings: [{ previewOnly: true }], 'Get tag list': [{ items: [] }], 'Get CNF foods': [{ error: 'down' }] };
let x = run('find.js', [], { 'Get full recipes': [r] })[0];
const b = run('tags_build.js', [x], nodes)[0];
x = run('tags_read.js', [{ error: { message: 'connect ECONNREFUSED' } }], { ...nodes, 'Build tag request': [b] })[0];
console.log('tags fail:', x.warnings, x.work.extras);
x = run('convert.js', [x], nodes)[0];
const bb = run('build.js', [x], nodes)[0];
console.log('build ready', bb.ready, bb.reason);
x = run('nut_fail.js', [bb], { ...nodes, 'Build AI request': [bb] })[0];
const p = run('prep.js', [x], nodes)[0];
console.log('prep save', p.save, 'extras', p.payload.extras, Object.keys(p.payload));
console.log(run('record.js', [{}], { 'Prepare save': [p] })[0]);
// next night with this saved: tags retry, still new
const saved = { ...r, ...p.payload };
console.log('next:', run('find.js', [], { 'Get full recipes': [saved] })[0].plan);
// idle
