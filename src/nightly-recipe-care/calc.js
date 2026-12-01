// Add it all up, per serving, and prepare the Mealie update.
const BASE = 'http://your-server:9925';

// LIMITS (grams of net carbs per serving) by meal-type tag. If a recipe has a meal tag AND a snack tag, the meal limit is used.
const MEAL_TAGS = ['Breakfast', 'Lunch', 'Dinner', 'Soup & Stew', 'Salad'];
const SNACK_TAGS = ['Side Dish', 'Dessert', 'Appetizer/Snack', 'Drink', 'Bread & Baking', 'Sauce/Gravy/Dressing'];
const MEAL_LIMIT = 45, SNACK_LIMIT = 15;
// Recipes with no meal-type tag at all get the snack limit (the safer choice).

const NUTRIENTS = { 208: 'kcal', 205: 'carbs', 291: 'fibre', 269: 'sugar', 203: 'protein', 204: 'fat', 606: 'satfat', 601: 'chol', 307: 'sodium' };

const ai = $('Foods to look up').first().json.ai; // the AI picks (first or second try)
const it = $('Build AI request').first().json.it;
const recipe = it.work;

// Nutrient values per 100 g, by food code (first try plus the retry for anything that didn't answer).
const per100 = {};
for (const i of [...$('Get nutrients').all(), ...$input.all()]) {
  const n = i.json;
  if (!n || !n.food_code || !(n.nutrient_name_id in NUTRIENTS)) continue;
  (per100[n.food_code] = per100[n.food_code] || {})[NUTRIENTS[n.nutrient_name_id]] = Number(n.nutrient_value) || 0;
}

const total = { kcal: 0, carbs: 0, fibre: 0, sugar: 0, protein: 0, fat: 0, satfat: 0, chol: 0, sodium: 0 };
const counted = [], unmatched = [], extras = [], skipped = [];
// Toppings and optional extras ("for serving", "optional"...) are never counted - the amount is up to you. They're listed separately.
const EXTRA = /for serving|to serve|optional|garnish|topping|if desired/i;
const components = [], noCarb = [], lookupFailed = [];
const NEGLIGIBLE = /\b(pepper|peppercorns?|cloves?|seasoning|spices?|herbs?|mustard|bou?ill?on|bullion|matcha|chil(?:i|e|ie)s?|jalape[nñ]os?|cumin|paprika|oregano|basil|thyme|rosemary|sage|parsley|cilantro|dill|cinnamon|nutmeg|allspice|ginger|turmeric|curry powder|garlic powder|onion powder|red pepper flakes|cayenne|vanilla|food colou?ring|extract|zest)\b/i;
const NOT_NEGLIGIBLE = /bell peppers?|sweet peppers?|stuffed|roasted red peppers?|\b\d+\s*(cups?)\b.*(parsley|cilantro|basil)/i;
const TRIVIAL = /\b(water|ice|salt|cooking spray|spray|for greasing|greasing|baking soda|baking powder|cream of tartar|yeast|gelatin|wafer paper|rice paper|toothpicks?|skewers?|foil|parchment)\b|to taste|as needed/i;
const NO_CARB = /\b(chicken|beef|steak|roast|pork|turkey|lamb|veal|ham|bacon|fish|salmon|tuna|cod|tilapia|shrimp|prawns?)\b/i;
const HAS_CARB = /breaded|nuggets?|tenders|meatballs?|sauce|soup|gravy|stuffing|glazed|honey|sweet|teriyaki|bbq|barbecue|marinated|seasoned|patties|broth|stock|bouillon/i;
for (const p of ai.picks) {
  if (p.component) { components.push(p.text); continue; }
  // "1 cup cheddar, plus more for topping" still counts the cup - only the extra is left out.
  if (EXTRA.test(p.text.replace(/,?\s*(plus|and) (more|extra)\b.*$/i, ''))) { extras.push(p.text); continue; }
  const v = per100[p.food_code];
  if (p.skip) {
    // Only accept the AI's "negligible" for things that really are (seasonings, water, leavening...);
    // a real ingredient it skipped (e.g. a can of beans) is counted if it has a match, otherwise it blocks the rating.
    if (NEGLIGIBLE.test(p.text) || TRIVIAL.test(p.text) || !p.food_code && /^\s*(a\s+)?(pinch|dash|sprinkle|drop)/i.test(p.text)) { skipped.push(p.text); continue; }
    if (p.food_code && p.grams && !v) { lookupFailed.push(p.text); continue; }
    if (!(p.food_code && p.grams && v)) { unmatched.push(p.text); continue; }
  }
  if (p.food_code && p.grams && !v) { lookupFailed.push(p.text); continue; }
  if (!p.skip && (!p.food_code || !p.grams || !v)) {
    // Seasonings and plain meat that didn't match don't change the carbs - they don't block a rating.
    if (NEGLIGIBLE.test(p.text) && !NOT_NEGLIGIBLE.test(p.text)) { skipped.push(p.text); continue; }
    if (NO_CARB.test(p.text) && !HAS_CARB.test(p.text)) { noCarb.push(p.text); continue; }
    unmatched.push(p.text); continue;
  }
  for (const k of Object.keys(total)) total[k] += (v[k] || 0) * p.grams / 100;
  counted.push(`${p.text} → ${p.food} (${Math.round(p.grams)} g${p.how && p.how.includes('estimated') ? ', weight estimated' : ''}): ${Math.round((v.carbs || 0) * p.grams / 100)} g carbs, ${Math.round((v.fibre || 0) * p.grams / 100)} g fibre`);
}

