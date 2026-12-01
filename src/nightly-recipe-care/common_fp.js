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
