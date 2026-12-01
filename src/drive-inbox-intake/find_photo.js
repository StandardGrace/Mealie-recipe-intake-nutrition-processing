// Ask the vision model where the food photo is on each scanned page. Qwen3-VL gives boxes on a 0-1000 scale
// of the page's width and height, so the page's real size doesn't matter. One request per page (at most 6),
// sent as a file because n8n expressions can't carry a whole page image.
const s = $('Settings').first().json;
const job = $('Photo job').first().json;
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
  }
  return null;
}
const inErr = ($input.first() && $input.first().json && $input.first().json.error) || null;
const pages = [], skipped = [];
const items = $input.all();
for (let i = 0; i < items.length; i++) {
  const b = items[i].binary || {};
  for (const key of Object.keys(b)) {
    let buf;
    try { buf = await this.helpers.getBinaryDataBuffer(i, key); } catch (e) { continue; }
    const d = size(buf);
    if (!d) { skipped.push(`${b[key].fileName || key} is not a JPG or PNG`); continue; }
    pages.push({ i, key, name: String(b[key].fileName || key), ...d, b64: buf.toString('base64') });
  }
}
pages.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
if (!pages.length) {
  const why = inErr ? `could not get the scanned pages (${String(inErr.message || JSON.stringify(inErr)).slice(0, 120)})`
    : (skipped.length ? `the vision model can't open the scan (${skipped.join('; ')})` : 'could not get the scanned pages');
  return [{ json: { noPages: true, fileId: job.fileId, why } }];
}
const prompt = `This is a page from a cookbook. Locate the photograph of food on this page (a real photo of the dish, not text, a drawing, an icon or a decorative border). Report bbox coordinates in JSON format, like [{"bbox_2d": [x1, y1, x2, y2], "label": "food photo"}]. If there is no photograph of food on the page, answer [].`;
const out = [];
for (const p of pages.slice(0, 6)) {
  const body = { model: s.visionModel, stream: false,
    options: { temperature: 0.1, top_p: 0.8, top_k: 20, num_ctx: 16384, num_predict: 300 },
    messages: [{ role: 'user', content: prompt, images: [p.b64] }] };
  const request = await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(body)), `find-${out.length + 1}.json`, 'application/json');
  out.push({ json: { fileId: job.fileId, page: out.length + 1, w: p.w, h: p.h, ext: p.ext },
    binary: { request, page: { ...items[p.i].binary[p.key], fileName: `page.${p.ext}`, mimeType: p.ext === 'png' ? 'image/png' : 'image/jpeg' } } });
}
return out;
