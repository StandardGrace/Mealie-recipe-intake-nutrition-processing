// Did every recipe from this file get created and filled in? If not, the ones that were made are deleted again,
// so the file can be tried cleanly the next night (no half-empty recipes left behind).
const doc = $('Prepare recipes').first().json;
const made = $('Add cross-links').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const problems = [];
made.forEach((m, k) => {
  if (m.createError) problems.push(`${m.payload.name}: could not be created (${m.createError})`);
  else if (res[k] && res[k].error) problems.push(`${m.payload.name}: could not be filled in (${res[k].error.message || JSON.stringify(res[k].error)})`);
});
return { json: { fileId: doc.fileId, docName: doc.docName, kind: doc.kind, scanned: doc.scanned, readBy: doc.readBy || '', multi: doc.multi,
  allSaved: problems.length === 0, problems,
  recipes: made.filter(m => m.slug).map(m => ({ name: m.payload.name, slug: m.slug, tags: m.payload.tags })),
  // One recipe in the file: a saved web page gets its biggest picture; a scan or photo gets its food photo cut out.
  photoWanted: problems.length === 0 && !doc.multi && (doc.scanned ? ['pdf', 'image'].includes(doc.kind) : doc.kind === 'pdf'),
  photoMode: doc.scanned ? 'scan' : 'pdf' } };
