// Put the recipes back together by file. A file is only saved if EVERY recipe in it was read successfully,
// so a half-read file is left in the Inbox and tried again the next night.
const byFile = new Map();
for (const r of $input.all().map(i => i.json).filter(r => r && r.fileId)) {
  if (!byFile.has(r.fileId)) byFile.set(r.fileId, []);
  byFile.get(r.fileId).push(r);
}
if (!byFile.size) return [{ json: { idle: true } }];
const used = new Set();
const key = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
return [...byFile.values()].map(rs => {
  rs.sort((a, b) => a.jobIndex - b.jobIndex);
  for (const r of rs) {
    if (r.error || !r.name) continue;
    let name = String(r.name).trim();
    if (used.has(key(name))) name = `${name} (${r.docName})`;
    used.add(key(name));
    r.name = name;
  }
  const f = rs[0];
  const failures = rs.filter(r => r.error);
  return { json: {
    fileId: f.fileId, docName: f.docName, kind: f.kind, scanned: !!f.scanned, readBy: f.readBy || '', visionProblem: f.visionProblem || '',
    ok: failures.length === 0,
    failures: failures.map(r => ({ recipe: (r.target && r.target.name) || r.docName, reason: r.error })),
    recipes: rs
  } };
});
