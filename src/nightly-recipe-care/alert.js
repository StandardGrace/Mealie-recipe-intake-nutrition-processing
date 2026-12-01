// Send this run's result to "Recipe system alerts": it checks in with Uptime Kuma, and posts to Discord if
// anything below went wrong. Previews send nothing.
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const items = $input.all().map(i => i.json);
const problems = [];
for (const r of items) {
  if (r.FAILED) problems.push(`${r.FAILED}: could not be saved - ${r.reason}`);
  else if (r.warnings) problems.push(`${r.recipe}: ${r.warnings} (tried again tomorrow night)`);
}
let unreadable = 0, loadError = '';
try { const w = $('Find work').all().map(i => i.json).find(x => !x.baseline) || {}; unreadable = w.unreadable || 0; loadError = w.loadError || ''; } catch (e) {}
if (unreadable) problems.push(`${unreadable} recipe(s) could not be loaded from Mealie even on a second try${loadError ? ` (Mealie said: ${String(loadError).slice(0, 150)})` : ''}`);
try { const fp = $('Fingerprints saved').first().json; if (fp.failed) problems.push(`${fp.failed} fingerprint(s) could not be saved (Mealie busy; tried again tomorrow night)`); } catch (e) {}
return { json: { send: !preview, workflow: 'Nightly recipe care', summary: (items[0] || {}).summary || '', problems } };
