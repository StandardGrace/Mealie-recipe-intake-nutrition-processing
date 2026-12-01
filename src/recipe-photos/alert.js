// Send this run's result to "Recipe system alerts": it checks in with Uptime Kuma, and posts to Discord if
// anything below went wrong. Previews send nothing. A recipe that simply got no photo is normal, not a problem;
// but if most searches fail the same way, a service is probably down.
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const items = $input.all().map(i => i.json);
const rs = items.filter(r => r.status);
const problems = [];
for (const r of rs) {
  if (r.status === 'failed') problems.push(`${r.recipe}: ${r.why}`);
  if (/^photo added, but/.test(r.status)) problems.push(`${r.recipe}: photo added, but the tag and note didn't save (${r.why})`);
}
const half = Math.max(2, Math.ceil(rs.length / 2));
const searchDown = rs.filter(r => /image search failed|the image search found nothing/.test(r.why || '')).length;
if (searchDown >= half) problems.push(`the image search failed or found nothing for ${searchDown} of ${rs.length} recipes - is SearXNG running?`);
const visionDown = rs.filter(r => /vision model gave no answer/.test(r.why || '') && !/rejected/.test(r.why || '')).length;
if (visionDown >= half) problems.push(`the vision model didn't answer for ${visionDown} of ${rs.length} recipes - is Ollama running?`);
let meta = {}; try { meta = $('Pick recipes').first().json; } catch (e) {}
if (meta.unreadable) problems.push(`${meta.unreadable} recipe(s) could not be loaded from Mealie even on a second try`);
return { json: { send: !preview, workflow: 'Recipe photos', summary: (items[0] || {}).summary || '', problems } };
