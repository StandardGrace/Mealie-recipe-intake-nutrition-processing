const run = require('../test-harness/run.js');
const N = 'Nutrition (estimated)';
const tagList = { items: ['Chicken','Dinner','Oven-Baked','Dessert','Quick (30 min or less)','Diabetic-friendly','Servings Estimated','Vegetarian','Pasta','Side Dish'].map((n,i)=>({id:'t'+i,name:n,slug:n.toLowerCase()})) };
const ing = t => ({ note: t, originalText: t, disableAmount: true, quantity: 0, unit: null, food: null, title: '' });
const base = (slug, o) => ({ slug, name: slug, recipeServings: 4, recipeYield: '', tags: [], notes: [], settings: {}, nutrition: {}, extras: {}, recipeIngredient: [ing('2 cups flour'), ing('1 cup sugar')], recipeInstructions: [{ text: 'Bake at 350°F for 20 minutes.' }], ...o });
const recipes = [
  base('a-existing', { notes: [{ title: N, text: 'Per serving...' }, { title: 'Source', text: 'x' }], extras: { drive_file_id: 'abc' } }),
  base('b-retry', { notes: [{ title: N, text: "Per serving...\nNot rated: the nutrition database didn't answer for 1 ingredient(s) - run again later." }] }),
  base('c-website', { name: 'Chicken Bake', recipeServings: 0, recipeIngredient: [ing('1 lb chicken breast'), ing('1 cup shredded cheddar')], nutrition: { calories: '400', carbohydrateContent: '12 g', fiberContent: '2 g' }, tags: [{ id: 'x', name: 'Weeknight', slug: 'weeknight' }] }),
  base('d-typed', { name: 'Cookies' }),
  base('g-empty', { recipeIngredient: [] }),
  { error: { message: 'timeout' } },
];
// e: same fingerprint; f: changed fingerprint
eval(require('fs').readFileSync('common_fp.js', 'utf8'));
const e = base('e-same', { notes: [{ title: N, text: 'x' }] }); e.extras = { nightly_fp: fingerprint(e), nightly_tagged: 'yes' };
const f = base('f-changed', { notes: [{ title: N, text: 'x' }], recipeIngredient: [ing('3 cups (≈ 375 g) flour'), ing('1 cup (≈ 200 g) sugar')] });
f.extras = { nightly_fp: fingerprint(base('z', { recipeIngredient: [ing('2 cups flour'), ing('1 cup sugar')] })), nightly_tagged: 'yes' };
recipes.push(e, f);
const settings = [{ previewOnly: false, useThinking: false }];
const found = run('find.js', [], { 'Get full recipes': recipes });
for (const x of found) console.log(x.baseline ? 'BASELINE' : 'WORK', x.slug, JSON.stringify(x.plan || x.payload), x.unreadable ?? '');

const cnf = ['Wheat flour, white, all purpose, bleached', 'Sweets, sugars, granulated', 'Cheese, cheddar', 'Chicken, broiler, breast, skinless, boneless, meat, raw'].map((d, i) => ({ food_code: 100 + i, food_description: d }));
const nodes = { Settings: settings, 'Get tag list': [tagList], 'Get CNF foods': cnf };
function chain(item) {
  let x = item;
  if (x.plan.tags) {
    const b = run('tags_build.js', [x], nodes)[0];
    const ai = { message: { content: JSON.stringify({ main_ingredients: ['Chicken', 'Pasta'], cooking_methods: ['Oven-Baked'], meal_types: ['Dinner', 'Dessert'], occasions: [], quick: true, servings: 6, servings_reason: 'guess' }) } };
    x = run('tags_read.js', [ai], { ...nodes, 'Build tag request': [b] })[0];
  }
  if (x.plan.convert) x = run('convert.js', [x], nodes)[0];
  if (x.plan.nutrition) {
    if (x.plan.ownNumbers) x = run('own.js', [x], nodes)[0];
    else {
      const b = run('build.js', [x], nodes)[0];
      const items = b.items.map(i => ({ index: i.index, food_code: i.candidates[0] ? i.candidates[0].code : 0, grams: 100, skip: false }));
      const rd = run('read.js', [{ message: { content: JSON.stringify({ items, printed: { found: false } }) } }], { ...nodes, 'Build AI request': [b] })[0];
      const fl = run('foods.js', [rd], nodes);
      const rows = fl.flatMap(q => [{ food_code: q.food_code, nutrient_name_id: 205, nutrient_value: 70 }, { food_code: q.food_code, nutrient_name_id: 291, nutrient_value: 2 }]);
      const ms = run('missing.js', rows, { ...nodes, 'Foods to look up': fl });
      x = run('calc.js', [{}], { ...nodes, 'Build AI request': [b], 'Foods to look up': fl, 'Get nutrients': rows })[0];
    }
  }
  const p = run('prep.js', [x], nodes)[0];
  const r = run('record.js', [{}], { ...nodes, 'Prepare save': [p] })[0];
  return { p, r };
}
const results = [];
for (const it of found.filter(x => !x.baseline)) {
  const { p, r } = chain(it);
  results.push(r);
  console.log('\n====', it.slug, '\nPAYLOAD keys:', Object.keys(p.payload || {}).join(','), '\nextras', JSON.stringify((p.payload || {}).extras));
  if (p.payload && p.payload.recipeIngredient) console.log('ING', p.payload.recipeIngredient.map(i => i.note).join(' | '));
  if (p.payload && p.payload.recipeInstructions) console.log('STEP', p.payload.recipeInstructions.map(i => i.text).join(' | '));
  if (p.payload && p.payload.tags) console.log('TAGS', p.payload.tags.map(t => t.name).join(', '));
  if (p.payload && p.payload.nutrition) console.log('NUT', JSON.stringify(p.payload.nutrition));
  if (p.payload && p.payload.notes) console.log('NOTES', p.payload.notes.map(n => n.title + ': ' + n.text.split('\n')[0]).join(' || '));
  console.log('RECORD', JSON.stringify(r));
  // fingerprint stable after save?
  if (p.payload && p.payload.extras && p.payload.extras.nightly_fp) {
    const saved = { ...it.work, ...p.payload };
    const again = run('find.js', [], { 'Get full recipes': [saved] });
    console.log('NEXT NIGHT:', again.map(a => a.idle ? 'nothing to do' : (a.baseline ? 'baseline' : JSON.stringify(a.plan))).join(';'));
  }
}
console.log(JSON.stringify(run('report.js', results, { Settings: settings, 'Find work': found }), null, 1));
