const BASE = 'http://your-server:9925';
const c = $('Check saves').first().json;
const f = $('File handled').first().json;
let photo = 'not tried (only for files with one recipe)';
if (c.photoWanted) {
  photo = 'no photo: the photo step did not finish';
  try { const d = $('Photo done').first().json; if (d.fileId === c.fileId) photo = d.photo; } catch (e) {}
}
return { json: { status: 'imported', file: c.docName, recipes: c.recipes.map(r => `${r.name} - ${BASE}/g/home/r/${r.slug}`),
  ...(c.scanned ? { note: `read by ${c.readBy === 'vision model' ? 'the vision model' : 'OCR'} - tagged Needs Review` } : {}), photo, inbox: f.file } };
