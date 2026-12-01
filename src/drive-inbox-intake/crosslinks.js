// Read the new recipes' addresses; recipes split from one file get a "Related recipes" note linking the others.
const BASE = 'http://your-server:9925';
const reqs = $('One item per recipe').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const made = reqs.map((r, k) => {
  const out = res[k] || {};
  const slug = out.error ? '' : String(out.data || '').replace(/"/g, '').trim();
  return { ...r, slug, createError: out.error ? (typeof out.error === 'string' ? out.error : (out.error.message || JSON.stringify(out.error))) : (slug ? '' : 'Mealie did not return a recipe') };
});
return made.map(m => {
  const payload = JSON.parse(JSON.stringify(m.payload));
  if (m.multi) {
    const lines = made.filter(o => o !== m).map(o => o.slug ? `- [${o.payload.name}](${BASE}/g/home/r/${o.slug})` : `- ${o.payload.name}`);
    const at = payload.notes.findIndex(x => x.title === 'Source');
    payload.notes.splice(at >= 0 ? at : payload.notes.length, 0, { title: 'Related recipes', text: `From the same file, "${m.docName}":\n${lines.join('\n')}` });
  }
  // A recipe that couldn't be created gets a harmless "read" request instead of an update.
  return { json: { ...m, payload, method: m.slug ? 'PATCH' : 'GET', url: m.slug ? `${BASE}/api/recipes/${m.slug}` : `${BASE}/api/app/about` } };
});
