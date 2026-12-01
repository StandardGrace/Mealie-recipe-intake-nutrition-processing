// Recipes to look at: the testSlugs list in Settings if it has any, otherwise every recipe with no photo yet
// plus every recipe tagged REPLACE-Photo (a wrong photo to replace).
// Each is loaded in full next (to see when a search last came up empty).
const s = $('Settings').first().json;
const test = String(s.testSlugs || '').split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
const need = test.length ? test.map(slug => ({ json: { slug } }))
  : ($('Get all recipes').first().json.items || []).filter(r => !r.image || (r.tags || []).some(t => /^replace[-\s]*photo$/i.test(t.name))).map(r => ({ json: { slug: r.slug } }));
return need.length ? need : [{ json: { none: true } }];
