// Set up the photo search for a scanned file with one recipe: the cookbook's own photo gets cut out of the
// page. Runs on real imports and in previews (so the cut-out can be checked first; nothing is uploaded then).
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const d = $('Prepare recipes').first().json;
let slug = '';
if (!preview) {
  try { const c = $('Check saves').first().json; if (c.fileId === d.fileId && c.recipes && c.recipes[0]) slug = c.recipes[0].slug; } catch (e) {}
}
const p = (d.payloads || [])[0] || {};
return { json: { fileId: d.fileId, docName: d.docName, kind: d.kind, preview, slug, name: p.name || d.docName,
  description: String(p.description || '').slice(0, 300),
  ingredients: (p.recipeIngredient || []).map(i => i.note || i.display || '').filter(Boolean).slice(0, 10) } };
