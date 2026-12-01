// Which recipes to search for tonight: newest first, at most maxPerRun. A recipe whose last search found
// nothing waits retryAfterDays before it's tried again, so it doesn't block the rest.
const s = $('Settings').first().json;
const max = Number(s.maxPerRun) || 10;
const waitDays = Number(s.retryAfterDays) || 30;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
// testSlugs (Settings): search just those recipes, all of them, ignoring maxPerRun and the retry wait. In a
// preview they're searched even if they already have a photo, to compare; a real run never replaces a photo.
const test = String(s.testSlugs || '').split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
const now = Date.now();
const lineOf = i => String((i.food || i.unit) ? (i.display || '') : (i.note || i.originalText || i.display || '')).replace(/\s*\(≈ [^)]*\)/g, '').trim();
// Recipes from the first load, plus any that only came through on the second, slower try.
const first = $('Get full recipes').all().map(i => i.json);
let again = []; try { again = $('Get full recipes (retry)').all().map(i => i.json); } catch (e) {}
const loaded = [...first, ...again].filter(r => r && r.slug);
const asked = $('Need photos').all().map(i => i.json.slug).filter(Boolean);
const unreadable = asked.filter(slug => !loaded.some(r => r.slug === slug)).length;
// REPLACE-Photo: the recipe's photo is wrong. Searched again (ahead of new recipes), avoiding the page the
// wrong photo came from; the photo is swapped and the tag removed when a good one is found.
const isReplace = r => !!r.image && (r.tags || []).some(t => /^replace[-\s]*photo$/i.test(t.name));
let all = loaded.filter(r => !r.image || isReplace(r) || (test.length && preview));
if (test.length) all = all.filter(r => test.includes(r.slug));
const waiting = [], ready = [];
for (const r of all) {
  const m = String((r.extras || {}).photo_search || '').match(/^none:(\d{4}-\d{2}-\d{2})/);
  if (m && !test.length && now - Date.parse(m[1]) < waitDays * 864e5) waiting.push(r.slug); else ready.push(r);
}
ready.sort((a, b) => (isReplace(b) - isReplace(a)) || String(b.createdAt || b.dateAdded || '').localeCompare(String(a.createdAt || a.dateAdded || '')));
const todo = test.length ? ready : ready.slice(0, max);
const meta = { test: test.length > 0, replacing: ready.filter(isReplace).length, eligible: ready.length, waiting: waiting.length, unreadable };
if (!todo.length) return [{ json: { idle: true, ...meta } }];
return todo.map((r, k) => {
  const clean = String(r.name || '').replace(/\([^)]*\)|\{[^}]*\}|\[[^\]]*\]/g, ' ').replace(/\brecipe\b/ig, ' ').replace(/[!?*]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { json: { slug: r.slug, name: r.name, query: `${clean} recipe`,
    description: String(r.description || '').slice(0, 300),
    ingredients: (r.recipeIngredient || []).map(lineOf).filter(Boolean).slice(0, 10),
    replace: isReplace(r) || (!!r.image && test.length > 0),
    // pages a wrong photo may have come from: our own Photo note, and the site the recipe was imported from
    avoidPages: [((r.notes || []).find(n => n.title === 'Photo') || {}).text, r.orgURL]
      .map(t => (String(t || '').match(/https?:\/\/\S+/) || [''])[0]).filter(Boolean),
    ...(k === 0 ? meta : {}) } };
});
