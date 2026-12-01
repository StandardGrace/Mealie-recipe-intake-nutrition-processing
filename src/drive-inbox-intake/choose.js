// Which files in the Inbox to work on.
const s = $('Settings').first().json;
const files = $input.all().map(i => i.json).filter(f => f && f.id && f.mimeType !== 'application/vnd.google-apps.folder');
// Files already turned into recipes (their link is saved on the recipe) are never imported twice,
// even if moving them out of the Inbox failed.
const done = new Set();
for (const r of ($('Get all recipes').first().json.items || [])) {
  for (const m of String(r.orgURL || '').matchAll(/[-\w]{25,}/g)) done.add(m[0]);
}
const kindOf = mt => {
  if (mt === 'application/vnd.google-apps.document') return 'doc';
  if (mt === 'application/pdf') return 'pdf';
  if (/^image\//.test(mt)) return 'image';
  if (/wordprocessingml|msword|opendocument\.text|rtf|text\/plain/.test(mt)) return 'office';
  return '';
};
const todo = [], skipped = [];
for (const f of files) {
  const kind = kindOf(f.mimeType);
  if (done.has(f.id)) { if (/^✓ Imported/.test(f.name)) continue; skipped.push({ file: f.name, why: 'already imported earlier, but still in the Inbox (it could not be moved) - you can remove it' }); continue; }
  if (!kind) { skipped.push({ file: f.name, why: `file type not supported (${f.mimeType})` }); continue; }
  todo.push({ fileId: f.id, name: f.name, mimeType: f.mimeType, kind });
}
if (!todo.length) return [{ json: { idle: true, skipped } }];
return todo.map((t, i) => ({ json: { ...t, ...(i === 0 ? { skipped } : {}) } }));
