const run = require('../test-harness/run.js');
const S = live => [{ previewOnly: !live, alertUrl: 'x' }];
console.log('--- intake');
const ir = [{ summary: '1 file(s) imported as 1 recipe(s), 1 file(s) failed (left in the Inbox for tomorrow night).' },
  { status: 'imported', file: 'a.pdf', recipes: ['A'], photo: 'photo found but Mealie refused it (500)', inbox: 'could not be moved or renamed - it stays in the Inbox, but will not be imported again; you can remove it' },
  { status: 'failed', file: 'b.pdf', reason: 'Lemon Loaf: Could not read the AI output' }, { SKIPPED: 'c.xls', why: 'not a supported file type' }];
console.log(run('../drive-inbox-intake/alert.js', ir, { Settings: S(true) })[0]);
console.log('preview send:', run('../drive-inbox-intake/alert.js', ir, { Settings: S(false) })[0].send);
console.log('--- nightly');
const nr = [{ summary: '3 recipe(s) worked on, 1 could not be saved.' }, { status: 'saved', recipe: 'Soup', warnings: "nutrition database didn't answer" }, { status: 'saved', recipe: 'Stew' }, { FAILED: 'Pie', reason: 'timeout' }];
console.log(run('../nightly-recipe-care/alert.js', nr, { Settings: S(true), 'Find work': [{ baseline: true }, { unreadable: 4, loadError: 'ECONNRESET' }], 'Fingerprints saved': [{ ok: 10, failed: 2 }] })[0]);
console.log('idle night:', run('../nightly-recipe-care/alert.js', [{ summary: '0 recipe(s) worked on.' }], { Settings: S(true), 'Find work': [{ idle: true }] })[0].problems);
console.log('--- photos');
const pr = [{ summary: '4 searched' }, { status: 'photo added', recipe: 'A' }, { status: 'no photo found', recipe: 'B', why: 'image search failed (ECONNREFUSED)' },
  { status: 'no photo found', recipe: 'C', why: 'image search failed (ECONNREFUSED)' }, { status: 'failed', recipe: 'D', why: 'Mealie refused the photo (413)' }, { TAGGED: 'E', tag: 'Photo: Online' }];
console.log(run('../recipe-photos/alert.js', pr, { Settings: S(true), 'Pick recipes': [{ unreadable: 0 }] })[0]);
const normal = [{ summary: 's' }, ...Array.from({ length: 10 }, (_, k) => ({ status: k < 8 ? 'photo added' : 'no photo found', recipe: 'R' + k, why: k >= 8 ? 'no picture passed the check: rejected: looks like x' : '' }))];
console.log('normal night problems:', run('../recipe-photos/alert.js', normal, { Settings: S(true), 'Pick recipes': [{}] })[0].problems);
console.log('--- alerts workflow');
const AS = { discordWebhookUrl: 'https://discord.com/api/webhooks/1/abc', kumaIntakeUrl: 'http://your-nas:3001/api/push/TOKEN1?status=up&msg=OK&ping=', kumaNightlyUrl: '', kumaPhotosUrl: 'http://your-nas:3001/api/push/TOKEN3' };
const p = run('../recipe-photos/alert.js', pr, { Settings: S(true), 'Pick recipes': [{}] })[0];
console.log(run('build.js', [], { 'Alert settings': [AS], 'Run finished': [{ body: p }] })[0]);
console.log(run('build.js', [], { 'Alert settings': [AS], 'Run finished': [{ body: { workflow: 'Drive Inbox intake', summary: 'the Inbox was empty.', problems: [] } }] })[0]);
console.log(run('build.js', [], { 'Alert settings': [AS], 'Run finished': [{ body: { workflow: 'Nightly recipe care', summary: 'ok', problems: [] } }] })[0].what);
console.log(run('build.js', [], { 'Alert settings': [AS], 'Workflow crashed': [{ execution: { id: '231', url: 'http://localhost:5678/workflow/abc/executions/231', lastNodeExecuted: 'Get all recipes', error: { message: 'connect ECONNREFUSED your-server:9925' }, mode: 'trigger' }, workflow: { id: 'abc', name: 'Nightly recipe care' } }] })[0].discord);
console.log(run('build.js', [], { 'Alert settings': [{ ...AS, discordWebhookUrl: '' }], 'Send a test alert': [{}] })[0]);
const many = { workflow: 'Recipe photos', summary: 'x'.repeat(500), problems: Array.from({ length: 30 }, (_, k) => `problem ${k} ` + 'y'.repeat(300)) };
console.log('long msg length:', run('build.js', [], { 'Alert settings': [AS], 'Run finished': [{ body: many }] })[0].discord.length);
