// Runs once at the end.
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const rs = $input.all().map(i => i.json).filter(r => r && r.status);
const skipped = $('Choose files').all().flatMap(i => i.json.skipped || []);
const imported = rs.filter(r => r.status === 'imported'), failed = rs.filter(r => r.status === 'failed'), pv = rs.filter(r => r.status === 'preview');
const n = imported.reduce((a, r) => a + r.recipes.length, 0);
const parts = [];
if (preview) parts.push(`${pv.length} file(s) read, ${pv.reduce((a, r) => a + r.recipes.length, 0)} recipe(s) found`);
else parts.push(`${imported.length} file(s) imported as ${n} recipe(s)`);
if (failed.length) parts.push(`${failed.length} file(s) failed (left in the Inbox for tomorrow night)`);
if (skipped.length) parts.push(`${skipped.length} file(s) skipped`);
if (!rs.length && !skipped.length) parts.push('the Inbox was empty');
return [{ json: { summary: `${preview ? 'PREVIEW (nothing saved, nothing moved): ' : ''}${parts.join(', ')}.` } }, ...rs.map(r => ({ json: r })), ...skipped.map(x => ({ json: { SKIPPED: x.file, why: x.why } }))];
