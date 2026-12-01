// Ask the vision model to look at the cut-out: is it really the food photo, without a chunk of the recipe's
// printed text in it? No "does it match the recipe" question: the page holds only this recipe, so a food
// photo on it is this recipe's photo (asking made the model turn down a right one).
const s = $('Settings').first().json;
const job = $('Photo job').first().json;
const area = $('Choose photo area').first().json;
const it = $input.first();
if (it.json && it.json.error) return { json: { skip: true, fileId: job.fileId, why: `could not cut the photo out (${String(it.json.error.message || it.json.error).slice(0, 120)})` } };
const key = it.binary && (it.binary.photo ? 'photo' : Object.keys(it.binary)[0]);
let buf = null;
try { buf = key ? await this.helpers.getBinaryDataBuffer(0, key) : null; } catch (e) {}
if (!buf || !buf.length) return { json: { skip: true, fileId: job.fileId, why: 'the cut-out came back empty' } };
const prompt = `This picture was cut out of a cookbook page, from the recipe "${job.name}".

Answer in this order:
- dish_seen: in 2 to 6 words, the food you see.
- is_food_photo: it is a real photograph of food (not a drawing, an icon, or a page of text).
- mostly_photo: the photo fills the picture; there is no large block of printed recipe text, ingredient list or steps in it. A small caption, a title or a thin border is fine.
- whole_photo: the photo doesn't look cut off in the middle of the dish.
- confidence: 0 to 100, how sure you are that this is a clean, complete food photo.`;
const schema = { type: 'object', properties: { dish_seen: { type: 'string' }, is_food_photo: { type: 'boolean' }, mostly_photo: { type: 'boolean' },
  whole_photo: { type: 'boolean' }, confidence: { type: 'number' } },
  required: ['dish_seen', 'is_food_photo', 'mostly_photo', 'whole_photo', 'confidence'] };
const body = { model: s.visionModel, stream: false, format: schema,
  options: { temperature: 0.1, top_p: 0.8, top_k: 20, num_ctx: 16384, num_predict: 400 },
  messages: [{ role: 'user', content: prompt, images: [buf.toString('base64')] }] };
const request = await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(body)), 'check.json', 'application/json');
return { json: { fileId: job.fileId, size: `${area.w}x${area.h}`, page: area.page }, binary: { request, photo: { ...it.binary[key], fileName: 'photo.jpg', mimeType: 'image/jpeg' } } };
