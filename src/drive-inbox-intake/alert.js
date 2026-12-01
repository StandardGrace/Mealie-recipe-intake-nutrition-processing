// Send this run's result to "Recipe system alerts": it checks in with Uptime Kuma, and posts to Discord if
// anything below went wrong. Previews send nothing.
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const items = $input.all().map(i => i.json);
const problems = [];
for (const r of items) {
  if (r.status === 'failed') problems.push(`${r.file}: not imported - ${r.reason} (left in the Inbox, tried again tomorrow night)`);
  if (r.status === 'imported' && /could not be moved or renamed/.test(r.inbox || '')) problems.push(`${r.file}: imported, but it ${r.inbox}`);
  if (r.status === 'imported' && /Mealie refused/.test(r.photo || '')) problems.push(`${r.file}: ${r.photo}`);
}
return { json: { send: !preview, workflow: 'Drive Inbox intake', summary: (items[0] || {}).summary || '', problems } };
