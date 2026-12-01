const run = require('../test-harness/run.js');
const ing = t => ({ note: t, disableAmount: true });
const tagList = { items: ['Dessert', 'Oven-Baked', 'Diabetic-friendly'].map((n, i) => ({ id: 't' + i, name: n, slug: n })) };
const cnf = ['Wheat flour, white, all purpose, bleached', 'Sweets, sugars, granulated'].map((d, i) => ({ food_code: 100 + i, food_description: d }));
const S = [{ previewOnly: false, useThinking: false }];
const r = { slug: 'k', name: 'Cake', recipeServings: 8, tags: [], notes: [], extras: {}, nutrition: {}, recipeIngredient: [ing('2 cups flour'), ing('1 cup sugar')], recipeInstructions: [{ text: 'Bake.' }] };
let nodes = { Settings: S, 'Get tag list': [tagList], 'Get CNF foods': [{ error: 'x' }], 'Get CNF foods (retry)': cnf };
let x = run('find.js', [], { 'Get full recipes': [r] })[0];
// tags: thinking fails (cut off), no-thinking works
const b1 = run('tags_build.js', [x], nodes)[0];
let t1 = run('tags_read.js', [{ message: { content: '{"main_ingr' }, done_reason: 'length' }], { ...nodes, 'Build tag request': [b1] })[0];
console.log('first tags try -> retry flag', t1.tagRetry, t1.firstError);
const b2 = run('tags_build_retry.js', [t1], { ...nodes, 'Build tag request': [b1] })[0];
console.log('retry body think', b2.body.think, b2.body.options.num_predict);
const ok = { message: { content: JSON.stringify({ main_ingredients: [], cooking_methods: ['Oven-Baked'], meal_types: ['Dessert'], occasions: [], quick: false, servings: 8, servings_reason: 'x' }) } };
x = run('tags_read_retry.js', [ok], { ...nodes, 'Build tag request (no thinking)': [b2] })[0];
console.log('after retry:', x.changes, x.tagRetry, x.work.extras);
x = run('convert.js', [x], nodes)[0];
// nutrition: first parse fails, retry (thinking) works
const nb = run('build.js', [x], nodes)[0];
console.log('build ready with retry food list:', nb.ready, 'think', nb.body.think);
const bad = run('read.js', [{ error: { message: 'timeout' } }], { ...nodes, 'Build AI request': [nb] })[0];
const rb = run('build_retry.js', [bad], { ...nodes, 'Build AI request': [nb] })[0];
console.log('nutrition retry think', rb.body.think, 'firstError', rb.firstError);
const items = rb.items.map(i => ({ index: i.index, food_code: i.candidates[0].code, grams: 100, skip: false }));
const good = run('read_retry.js', [{ message: { content: JSON.stringify({ items, printed: { found: false } }) } }], { ...nodes, 'Build AI request (retry)': [rb] })[0];
const fl = run('foods.js', [good], nodes);
const rows = fl.flatMap(q => [{ food_code: q.food_code, nutrient_name_id: 205, nutrient_value: 70 }]);
x = run('calc.js', [{}], { ...nodes, 'Build AI request': [nb], 'Foods to look up': fl, 'Get nutrients': rows })[0];
console.log('calc', x.changes);
const p = run('prep.js', [x], nodes)[0];
console.log('extras', p.payload.extras);
// both nutrition tries fail
const bad2 = run('read_retry.js', [{ message: { content: 'nope' }, done_reason: 'length' }], { ...nodes, 'Build AI request (retry)': [rb] })[0];
const nf = run('nut_fail.js', [bad2], { ...nodes, 'Build AI request': [nb], 'Build AI request (retry)': [rb] })[0];
console.log('both fail:', nf.warnings, nf.pending);
// save retry record
const rec = run('record.js', [{ error: { message: 'Mealie 500' } }], { 'Prepare save': [p] })[0];
console.log('record after failed save retry:', rec.status, rec.reason);
console.log(run('check_cnf.js', [], { 'Get CNF foods': [{ error: 'x' }] }), run('check_cnf.js', [], { 'Get CNF foods': cnf }));
