// Text of a Google Doc.
const f = $('Loop Over Files').first().json;
const text = typeof $json.data === 'string' ? $json.data : '';
return { json: { fileId: f.fileId, name: f.name, kind: f.kind, text, scanned: false, ...(text.trim() ? {} : { readError: 'Could not download or read the document text' }) } };
