const o = $('Outcome').first().json;
const link = `http://your-server:9925/g/home/r/${o.slug}`;
let s = {}; try { s = $('Settings').first().json; } catch (e) {}
if (o.preview) return { json: o.found
  ? { status: o.replace ? 'preview: replacement found' : 'preview: photo found', recipe: o.name, looks_like: o.looksLike, photo: o.img, from: o.page, size: o.size, link }
  : { status: o.replace ? 'preview: no replacement' : 'preview: no photo', recipe: o.name, why: o.why, search: o.query, link } };
let b = {}; try { b = $('Build update').first().json; } catch (e) {}
const saveErr = $json && $json.error;
if (b.skip) return { json: { status: 'failed', recipe: o.name, why: b.problem, link } };
if (o.found && !b.uploaded) return { json: { status: 'failed', recipe: o.name, why: b.uploadProblem, link } };
if (saveErr) return { json: { status: o.found ? 'photo added, but tag/note not saved' : 'failed', recipe: o.name, why: saveErr.message || JSON.stringify(saveErr), link } };
return { json: o.found ? { status: o.replace ? 'photo replaced' : 'photo added', recipe: o.name, looks_like: o.looksLike, from: o.page, link }
  : { status: o.replace ? 'no replacement found' : 'no photo found', recipe: o.name,
      why: o.replace ? `${o.why} - kept the old photo and the REPLACE-Photo tag; tried again in ${s.retryAfterDays || 30} days` : o.why, link } };
