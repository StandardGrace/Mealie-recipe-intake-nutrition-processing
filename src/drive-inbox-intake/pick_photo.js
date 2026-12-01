// Pick the recipe's main photo from the pictures inside the PDF: the biggest one that looks like a photo
// (not a logo, icon or long banner ad).
const c = $('Check saves').first().json;
const slug = c.recipes[0].slug;
function size(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), ext: 'png' };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), ext: 'jpg' };
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return { w: 0, h: 0, ext: 'jpg' };
  }
  return null;
}
// The pictures, unzipped from Stirling's answer.
const unz = $input.first();
const keys = unz && unz.binary && !unz.json.error ? Object.keys(unz.binary) : [];
let best = null;
for (const key of keys) {
  let buf;
  try { buf = await this.helpers.getBinaryDataBuffer(0, key); } catch (e) { continue; }
  const d = size(buf);
  if (!d || d.w < 300 || d.h < 200) continue;
  const ratio = d.w / d.h;
  if (ratio > 2.5 || ratio < 0.5) continue;
  const area = d.w * d.h;
  if (!best || area > best.area) best = { key, ...d, area };
}
if (!best) return { json: { found: false, fileId: c.fileId, slug, why: keys.length ? 'no picture in the PDF looked like a recipe photo' : 'no pictures found in the PDF (or Stirling could not extract them)' } };
const bin = unz.binary[best.key];
return { json: { found: true, fileId: c.fileId, slug, ext: best.ext, size: `${best.w}x${best.h}` }, binary: { photo: { ...bin, fileName: `photo.${best.ext}`, mimeType: best.ext === 'png' ? 'image/png' : 'image/jpeg' } } };
