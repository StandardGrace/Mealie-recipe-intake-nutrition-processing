// Text read by OCR from a scan or photo.
const f = $('Check text').first().json;
// (OCR is the fallback when the vision model is switched off or couldn't read the pages)
let visionProblem = ''; try { const j = $('Join pages').first().json; if (j.fileId === f.fileId) visionProblem = j.visionProblem || ''; } catch (e) {}
const text = typeof $json.data === 'string' ? $json.data : '';
const letters = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
return { json: { fileId: f.fileId, name: f.name, kind: f.kind, text, scanned: true, readBy: 'OCR', ...(visionProblem ? { visionProblem } : {}),
  ...(letters < 50 ? { readError: $json.error ? 'OCR failed in Stirling PDF' : 'OCR found almost no text in the scan' } : {}) } };
