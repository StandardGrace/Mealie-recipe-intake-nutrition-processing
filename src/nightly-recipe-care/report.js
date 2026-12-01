// Runs once at the end.
const rs = $input.all().map(i => i.json).filter(r => r.status !== 'idle');
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const found = $('Find work').all().map(i => i.json);
const base = found.filter(x => x.baseline).length;
const firstWork = found.find(x => !x.baseline) || {};
const unreadable = firstWork.unreadable || 0;
const ok = rs.filter(r => r.status !== 'failed');
const failed = rs.filter(r => r.status === 'failed');
const warned = ok.filter(r => r.warnings);
const parts = [`${ok.length} recipe(s) worked on`];
if (failed.length) parts.push(`${failed.length} could not be saved`);
if (warned.length) parts.push(`${warned.length} with something left for tomorrow night`);
if (base && preview) parts.push(`${base} existing recipe(s) would get their fingerprint recorded`);
else if (base) {
  let fp = null; try { fp = $('Fingerprints saved').first().json; } catch (e) {}
  if (fp) parts.push(`${fp.ok} existing recipe(s) got their fingerprint recorded${fp.failed ? `, ${fp.failed} didn't (Mealie busy - tried again tomorrow night)` : ''}`);
}
if (unreadable) parts.push(`${unreadable} recipe(s) could not be loaded from Mealie even on a second try (tried again tomorrow night${firstWork.loadError ? `; Mealie said: ${String(firstWork.loadError).slice(0, 150)}` : ''})`);
return [
  { json: { summary: `${preview ? 'PREVIEW (nothing saved): ' : ''}${parts.join(', ')}.` } },
  ...ok.map(r => ({ json: r })),
  ...failed.map(r => ({ json: { FAILED: r.recipe, reason: r.reason, link: r.link } }))
];
