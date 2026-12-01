// Put the pages back together. If any page failed or was cut off, the whole file falls back to OCR instead.
const f = $('Check text').first().json;
const rs = $input.all().map(i => i.json);
const problems = [];
const texts = rs.map((r, k) => {
  if (!r || r.noPages) { problems.push(`the pages could not be turned into images (${(r && r.why) || 'unknown'})`); return ''; }
  if (r.error) { problems.push(`page ${k + 1}: ${r.error.message || JSON.stringify(r.error)}`); return ''; }
  if (r.done_reason === 'length') { problems.push(`page ${k + 1}: the answer was cut off`); return ''; }
  const t = String((r.message && r.message.content) || '').trim();
  if ((t.match(/[A-Za-zÀ-ÿ]/g) || []).length < 50) problems.push(`page ${k + 1}: almost no text read`);
  return t;
});
const out = { json: { fileId: f.fileId, name: f.name, kind: f.kind, scanned: true } };
if (problems.length) {
  out.json.visionOk = false; out.json.visionProblem = problems.join('; ');
  const b = $('Check text').first().binary;
  if (b) out.binary = b; // the PDF, for the OCR fallback
} else {
  out.json.visionOk = true; out.json.readBy = 'vision model'; out.json.text = texts.join('\n\n');
}
return out;
