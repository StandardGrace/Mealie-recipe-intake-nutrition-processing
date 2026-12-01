// The outcome of the scan photo search, whichever step it ended at.
const job = $('Photo job').first().json;
const a = $input.first().json || {};
const fail = why => ({ json: { found: false, scan: true, fileId: job.fileId, slug: job.slug, preview: job.preview, why } });
if (a.found === false || a.skip) return fail(a.why || 'no photo found');
let v = null;
try { v = JSON.parse(a.message.content); } catch (e) {}
if (!v) return fail(`the vision model gave no answer when checking the cut-out${a.error ? ` (${String(a.error.message || a.error).slice(0, 120)})` : ''}`);
const chk = $('Check cut photo').first();
const fails = ['is_food_photo', 'mostly_photo', 'whole_photo'].filter(f => v[f] !== true);
const conf = Number(v.confidence) || 0;
const seen = String(v.dish_seen || '?').slice(0, 60);
if (fails.length || conf < 60) return fail(`the cut-out was rejected: looks like ${seen} (${fails.length ? fails.join(', ') + ' failed' : 'low confidence'}, ${conf})`);
return { json: { found: true, scan: true, fileId: job.fileId, slug: job.slug, preview: job.preview, ext: 'jpg',
  size: chk.json.size, page: chk.json.page, looksLike: seen, confidence: conf },
  binary: { photo: chk.binary.photo } };
