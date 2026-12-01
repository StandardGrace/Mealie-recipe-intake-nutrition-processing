// Update the recipe from a fresh copy (so nothing another workflow saved in the meantime is overwritten):
// the Photo: Online tag and a note with where the photo came from, or, if nothing was found, a mark so it
// waits a while before the next try. A REPLACE-Photo tag comes off once the new photo is in; if nothing was
// found, the old photo and the tag stay, and it's tried again after retryAfterDays.
const o = $('Outcome').first().json;
const r = $json;
const today = new Date().toISOString().slice(0, 10);
if (!r || !r.slug) return { json: { skip: true, problem: 'could not load the recipe from Mealie to update it' } };
let uploaded = false, uploadProblem = '';
if (o.found) {
  const up = $('Upload photo').first().json;
  uploaded = !up.error;
  if (!uploaded) uploadProblem = `Mealie refused the photo (${up.error.message || JSON.stringify(up.error)})`;
}
const extras = { ...(r.extras || {}), photo_search: uploaded ? `found:${today}` : (o.found ? `failed:${today}` : `none:${today}`) };
const payload = { extras };
if (uploaded) {
  const tag = ($('Get tag list').first().json.items || []).find(t => /^photo:\s*online$/i.test(t.name));
  const tags = (r.tags || []).filter(t => !/^photo:/i.test(t.name) && !/^replace[-\s]*photo$/i.test(t.name)).map(t => ({ id: t.id, name: t.name, slug: t.slug }));
  if (tag) tags.push({ id: tag.id, name: tag.name, slug: tag.slug });
  payload.tags = tags;
  const notes = (r.notes || []).filter(n => n.title !== 'Photo');
  const at = notes.findIndex(n => n.title === 'Source');
  notes.splice(at >= 0 ? at : notes.length, 0, { title: 'Photo', text: `Found by image search and checked by AI${o.looksLike ? ` (it saw: ${o.looksLike})` : ''}: ${o.page || o.img}` });
  payload.notes = notes;
}
return { json: { slug: r.slug, payload, uploaded, uploadProblem } };
