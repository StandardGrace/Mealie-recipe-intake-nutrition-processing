const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const rs = $input.all().map(i => i.json).filter(r => r && r.status);
const meta = $('Pick recipes').first().json;
let fixes = []; try { fixes = $('Tag fixes').all().map(i => i.json).filter(f => !f.none); } catch (e) {}
const c = k => rs.filter(r => r.status.startsWith(k)).length;
const parts = preview
  ? [`${rs.length} recipe(s) searched: ${c('preview: photo found')} photo(s) found, ${c('preview: no photo')} without`]
  : [`${rs.length} recipe(s) searched: ${c('photo added')} photo(s) added, ${c('no photo found')} without`];
const rep = preview ? [c('preview: replacement found'), c('preview: no replacement')] : [c('photo replaced'), c('no replacement found')];
if (rep[0] + rep[1]) parts.push(`${rep[0]} wrong photo(s) ${preview ? 'would be ' : ''}replaced, ${rep[1]} with no better photo found`);
if (c('failed')) parts.push(`${c('failed')} failed`);
const left = Math.max(0, (meta.eligible || 0) - rs.length);
if (!meta.test) parts.push(left ? `${left} recipe(s) still waiting for a photo` : 'no recipes waiting');
if (meta.unreadable) parts.push(`${meta.unreadable} recipe(s) Mealie wouldn't send even on a second try (they'll be tried tomorrow night)`);
if (meta.waiting) parts.push(`${meta.waiting} recently came up empty (tried again in ${s.retryAfterDays || 30} days)`);
if (fixes.length) parts.push(`${fixes.length} existing photo(s) ${preview ? 'would get' : 'got'} a photo tag`);
if (meta.test) parts.push('test run of the testSlugs list in Settings (empty it to go back to normal)');
return [{ json: { summary: `${preview ? 'PREVIEW (nothing saved): ' : ''}${parts.join(', ')}.` } }, ...rs.map(r => ({ json: r })),
  ...fixes.map(f => ({ json: { TAGGED: f.name, tag: f.tag } }))];
