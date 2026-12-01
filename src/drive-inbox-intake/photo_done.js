// Photo result for the report.
const c = $('Check saves').first().json;
const cur = n => { try { const j = $(n).first().json; return j && j.fileId === c.fileId ? j : null; } catch (e) { return null; } };
const pick = cur('Scan photo result') || cur('Pick photo');
if (!pick) return { json: { fileId: c.fileId, photo: 'no photo: the photo step did not finish' } };
if (!pick.found) return { json: { fileId: c.fileId, photo: `no photo: ${pick.why}${pick.scan ? ' (the 4:30 photo run will look online instead)' : ''}` } };
const up = cur('Photo uploaded');
if (!up) return { json: { fileId: c.fileId, photo: 'no photo: the upload step did not finish' } };
return { json: { fileId: c.fileId, photo: up.photo + (up.tagIt && $json.error ? ' (but the photo tag could not be saved)' : '') } };
