// Was the photo accepted by Mealie? If so, add the photo tag: "Photo: Scan" for a photo cut from a scan,
// "Photo: Online" for one taken from a saved web page (if that tag exists in Mealie).
const c = $('Check saves').first().json;
// Only trust a step's output if it belongs to this file (in a loop, a step that didn't run this time still
// shows its output from an earlier file).
const cur = n => { try { const j = $(n).first().json; return j && j.fileId === c.fileId ? j : null; } catch (e) { return null; } };
const pick = cur('Scan photo result') || cur('Pick photo') || {};
const scan = pick.scan === true;
const label = scan ? 'Photo: Scan' : 'Photo: Online';
const ok = !$json.error;
const tagItems = $('Get tag list').first().json.items || [];
const photoTag = tagItems.find(t => (scan ? /^photo:?\s*scan$/i : /^photo:?\s*online$/i).test(t.name));
const tags = [...(c.recipes[0].tags || []), ...(photoTag ? [{ id: photoTag.id, name: photoTag.name, slug: photoTag.slug }] : [])];
const what = scan ? `photo cut from the scan (page ${pick.page}, ${pick.size}, looks like ${pick.looksLike})` : `photo added from the PDF (${pick.size})`;
return { json: { fileId: c.fileId, slug: pick.slug || c.recipes[0].slug, uploaded: ok, tagIt: ok && !!photoTag, tags,
  photo: ok ? `${what}${photoTag ? '' : ` - no "${label}" tag found in Mealie, so not tagged`}` : `photo found but Mealie refused it (${$json.error.message || JSON.stringify($json.error)})` } };
