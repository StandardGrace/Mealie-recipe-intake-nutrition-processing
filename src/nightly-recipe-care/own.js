// The recipe came with its own nutrition numbers (from its website, or typed into Mealie): keep them, just rate them.
const MEAL_TAGS = ['Breakfast', 'Lunch', 'Dinner', 'Soup & Stew', 'Salad'];
const SNACK_TAGS = ['Side Dish', 'Dessert', 'Appetizer/Snack', 'Drink', 'Bread & Baking', 'Sauce/Gravy/Dressing'];
const MEAL_LIMIT = 45, SNACK_LIMIT = 15;
const it = $json;
const w = { ...it.work };
const n = w.nutrition || {};
const val = x => { const v = parseFloat(String(x == null ? '' : x).replace(',', '.')); return isNaN(v) ? null : v; };
const carbs = val(n.carbohydrateContent), fibre = val(n.fiberContent);
const net = Math.max(0, carbs - (fibre || 0));
const tagNames = (w.tags || []).map(t => t.name);
const isMeal = tagNames.some(t => MEAL_TAGS.includes(t)), isSnack = tagNames.some(t => SNACK_TAGS.includes(t));
const limit = isMeal ? MEAL_LIMIT : SNACK_LIMIT;
const limitWhy = isMeal ? 'meal' : (isSnack ? 'side, dessert or snack' : 'no meal-type tag, so the snack limit');
const rating = net <= limit ? `Diabetic-friendly (${limit} g limit for a ${limitWhy})` : `Over the ${limit} g limit for a ${limitWhy}`;
const r1 = x => String(Math.round(x * 10) / 10);
const lines = [
  `Per serving: NET CARBS ${r1(net)} g (carbs ${r1(carbs)} g − fibre ${fibre == null ? '0 g, none listed' : r1(fibre) + ' g'}).`,
  rating + '.',
  "Values from the recipe's own nutrition information (from its website, or entered in Mealie), not checked against the database. If you change the ingredients, the numbers will be calculated instead."
];
const notes = (w.notes || []).filter(x => x.title !== 'Nutrition (estimated)');
const at = notes.findIndex(x => x.title === 'Source');
notes.splice(at >= 0 ? at : notes.length, 0, { title: 'Nutrition (estimated)', text: lines.join('\n') });
const df = ($('Get tag list').first().json.items || []).find(t => t.name === 'Diabetic-friendly');
let tags = (w.tags || []).filter(t => t.name !== 'Diabetic-friendly');
if (rating.startsWith('Diabetic-friendly') && df) tags.push({ id: df.id, name: df.name, slug: df.slug });
w.notes = notes; w.tags = tags; w.settings = { ...(w.settings || {}), showNutrition: true };
return { json: { ...it, work: w, fields: [...new Set([...it.fields, 'notes', 'tags', 'settings'])],
  nutrition: { netCarbs: `${r1(net)} g`, limit: `${limit} g`, rating, source: 'recipe', note: lines.join('\n') },
  changes: [...it.changes, `nutrition: kept the recipe's own numbers - ${rating}`] } };