// Servings
const servings = Number(recipe.recipeServings) || Number((String(recipe.recipeYield || '').match(/\d+(\.\d+)?/) || [])[0]) || 0;
const servingsEstimated = (recipe.tags || []).some(t => t.name === 'Servings Estimated');

// Per serving: printed cookbook values win if present, otherwise the calculation.
let ps, source;
if (ai.printed) {
  const x = ai.printed;
  ps = { kcal: x.calories, carbs: x.carbohydrate, fibre: x.fibre, sugar: x.sugar, protein: x.protein, fat: x.fat, satfat: null, chol: null, sodium: x.sodium };
  source = 'printed';
} else if (servings > 0) {
  ps = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / servings]));
  source = 'calculated';
}

const tagNames = (recipe.tags || []).map(t => t.name);
const isMeal = tagNames.some(t => MEAL_TAGS.includes(t));
const isSnack = tagNames.some(t => SNACK_TAGS.includes(t));
const limit = isMeal ? MEAL_LIMIT : SNACK_LIMIT;
const limitWhy = isMeal ? 'meal' : (isSnack ? 'side, dessert or snack' : 'no meal-type tag, so the snack limit');

let net = null, rating;
if (!ps) rating = 'Not rated: the number of servings is unknown';
else {
  net = Math.max(0, (ps.carbs || 0) - (ps.fibre || 0));
  if (source === 'calculated' && !counted.length) rating = 'Not rated: no ingredients could be counted';
  else if (source === 'calculated' && lookupFailed.length) rating = `Not rated: the nutrition database didn't answer for ${lookupFailed.length} ingredient(s) - run again later`;
  else if (source === 'calculated' && unmatched.length) rating = `Not rated: ${unmatched.length} ingredient(s) could not be matched, so the real number may be higher`;
  else if (net <= limit) rating = `Diabetic-friendly (${limit} g limit for a ${limitWhy})`;
  else rating = `Over the ${limit} g limit for a ${limitWhy}`;
}
const friendly = rating.startsWith('Diabetic-friendly');

// ---- Mealie update ----
const r1 = x => x == null ? null : String(Math.round(x * 10) / 10);
const r0 = x => x == null ? null : String(Math.round(x));
const nutrition = ps ? {
  calories: r0(ps.kcal), carbohydrateContent: r1(ps.carbs), fiberContent: r1(ps.fibre), sugarContent: r1(ps.sugar),
  proteinContent: r1(ps.protein), fatContent: r1(ps.fat), saturatedFatContent: r1(ps.satfat), cholesterolContent: r0(ps.chol), sodiumContent: r0(ps.sodium)
} : null;

const lines = [];
if (ps) {
  lines.push(`Per serving${servings ? ` (recipe makes ${servings}${servingsEstimated ? ', servings estimated' : ''})` : ''}: NET CARBS ${r1(net)} g (carbs ${r1(ps.carbs)} g − fibre ${r1(ps.fibre)} g).`);
}
lines.push(rating + '.');
lines.push(source === 'printed' ? 'Values from the printed nutrition facts in this recipe.' : 'Values calculated from the Canadian Nutrient File (Health Canada); ingredient weights estimated by AI. A guide, not exact.');
if (source !== 'printed') {
  if (counted.length) lines.push('', 'Counted:', ...counted.map(c => `- ${c}`));
  if (lookupFailed.length) lines.push('', 'Database did not answer (not counted, will be retried):', ...lookupFailed.map(c => `- ${c}`));
  if (unmatched.length) lines.push('', 'Could not match (not counted):', ...unmatched.map(c => `- ${c}`));
  if (extras.length) lines.push('', 'Toppings / optional extras not counted (add them if you use them):', ...extras.map(c => `- ${c}`));
  if (components.length) lines.push('', 'Not counted twice (made from ingredients listed above):', ...components.map(c => `- ${c}`));
  if (noCarb.length) lines.push('', 'Plain meat or fish, no carbs (not matched in the database):', ...noCarb.map(c => `- ${c}`));
  if (skipped.length) lines.push('', 'Skipped (negligible):', ...skipped.map(c => `- ${c}`));
}
const note = { title: 'Nutrition (estimated)', text: lines.join('\n') };
const notes = (recipe.notes || []).filter(n => n.title !== 'Nutrition (estimated)');
const at = notes.findIndex(n => n.title === 'Source');
notes.splice(at >= 0 ? at : notes.length, 0, note);

const tagList = $('Get tag list').first().json.items || [];
const df = tagList.find(t => t.name === 'Diabetic-friendly');
let tags = (recipe.tags || []).filter(t => t.name !== 'Diabetic-friendly').map(t => ({ id: t.id, name: t.name, slug: t.slug }));
if (friendly && df) tags.push({ id: df.id, name: df.name, slug: df.slug });

const w = { ...recipe, notes, tags, settings: { ...(recipe.settings || {}), showNutrition: true } };
const fields = new Set([...it.fields, 'notes', 'tags', 'settings']);
// Our numbers replace all of the old ones (an old value we don't calculate, like trans fat, would no longer fit).
const BLANK = Object.fromEntries(Object.keys(recipe.nutrition || {}).filter(k => /Content$|^calories$/.test(k)).map(k => [k, null]));
if (nutrition) { w.nutrition = { ...BLANK, ...nutrition }; fields.add('nutrition'); }
else if (it.plan.changed) { w.nutrition = BLANK; fields.add('nutrition'); }
return {
  json: {
    ...it, work: w, fields: [...fields],
    nutrition: { netCarbs: net == null ? '' : `${r1(net)} g`, limit: `${limit} g`, rating, source: source || 'none', unmatched: [...lookupFailed, ...unmatched].join(' | '), note: note.text },
    changes: [...it.changes, `nutrition calculated: ${rating}`]
  }
};
