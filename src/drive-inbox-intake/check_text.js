// Did the PDF have real text in it? If not (a scan or a photo), it goes through OCR.
const f = $('PDF ready').first().json;
const text = typeof $json.data === 'string' ? $json.data : '';
const letters = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
const needsOcr = !f.readError && (f.kind === 'image' || letters < 60);
const out = { json: { fileId: f.fileId, name: f.name, kind: f.kind, text: needsOcr ? '' : text, scanned: false, needsOcr,
  ...(f.readError ? { readError: f.readError } : (!needsOcr && $json.error ? { readError: 'Stirling PDF could not read the text' } : {})) } };
const b = $('PDF ready').first().binary;
if (needsOcr && b) out.binary = b;
return out;
