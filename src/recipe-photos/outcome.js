// One result per recipe, whichever way it got here.
const r = $('Loop Over Recipes').first().json;
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const o = { slug: r.slug, name: r.name, query: r.query, replace: r.replace === true, save: !preview, preview, found: $json.found === true, why: $json.why || '' };
if (o.found) {
  Object.assign(o, { img: $json.img, page: $json.page, size: $json.size, ext: $json.ext, confidence: $json.confidence, looksLike: $json.looksLike || '' });
  // Remember the picture so it isn't put on another recipe (this run, and later nights).
  try {
    const st = $getWorkflowStaticData('global');
    const used = st.usedPhotos || {};
    used[String(o.img).split('?')[0].toLowerCase()] = r.slug;
    const keys = Object.keys(used);
    if (keys.length > 3000) keys.slice(0, keys.length - 3000).forEach(k => delete used[k]);
    st.usedPhotos = used;
  } catch (e) {}
}
const out = { json: o };
if (o.found && $input.first().binary && $input.first().binary.photo) out.binary = { photo: $input.first().binary.photo };
return out;
