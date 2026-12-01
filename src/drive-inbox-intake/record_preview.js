const p = $('Prepare recipes').first().json;
// A scan with one recipe gets a trial photo search in previews too. Open "Cut out photo" in the execution to
// see the cut-out.
let photo;
if (p.scanned && !p.multi && ['pdf', 'image'].includes(p.kind)) {
  photo = 'no photo: the photo step did not finish';
  try {
    const r = $('Scan photo result').first().json;
    if (r.fileId === p.fileId) photo = r.found ? `would use the photo cut from page ${r.page} (${r.size}, looks like ${r.looksLike}); open "Cut out photo" to see it` : `no photo: ${r.why}`;
  } catch (e) {}
}
return { json: { status: 'preview', file: p.docName, ...(p.scanned ? { note: `read by ${p.readBy === 'vision model' ? 'the vision model' : 'OCR'} - would be tagged Needs Review` } : {}),
  recipes: p.payloads.map(x => ({ name: x.name, servings: x.recipeServings || 'not stated (nightly run estimates)', ingredients: x.recipeIngredient.map(i => i.note), steps: x.recipeInstructions.length,
    notes: x.notes.map(n => `${n.title}: ${n.text}`), tags: x.tags.map(t => t.name) })), ...(photo ? { photo } : {}) } };
