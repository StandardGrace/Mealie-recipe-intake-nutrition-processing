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

// ---- Put together the Mealie update for this recipe ----
const it = $json;
if (it.idle) return { json: { idle: true, save: false } };
const w = { ...it.work };
const extras = { ...(w.extras || {}) };
// The fingerprint is only updated once nutrition is done, so anything unfinished is picked up again tomorrow night.
if (!it.pending.includes('nutrition')) extras.nightly_fp = fingerprint(w);
// A one-off mark for this save, so a slow save can be recognised later and never sent twice at once.
extras.nightly_save = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const fields = new Set([...it.fields, 'extras']);
const payload = {};
for (const f of fields) payload[f] = f === 'extras' ? extras : w[f];
const s = $('Settings').first().json;
const preview = s.previewOnly === true || String(s.previewOnly).toLowerCase() === 'true';
const what = it.plan.isNew ? 'new recipe' : it.plan.changed ? 'ingredients or servings changed' : it.plan.retry ? 'nutrition retry' : 'tags retry';
return { json: {
  save: !preview, preview, slug: it.slug, name: it.name, what, changes: it.changes, warnings: it.warnings,
  nutrition: it.nutrition || null,
  addedNote: ((w.notes || []).find(n => n.title === 'Added automatically') || {}).text || '',
  payload
} };
