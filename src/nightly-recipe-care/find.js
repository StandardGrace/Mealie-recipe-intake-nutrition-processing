// ---- Ingredient fingerprint (shared) ----
// The ingredient lines plus the number of servings, with the ≈ conversions taken out, boiled down to a short code.
// If it changes, the ingredients (or servings) were edited.
const FP_STRIP = /\s*\(≈ [^)]*\)/g;
const fpLine = i => {
  const parsed = !!(i.food || i.unit);
  const t = parsed ? String(i.display || [i.quantity || '', i.unit && i.unit.name, i.food && i.food.name, i.note].filter(Boolean).join(' ')) : String(i.note || i.originalText || i.display || '');
  return t.replace(FP_STRIP, '').toLowerCase().replace(/\s+/g, ' ').trim();
};
const servingsOf = r => Number(r.recipeServings) || Number((String(r.recipeYield || '').match(/\d+(\.\d+)?/) || [])[0]) || 0;
function fingerprint(r) {
  const s = (r.recipeIngredient || []).map(fpLine).filter(Boolean).join('\n') + '|' + servingsOf(r);
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0') + '-' + s.length;
}

// ---- Decide what each recipe needs ----
// ONLY: for testing, put recipe slugs here (the last part of the Mealie link) to work on just those. Empty [] = all.
const ONLY = [];
const NOTE = 'Nutrition (estimated)';
const work = [], baseline = [];
let unreadable = 0;
// Recipes from the first load, plus the second try for any Mealie didn't send the first time.
const first = $('Get full recipes').all().map(i => i.json);
let loaded = first;
try {
  const again = $('Get full recipes (retry)').all().map(i => i.json);
  loaded = [...first.filter(r => r && r.slug), ...again];
} catch (e) { /* every recipe loaded the first time, so there was no second try */ }
let firstError = '';
for (const r of loaded) {
  if (!r || !r.slug || !Array.isArray(r.recipeIngredient)) { unreadable++; if (!firstError && r && r.error) firstError = typeof r.error === 'string' ? r.error : (r.error.message || JSON.stringify(r.error)); continue; }
  if (ONLY.length && !ONLY.includes(r.slug)) continue;
  const ex = r.extras || {};
  const nut = (r.notes || []).find(n => n.title === NOTE);
  const fpNow = fingerprint(r);
  const fpOld = ex.nightly_fp || '';
  const hasLines = (r.recipeIngredient || []).map(fpLine).filter(Boolean).length > 0;
  const retry = !!nut && /nutrition database didn't answer/.test(nut.text || '');

  // Recipes from before this workflow existed (they already have our nutrition note): just record the fingerprint.
  if (!fpOld && nut && !retry) { baseline.push({ slug: r.slug, name: r.name, extras: { ...ex, nightly_fp: fpNow, nightly_tagged: 'yes' } }); continue; }

  const isNew = !fpOld && !nut;
  const changed = !!fpOld && fpOld !== fpNow;
  if (!hasLines) continue; // nothing to work with yet (recipe still being typed in?) - try again another night
  const plan = {
    isNew, changed, retry,
    // tags: once per recipe; 'retry' = the AI didn't answer last time
    tags: (isNew && ex.nightly_tagged !== 'yes' && !ex.drive_file_id) || ex.nightly_tagged === 'retry',
    convert: isNew || changed,
    nutrition: isNew || changed || retry,
  };
  // Nutrition that came with the recipe (from its website, or typed into Mealie) is kept for NEW recipes and only rated.
  // Once the ingredients are edited, those numbers no longer fit, so they get calculated.
  plan.ownNumbers = isNew && String((r.nutrition || {}).carbohydrateContent || '').trim() !== '' && !isNaN(parseFloat((r.nutrition || {}).carbohydrateContent));
  if (!plan.tags && !plan.convert && !plan.nutrition) continue;
  work.push({ slug: r.slug, name: r.name, plan, work: { ...r, extras: ex }, changes: [], warnings: [], pending: [], fields: [] });
}
if (!work.length) work.push({ idle: true, plan: {}, slug: '', name: '', changes: [], warnings: [], pending: [], fields: [] });
return [
  ...baseline.map(b => ({ json: { baseline: true, slug: b.slug, name: b.name, payload: { extras: b.extras } } })),
  ...work.map(w => ({ json: { baseline: false, ...w, unreadable, loadError: firstError } }))
];
