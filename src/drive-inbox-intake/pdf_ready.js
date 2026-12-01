// The file as a PDF (downloaded as one, or converted from a photo or Word file), ready to be read.
const f = $('Loop Over Files').first().json;
const b = $input.first().binary;
const err = $input.first().json && $input.first().json.error;
if (!b || !b.data || err) {
  return { json: { fileId: f.fileId, name: f.name, kind: f.kind, readError: `Could not ${f.kind === 'pdf' ? 'download' : 'convert'} the file${err ? ': ' + (err.message || JSON.stringify(err)) : ''}` } };
}
return { json: { fileId: f.fileId, name: f.name, kind: f.kind }, binary: { data: b.data } };
