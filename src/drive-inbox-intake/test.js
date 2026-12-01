const run = require('../test-harness/run.js');
const S = [{ previewOnly: false }];
const tags = { items: [{ id: 'nr', name: 'Needs Review', slug: 'needs-review' }, { id: 'po', name: 'Photo: Online', slug: 'photo-online' }] };
const all = { items: [{ name: 'Banana Bread', slug: 'banana-bread', orgURL: 'https://drive.google.com/file/d/1AAAAAAAAAAAAAAAAAAAAAAAAAAAold/view' }] };
const nodes = { Settings: S, 'Get tag list': [tags], 'Get all recipes': [all] };
const files = [{ id: '1BBBBBBBBBBBBBBBBBBBBBBBBBBBpdf', name: 'Banana Bread.pdf', mimeType: 'application/pdf' },
  { id: '1CCCCCCCCCCCCCCCCCCCCCCCCCCCscn', name: 'scan.pdf', mimeType: 'application/pdf' },
  { id: '1AAAAAAAAAAAAAAAAAAAAAAAAAAAold', name: 'old.pdf', mimeType: 'application/pdf' },
  { id: '1DDDDDDDDDDDDDDDDDDDDDDDDDDDzip', name: 'x.zip', mimeType: 'application/zip' }];
const ch = run('choose.js', files, nodes);
console.log('CHOOSE', JSON.stringify(ch));
// Stage 1 for file 1 (text pdf) and 2 (scan)
const f1 = ch[0], f2 = ch[1];
let pr = run('pdf_ready.js', [{}], { 'Loop Over Files': [f1] }); // no binary -> readError? (input has no binary)
console.log('PDF READY no binary:', pr[0].readError);
const webText = 'Home | Recipes | About\nBanana Bread\nServes 8\nIngredients\n3 ripe bananas\n2 cups flour\n1 cup sugar\nInstructions\nMash bananas.\nMix everything and bake at 350°F for 60 minutes.\nComments (12)';
const ct = run('check_text.js', [{ data: webText }], { 'PDF ready': [{ fileId: f1.fileId, name: f1.name, kind: 'pdf' }] })[0];
console.log('CHECK TEXT', ct.needsOcr, ct.text.length);
const ct2 = run('check_text.js', [{ data: '  \n ' }], { 'PDF ready': [{ fileId: f2.fileId, name: f2.name, kind: 'pdf' }] })[0];
console.log('SCAN needs OCR', ct2.needsOcr);
const scanText = 'GRANDMA\'S OATMEAL COOKIES\n1 cup butter\n1 cup brown sugar\n2 eggs\n1 1/2 cups fiour\n3 cups oats\nCream butter and sugar. Add eggs. Stir in flour and oats. Bake at 350°F 10 min.\n\nLEMON SQUARES\nIngredients\n1 cup flour\n1/2 cup butter\nInstructions\nBake crust. Add lemon filling.';
const oc = run('ocr_text.js', [{ data: scanText }], { 'Check text': [ct2] })[0];
const p1 = run('plan.js', [ct], nodes)[0];
const p2 = run('plan.js', [oc], nodes)[0];
console.log('PLAN', p1.askAI, p1.recipes.length, '|', p2.askAI);
const rl2 = run('read_list.js', [{ message: { content: JSON.stringify({ recipes: [{ name: "Grandma's Oatmeal Cookies", title_in_document: "GRANDMA'S OATMEAL COOKIES", kind: 'standalone', base_recipe: '' }, { name: 'Lemon Squares', title_in_document: 'LEMON SQUARES', kind: 'standalone', base_recipe: '' }] }) } }], { 'Plan recipes': [p2] })[0];
const jobs = run('jobs.js', [p1, rl2], nodes);
console.log('JOBS', jobs.map(j => `${j.docName}: ${j.target ? j.target.name : '(whole)'} / ${j.textScope} / ${j.text.split('\n').length} lines`));
const results = [];
for (const j of jobs) {
  const b = run('extract.js', [j], nodes)[0];
  if (!b.ready) { results.push(b); console.log('NOT READY', b.error); continue; }
  const ai = { message: { content: JSON.stringify({ name: j.target ? j.target.name : 'Banana Bread', description: 'x', servings: 8, prep_time: '', cook_time: '60 minutes', ingredients: [{ section: '', text: '2 cups flour' }], instructions: ['Mix.', 'Bake.'], notes: '' }) } };
  results.push(run('read_recipe.js', [ai], { ...nodes, 'Build extraction request': [b] })[0]);
}
// retry path on a failure
const bf = run('extract.js', [jobs[0]], nodes)[0];
const bad = run('read_recipe.js', [{ done_reason: 'length', message: { content: '{"na' } }], { 'Build extraction request': [bf] })[0];
const rb = run('extract_retry.js', [bad], { 'Build extraction request': [bf] })[0];
const bad2 = run('read_recipe_retry.js', [{ error: { message: 'ECONNREFUSED' } }], { 'Build extraction request (no thinking)': [rb] })[0];
console.log('RETRY FAIL', bad2.error, 'think', rb.body.think);
const groups = run('group.js', results, nodes);
console.log('GROUPS', groups.map(g => `${g.docName} ok=${g.ok} n=${g.recipes.length}`));
for (const g of groups) {
  const prep = run('prepare.js', [g], nodes)[0];
  console.log('PREP', prep.docName, prep.payloads.map(p => `${p.name} | servings ${p.recipeServings || '-'} | tags ${p.tags.map(t => t.name)} | notes ${p.notes.map(n => n.title)}`));
  console.log('PREVIEW', JSON.stringify(run('record_preview.js', [prep], { ...nodes, 'Prepare recipes': [prep] })[0]).slice(0, 200));
  const one = run('one_per_recipe.js', [{}], { 'Prepare recipes': [prep] });
  const cl = run('crosslinks.js', one.map((o, k) => ({ data: `"slug-${k}"` })), { 'One item per recipe': one });
  const cs = run('check_saves.js', cl.map(() => ({ id: 'x' })), { 'Prepare recipes': [prep], 'Add cross-links': cl });
  console.log('CHECK', cs[0].allSaved, cs[0].photoWanted, cl.map(x => x.payload.notes.map(n => n.title).join('/')));
  const fh = run('file_handled.js', [{ error: { message: 'insufficientFilePermissions' } }], { 'Move file': [{ error: { message: 'no' } }] })[0];
  console.log('FILE', fh.file);
  console.log('SAVED', JSON.stringify(run('record_saved.js', [{}], { 'Check saves': cs, 'File handled': [fh], 'Photo done': [{ photo: 'photo added' }] })[0]));
}
// failed create rollback
const prep = run('prepare.js', [groups[1]], nodes)[0];
const one = run('one_per_recipe.js', [{}], { 'Prepare recipes': [prep] });
const cl = run('crosslinks.js', [{ data: '"ok-0"' }, { error: { message: 'timeout' } }], { 'One item per recipe': one });
const cs = run('check_saves.js', [{ id: 1 }, { id: 2 }], { 'Prepare recipes': [prep], 'Add cross-links': cl });
console.log('ROLLBACK', cs[0].allSaved, run('undo.js', cs, {}), run('record_save_failed.js', [{}], { 'Check saves': cs })[0]);
const fin = run('report.js', [{ status: 'imported', recipes: ['a'] }, { status: 'failed' }], { Settings: S, 'Choose files': ch });
console.log(JSON.stringify(fin, null, 1));
console.log(JSON.stringify(run('report.js', [], { Settings: [{ previewOnly: true }], 'Choose files': [{ idle: true, skipped: [] }] })));
