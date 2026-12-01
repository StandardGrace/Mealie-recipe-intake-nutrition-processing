// One request per page for the vision model, which reads the page image itself (much better than OCR on
// fractions, columns and layout). Pages come from Stirling PDF as images at 200 dpi, which keeps each page
// to a few thousand tokens.
const s = $('Settings').first().json;
const pages = [], seen = [];
const inErr = ($input.first() && $input.first().json && $input.first().json.error) || null;
const items = $input.all();
for (let i = 0; i < items.length; i++) {
  const b = items[i].binary || {};
  for (const key of Object.keys(b)) {
    seen.push(`${key}: ${b[key].mimeType || '?'} ${b[key].fileName || ''}`.trim());
    if (!/^image\//.test(b[key].mimeType || '') && !/\.(jpe?g|png)$/i.test(b[key].fileName || '')) continue;
    let buf;
    try { buf = await this.helpers.getBinaryDataBuffer(i, key); } catch (e) { continue; }
    pages.push({ name: String(b[key].fileName || key), b64: buf.toString('base64') });
  }
}
pages.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
if (!pages.length) {
  const why = inErr ? `Stirling PDF error: ${inErr.message || JSON.stringify(inErr)}` : (seen.length ? `no page images among: ${seen.join('; ')}` : 'Stirling PDF sent back nothing');
  return [{ json: { noPages: true, why } }];
}
const prompt = `Transcribe this cookbook page exactly as printed, as plain text.
- Keep every amount and fraction exactly as printed (½ stays ½, 1¼ stays 1¼). Never drop or change a number.
- Keep each recipe's title, servings, ingredients and steps together and in order, even when the page is laid out in columns.
- Include notes, nutrition information and times printed with a recipe.
- Leave out page numbers and the book's running headers.`;
// The request goes out as a file, not through an n8n expression: expressions can't carry an image this big
// (the request arrived empty when we tried).
const out = [];
for (let k = 0; k < pages.length; k++) {
  const body = { model: s.visionModel, stream: false,
    options: { temperature: 0.2, top_p: 0.8, top_k: 20, num_ctx: 16384, num_predict: 6000 },
    messages: [{ role: 'user', content: prompt, images: [pages[k].b64] }] };
  const request = await this.helpers.prepareBinaryData(Buffer.from(JSON.stringify(body)), `page-${k + 1}.json`, 'application/json');
  out.push({ json: { page: k + 1, pages: pages.length }, binary: { request } });
}
return out;
