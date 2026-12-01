// Add the AI's tags to the ones already on the recipe (never removing any), after a safety check.
const SRC = 'Build tag request (no thinking)';
const RETRY = true; // the second try, without thinking
const it = { ...$(SRC).first().json };
delete it.body; delete it.tagRetry; delete it.firstError;
const w = { ...it.work };
let p;
try { p = JSON.parse($json.message.content); }
catch (e) {
  const why = $json.error ? (typeof $json.error === 'string' ? $json.error : ($json.error.message || JSON.stringify($json.error))) : ($json.done_reason === 'length' ? 'the AI ran out of room' : 'could not read the AI output');
  if (!RETRY) return { json: { ...it, tagRetry: true, firstError: why } }; // try again right away, without thinking
  const first = $(SRC).first().json.firstError;
  w.extras = { ...w.extras, nightly_tagged: 'retry' };
  return { json: { ...it, work: w, warnings: [...it.warnings, `Tags not added (with thinking: ${first}; without: ${why}) - will try again tomorrow night`], fields: [...new Set([...it.fields, 'extras'])] } };
}
const tagItems = $('Get tag list').first().json.items || [];
const tagByName = Object.fromEntries(tagItems.map(t => [t.name.toLowerCase(), t]));
let names = [...(p.main_ingredients || []), ...(p.cooking_methods || []), ...(p.meal_types || []), ...(p.occasions || [])];
if (p.quick) names.push('Quick (30 min or less)');

// TAG SAFETY CHECK (same rules as the importer): each of these tags must be backed up by the recipe itself.
const INGREDIENT_RULES = {
  'Chicken': /chicken/, 'Beef': /\bbeef\b|steak|sirloin|brisket|\bchuck\b|\bveal\b/, 'Ground Beef': /ground beef|hamburger|minced beef|lean beef|ground chuck/,
  'Pork': /\bpork\b|\bham\b|bacon|sausage|chorizo|prosciutto|pancetta|\blard\b|pepperoni|salami|kielbasa|bratwurst|\bribs?\b/, 'Ham': /\bham\b|prosciutto|gammon/,
  'Bacon': /bacon|pancetta/, 'Sausage': /sausage|chorizo|kielbasa|bratwurst|pepperoni|salami|hot dog|wiener|frank(furter)?s?\b/, 'Turkey': /turkey/, 'Lamb': /\blamb\b|mutton/,
  'Fish': /\bfish\b|salmon|tuna|\bcod\b|haddock|tilapia|halibut|trout|\bsole\b|pollock|anchov|sardine|mackerel|perch|pickerel|walleye/,
  'Seafood': /seafood|shrimp|prawn|\bcrab|lobster|scallop|\bclams?\b|mussel|oyster|squid|calamari/, 'Beans & Lentils': /\bbeans?\b|lentil|chickpea|garbanzo|split pea/,
  'Pasta': /pasta|spaghetti|macaroni|noodle|penne|lasagn|fettuccin|linguin|rigatoni|rotini|fusilli|\borzo\b|ravioli|tortellini|\bshells\b|elbow/,
  'Rice': /\brice\b/, 'Potatoes': /potato|tater|hash brown|\bfries\b/, 'Eggs': /\beggs?\b|yolks?|egg whites?|egg substitute/
};
const METHOD_RULES = { 'Crock-Pot': /crock|slow cook|slow-cook/, 'Pressure Cooker': /pressure cook|instant pot|instapot/, 'Air Fryer': /air fr(y|ier|yer)/, 'Grill/BBQ': /grill|bbq|barbe?cue/, 'Oven-Baked': /\boven\b|\bbak(e|ed|ing)\b|broil|\broast|°|degree/ };
const MEAT = /chicken|\bbeef\b|steak|\bpork\b|\bham\b|bacon|sausage|chorizo|prosciutto|pancetta|\blard\b|pepperoni|salami|turkey|\blamb\b|\bfish\b|salmon|tuna|shrimp|prawn|\bcrab|lobster|scallop|\bclams?\b|mussel|oyster|anchov/;
const MEAT_TAGS = ['Chicken','Beef','Ground Beef','Pork','Ham','Bacon','Sausage','Turkey','Lamb','Fish','Seafood'];
const ingLine = i => String((i.food || i.unit) ? (i.display || '') : (i.note || i.originalText || i.display || ''));
const ingText = [w.name, ...(w.recipeIngredient || []).map(ingLine)].join('\n').toLowerCase();
const allText = [ingText, w.description || '', ...(w.recipeInstructions || []).map(s => s.text || ''), ...(w.notes || []).map(n => n.text || '')].join('\n').toLowerCase();
const have = new Set((w.tags || []).map(t => t.name));
names = [...new Set(names)].filter(t => {
  if (INGREDIENT_RULES[t] && !INGREDIENT_RULES[t].test(ingText)) return false;
  if (METHOD_RULES[t] && !METHOD_RULES[t].test(allText)) return false;
  if (t === 'Vegetarian' && MEAT.test(ingText)) return false;
  return true;
});
if (names.includes('Dessert') && [...names, ...have].some(t => MEAT_TAGS.includes(t))) names = names.filter(t => t !== 'Dessert');

const added = [];
const tags = [...(w.tags || [])];
for (const t of names) {
  const found = tagByName[t.toLowerCase()];
  if (found && !have.has(found.name)) { tags.push({ id: found.id, name: found.name, slug: found.slug }); added.push(found.name); have.add(found.name); }
}
// Servings: only filled in when the recipe has none.
const hasServings = Number(w.recipeServings) > 0 || /\d/.test(String(w.recipeYield || ''));
const est = [];
const fields = new Set([...it.fields, 'extras']);
if (!hasServings && Number(p.servings) > 0) {
  const n = Math.round(Number(p.servings));
  w.recipeServings = n; w.recipeYield = `${n} servings`;
  const se = tagByName['servings estimated'];
  if (se && !have.has(se.name)) { tags.push({ id: se.id, name: se.name, slug: se.slug }); have.add(se.name); }
  est.push(`Servings (${n}) estimated by AI: ${p.servings_reason || 'no reason given'}`);
  fields.add('recipeServings'); fields.add('recipeYield');
}
if (added.length) est.unshift(`Tags added by AI: ${added.join(', ')}. Remove any that don't fit - they won't be added again.`);
w.tags = tags;
if (est.length) {
  const notes = (w.notes || []).filter(n => n.title !== 'Added automatically');
  const note = { title: 'Added automatically', text: est.join('\n') };
  const at = notes.findIndex(n => n.title === 'Source' || n.title === 'Nutrition (estimated)');
  notes.splice(at >= 0 ? at : notes.length, 0, note);
  w.notes = notes;
  fields.add('notes'); fields.add('tags');
}
w.extras = { ...w.extras, nightly_tagged: 'yes' };
const changes = [...it.changes, added.length ? `tags added: ${added.join(', ')}` : 'no tags to add'];
if (est.some(e => e.startsWith('Servings'))) changes.push(`servings estimated: ${w.recipeServings}`);
return { json: { ...it, work: w, changes, fields: [...fields] } };
