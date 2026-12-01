// Check each downloaded picture (a real JPG or PNG, big enough, photo-shaped, not too huge for the vision
// model), up to candidatesPerRecipe of them, and build the vision model's question for it. The question goes out as a file, because n8n
// expressions can't carry a whole picture.
const s = $('Settings').first().json;
const r = $('Loop Over Recipes').first().json;
const cands = $('Candidates').all().map(i => i.json);
function size(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), ext: 'png' };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), ext: 'jpg' };
      i += 2 + b.readUInt16BE(i + 2);
    }
    return null;
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), ext: 'webp' };
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, ext: 'webp' };
    if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, ext: 'webp' }; }
  }
  return null;
}
const prompt = `Recipe: ${r.name}${r.description ? ` - ${r.description}` : ''}
Main ingredients: ${(r.ingredients || []).join('; ') || 'not listed'}

Look closely at the image. Answer in this order:
- dish_seen: in 2 to 6 words, the food you actually see in the picture, described as if you had not been told the recipe name (for example "chocolate chip cookies", "glass of iced coffee", "raw vegetables on a board").
- is_food_photo: it is a real photograph of prepared food (not a drawing, cartoon, product package, menu or screenshot).
- single_dish: it shows one dish, not a collage, a grid of step-by-step photos, or several unrelated dishes.
- matches: true only if the food you described in dish_seen is clearly this recipe's dish: the same kind of food, with its main ingredients visible where you would expect to see them. Answer false if it is a different kind of food (cookies are not patties, a donut is not a cake, eggs in a pan are not a baked potato), if it shows only raw ingredients, or if it is too generic to tell ("a plate of food"). If you are unsure, answer false.
- confidence: 0 to 100, how sure you are that a cook would recognise this photo as this recipe.`;
const schema = { type: 'object', properties: { dish_seen: { type: 'string' }, is_food_photo: { type: 'boolean' }, single_dish: { type: 'boolean' }, matches: { type: 'boolean' }, confidence: { type: 'number' } },
  required: ['dish_seen', 'is_food_photo', 'single_dish', 'matches', 'confidence'] };
const n = Number(s.candidatesPerRecipe) || 4;
const out = [], rejected = [];
const items = $input.all();
for (let i = 0; i < items.length && out.length < n; i++) {
  const c = cands[i] || {};
  const it = items[i];
  if (it.json && it.json.error) { rejected.push(`could not download (${String(it.json.error.message || it.json.error).slice(0, 100)})`); continue; }
  const key = it.binary && Object.keys(it.binary)[0];
  if (!key) { rejected.push('download was empty'); continue; }
  let buf;
  try { buf = await this.helpers.getBinaryDataBuffer(i, key); } catch (e) { rejected.push('could not read the download'); continue; }
  const d = size(buf);
  if (!d) { rejected.push('not a JPG, PNG or WebP picture'); continue; }
  if (d.ext === 'webp') { rejected.push(`WebP picture, which the vision model can't open (${d.w}x${d.h})`); continue; }
  if (d.w < 400 || d.h < 300) { rejected.push(`too small (${d.w}x${d.h})`); continue; }
  if (d.w * d.h > 3e6) { rejected.push(`too large for the vision model (${d.w}x${d.h})`); continue; }
  if (d.w / d.h > 2 || d.w / d.h < 0.6) { rejected.push(`wrong shape (${d.w}x${d.h})`); continue; }
  const body = { model: s.visionModel, stream: false, format: schema,
    options: { temperature: 0.1, top_p: 0.8, top_k: 20, num_ctx: 8192, num_predict: 400 },
    messages: [{ role: 'user', content: prompt, images: [buf.toString('base64')] }] };
  const request = await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(body)), 'check.json', 'application/json');
  out.push({ json: { ...c, w: d.w, h: d.h, ext: d.ext }, binary: { request, photo: { ...it.binary[key], fileName: `photo.${d.ext}`, mimeType: `image/${d.ext === 'jpg' ? 'jpeg' : d.ext}` } } });
}
if (!out.length) return [{ json: { none: true, why: `no usable pictures: ${rejected.join('; ') || 'none downloaded'}` } }];
if (rejected.length) out[0].json.rejectedEarlier = rejected;
return out;
