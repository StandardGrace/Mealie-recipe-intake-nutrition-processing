// For each ingredient, find likely matches in the Canadian Nutrient File, then ask the AI
// to pick the right one and estimate the weight in grams.
const MODEL = 'qwen3:8b';
const s = $('Settings').first().json;
const truthy = v => v === true || String(v).toLowerCase() === 'true';
const it = $json;
const r = it.work;
// Food list from Health Canada: the first try, or the second try if the first didn't answer.
let cnf = $('Get CNF foods').all().map(i => i.json).filter(f => f && f.food_code);
if (!cnf.length) { try { cnf = $('Get CNF foods (retry)').all().map(i => i.json).filter(f => f && f.food_code); } catch (e) { cnf = []; } }
if (!cnf.length) {
  return { json: { ready: false, it, reason: "the nutrition database didn't answer (food list) - will try again tomorrow night" } };
}

const lineOf = i => {
  const parsed = !!(i.food || i.unit); // Mealie has split this line into amount / unit / food
  if (parsed) return String(i.display || [i.quantity || '', i.unit && i.unit.name, i.food && i.food.name, i.note].filter(Boolean).join(' ')).trim();
  return String(i.note || i.originalText || i.display || '').trim();
};
const lines = r.recipeIngredient.map(lineOf).filter(Boolean);
const sectionTitles = [...new Set(r.recipeIngredient.map(i => String(i.title || '').trim()).filter(Boolean))];
if (!lines.length) {
  return { json: { ready: false, it, reason: 'no ingredients' } };
}

// ---- Find candidate foods ----
const STOP = new Set(('cup cups c tbsp tbs tablespoon tablespoons tsp teaspoon teaspoons oz ounce ounces lb lbs pound pounds g gram grams kg ml l litre liter ' +
  'quart pint can cans package packages pkg pack packet jar bottle box bag stick sticks pinch dash handful slice slices piece pieces clove cloves ' +
  'large small medium whole half chopped diced minced sliced shredded grated crushed fresh freshly frozen softened melted divided cubed ' +
  'beaten room temperature taste optional plus more about each finely roughly thinly cut into inch inches drained rinsed packed heaping level ' +
  'and or of the for with to in a an at on your any such as like if desired serving garnish').split(' '));
const words = t => String(t || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z\s-]/g, ' ').replace(/-/g, ' ')
  .split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w)).map(w => w.replace(/(ies)$/, 'y').replace(/(oes|ses|ches|shes)$/, m => m.slice(0, -2)).replace(/s$/, ''));

const foods = cnf;
const index = foods.map(f => {
  const desc = String(f.food_description || '');
  const first = new Set(words(desc.split(',')[0]));
  return { code: f.food_code, desc, first, all: new Set(words(desc)) };
});

function candidates(line) {
  const ws = [...new Set(words(line))];
  if (!ws.length) return [];
  return index.map(f => {
    let hits = 0;
    for (const w of ws) if (f.all.has(w)) hits++;
    if (!hits) return null;
    const firstBonus = ws.some(w => f.first.has(w)) ? 0.5 : 0;
    const extra = Math.max(0, f.all.size - hits);
    return { f, score: hits * 3 + firstBonus - extra * 0.25 };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 10).map(x => ({ code: x.f.code, desc: x.f.desc }));
}

// ---- COMMON INGREDIENTS: matched by code (not the AI) to the usual database food, with weight per cup ----
// want = words the database description must contain; avoid = words it must not contain.
const STAPLES = [
  { re: /self[- ]?rising flour/, want: ['self', 'rising', 'flour'], perCup: 125 },
  { re: /whole[- ]?wheat flour/, want: ['whole', 'wheat', 'flour'], perCup: 120 },
  { re: /cake flour/, want: ['wheat', 'flour', 'cake'], perCup: 115 },
  { re: /bread flour/, want: ['wheat', 'flour', 'bread'], perCup: 127 },
  { re: /(all[- ]?purpose|plain|white)? ?flour/, not: /rice|almond|coconut|chickpea|besan|corn|oat|peanut|potato|tapioca|buckwheat|rye|soy|spelt|tortilla|for dusting|for rolling/, want: ['wheat', 'flour', 'all', 'purpose'], perCup: 125 },
  { re: /pancake mix|pancake and waffle mix|bisquick|baking mix/, want: ['pancake', 'plain', 'dry', 'mix'], alt: ['pancake', 'dry', 'mix'], avoid: ['prepared', 'buckwheat', 'whole wheat'], perCup: 120 },
  { re: /devil'?s food|chocolate cake mix/, want: ['cake', 'devil', 'food'], alt: ['cake', 'chocolate', 'dry', 'mix'], avoid: ['prepared'], perCup: 120 },
  { re: /cake mix/, want: ['cake', 'yellow', 'dry', 'mix'], alt: ['cake', 'dry', 'mix'], avoid: ['prepared', 'angel'], perCup: 120 },
  { re: /stuffing mix|stove ?top stuffing|box of stuffing/, want: ['bread', 'stuffing', 'dry', 'mix'], avoid: ['prepared'], perCup: 60 },
  { re: /brownie mix/, want: ['brownie', 'dry', 'mix'], avoid: ['prepared'], perCup: 120 },
  { re: /brown (cup )?sugar/, want: ['sugar', 'brown'], perCup: 220 },
  { re: /coconut sugar/, want: ['sugar', 'granulated'], perCup: 200 },
  { re: /(powdered|icing|confectioners'?) sugar/, want: ['sugar', 'powdered'], alt: ['sugar', 'icing'], perCup: 120 },
  { re: /\bsugar\b/, not: /brown|powdered|icing|confectioner|coconut|maple|substitute|free/, want: ['sugar', 'granulated'], perCup: 200 },
  { re: /\bhoney\b/, not: /honeydew|honey ?nut|graham|ham\b|sausage/, want: ['sweet', 'honey'], alt: ['honey', 'strained'], alt2: ['honey'], avoid: ['sesame', 'roasted', 'mustard', 'butter', 'garlic'], perCup: 340 },
  { re: /alfredo/, want: ['sauce', 'alfredo'], avoid: ['dehydrated', 'dry', 'mix', 'powder'], perCup: 245 },
  { re: /tortilla chips?|nacho chips?|corn chips?/, want: ['tortilla', 'chip'], alt: ['snack', 'tortilla'], alt2: ['corn', 'chip'], perCup: 30 },
  { re: /maple syrup/, want: ['syrup', 'maple'], avoid: ['blend', 'pancake'], perCup: 315 },
  { re: /half[- ]and[- ]half|half ?& ?half|table cream|\b10% cream/, want: ['cream', 'half'], perCup: 242 },
  { re: /greek yog/, want: ['yogurt', 'greek', 'plain'], alt: ['yogourt', 'greek'], alt2: ['yogurt', 'plain'], alt3: ['yogourt', 'plain'], perCup: 245 },
  { re: /\byog(h)?o?urt\b/, not: /frozen/, want: ['yogurt', 'plain'], alt: ['yogourt', 'plain'], alt2: ['yogurt'], alt3: ['yogourt'], avoid: ['soy', 'greek', 'fat free', 'frozen', 'drinkable', 'vanilla', 'fruit'], perCup: 245 },
  { re: /\bmayo(nnaise)?\b/, want: ['mayonnaise'], avoid: ['light', 'fat', 'reduced', 'dressing', 'sandwich', 'burger', 'salad'], perCup: 220 },
  { re: /cool ?whip|whipped topping/, want: ['dessert', 'topping', 'frozen'], alt: ['dessert', 'topping'], alt2: ['topping', 'whipped'], avoid: ['cream', 'pressurized'], perCup: 75 },
  { re: /nutella|hazelnut spread|chocolate[- ]hazelnut/, want: ['hazelnut', 'spread'], perCup: 300 },
  { re: /bread ?crumbs?|panko/, want: ['bread', 'crumb', 'dry'], alt: ['bread', 'crumb'], perCup: 108 },
  { re: /oreos?\b|chocolate sandwich cookies?|chocolate cookies?|chocolate wafers?/, want: ['cookie', 'chocolate', 'sandwich'], alt: ['cookie', 'chocolate', 'creme'], perCup: 100, each: 11 },
  { re: /gingersnaps?/, want: ['cookie', 'gingersnap'], alt: ['cookie', 'ginger'], perCup: 100, each: 7 },
  { re: /graham/, want: ['graham', 'cracker'], alt: ['graham'], perCup: 85 },
  { re: /\b(pasta|macaroni|spaghetti|linguine|fettuccine|penne|rotini|rigatoni|fusilli|lasagna noodles?|lasagne|egg noodles|noodles|bow ?ties?|orzo|corkscrew|ziti)\b/, not: /(?<!un)cooked|sauce|salad|soup|rice noodle|ramen|taco/, want: ['pasta', 'dry', 'enriched'], alt: ['pasta', 'dry'], alt2: ['macaroni', 'dry'], avoid: ['corn', 'rice', 'whole', 'gluten', 'quinoa', 'vegetable', 'spinach', 'protein', 'fresh'], perCup: 105, each: 20 },
  { re: /\b7[- ]?up\b|\bsprite\b|ginger ale|lemon[- ]lime soda/, want: ['carbonated', 'lemon', 'lime'], alt: ['soft', 'drink', 'lemon'], perCup: 245 },
  { re: /blackberr/, want: ['blackberry', 'raw'], perCup: 144 }, { re: /blueberr/, want: ['blueberry', 'raw'], perCup: 148 },
  { re: /raspberr/, want: ['raspberry', 'raw'], perCup: 123 }, { re: /strawberr/, not: /jam|jelly|syrup|sauce/, want: ['strawberry', 'raw'], perCup: 150 },
  { re: /green beans?|string beans?|snap beans?|french[- ]style beans?|french[- ]cut beans?/, want: ['bean', 'snap', 'green'], alt: ['bean', 'green', 'raw'], avoid: ['yardlong', 'mature'], perCup: 110 },
  { re: /reese'?s? (minis?|miniatures?|cups?|peanut butter cups?)|peanut butter cups?/, not: /chips?|pieces/, want: ['candy', 'reese'], alt: ['candy', 'peanut', 'butter', 'cup'], each: 9 },
  { re: /tater tots?|potato puffs?/, want: ['potato', 'puff'], perCup: 0 },
  { re: /\bfries\b|french fries/, want: ['potato', 'french', 'fried', 'frozen'], alt: ['potato', 'french', 'fried'], perCup: 0 },
  { re: /buttermilk/, not: /powder|dry/, want: ['buttermilk', 'fluid'], alt: ['milk', 'buttermilk'], avoid: ['dry', 'powder'], perCup: 245 },
  { re: /\bmilk\b/, not: /buttermilk|condensed|evaporated|almond|coconut|soy|oat|chocolate|powder/, want: ['milk', 'fluid', 'partly', 'skimmed'], avoid: ['dry', 'powder'], perCup: 245 },
  { re: /(heavy|whipping|double) cream/, want: ['cream', 'whipping'], perCup: 240 },
  { re: /sour cream/, want: ['cream', 'sour'], avoid: ['light', 'fat', 'dip'], perCup: 230 },
  { re: /whipped cream/, not: /cool ?whip|topping/, want: ['cream', 'whipped'], avoid: ['topping', 'pressurized'], alt: ['cream', 'whipped'], perCup: 60 },
  { re: /cream cheese/, want: ['cheese', 'cream'], avoid: ['fat', 'light', 'whipped'], perCup: 230 },
  { re: /\bbutter\b/, not: /peanut|almond|apple|nut butter|buttermilk|cookie butter/, want: ['butter'], avoid: ['peanut', 'almond', 'apple', 'whipped', 'oil', 'cookie'], perCup: 227 },
  { re: /olive oil/, want: ['oil', 'olive'], perCup: 216 },
  { re: /(vegetable|canola|cooking) oil|\boil\b/, not: /olive|sesame|coconut|spray|in oil|packed|tomato|tuna|sardine|anchov|chili oil/, want: ['oil', 'canola'], perCup: 218 },
  { re: /egg yolks?/, want: ['egg', 'yolk', 'raw'], avoid: ['dried', 'powder'], each: 17 },
  { re: /egg whites?/, want: ['egg', 'white', 'raw'], avoid: ['dried', 'powder'], each: 33 },
  { re: /\beggs?\b/, not: /yolk|white|wash|noodle|nog|plant/, want: ['egg', 'chicken', 'whole', 'raw'], avoid: ['dried', 'powder'], each: 50 },
  { re: /\brice\b.*\bcooked\b|\bcooked\b.*\brice\b/, not: /flour|cauliflower|vinegar|krispie/, want: ['rice', 'white', 'cooked'], perCup: 160 },
  { re: /\brice\b/, not: /flour|cauliflower|vinegar|krispie|wild|brown/, want: ['rice', 'white', 'raw'], perCup: 185 },
  { re: /\btomato(es)?\b/, not: /sauce|paste|canned|crushed|cherry|grape|sun[- ]?dried|ketchup|juice|soup|salsa/, want: ['tomato', 'red', 'raw'], alt: ['tomato', 'raw'], avoid: ['green', 'cherry', 'sun'], perCup: 180, each: 120 },
  { re: /(rolled|old[- ]fashioned|quick)? ?oats\b/, want: ['oat', 'rolled'], perCup: 80 },
  { re: /cocoa/, want: ['cocoa', 'powder', 'unsweetened'], perCup: 85 },
  { re: /(semi[- ]?sweet|chocolate) chips?|chocolate chunks?/, not: /white|milk choc/, want: ['chocolate', 'semisweet'], perCup: 170 },
  { re: /\bchocolate\b/, not: /white|milk chocolate|syrup|cake|cookie|pudding|sauce|spread|hazelnut|cocoa|frosting|chips?|chunks?|wafer|candy|bar\b|ice cream|milk|drink|liqueur|frozen|sprinkles/, want: ['chocolate', 'semisweet'], perCup: 170 },
  { re: /cheddar/, want: ['cheese', 'cheddar'], avoid: ['fat', 'light', 'processed', 'spread'], perCup: 113 },
  { re: /mozzarella/, want: ['cheese', 'mozzarella'], avoid: ['fat free', 'nonfat', 'low fat'], perCup: 113 },
  { re: /\bcheese\b/, not: /cream cheese|cottage|ricotta|parmesan|mozzarella|feta|goat|blue|swiss|brie|halloumi|vegan/, want: ['cheese', 'cheddar'], avoid: ['fat', 'light', 'processed', 'spread', 'souffle', 'sauce'], perCup: 113 },
  { re: /parmesan/, want: ['cheese', 'parmesan'], perCup: 100 },
];

// Resolve each staple to a database food: all wanted words, none of the avoided ones, shortest description.
const plain = t => String(t || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/-/g, ' ').split(/\s+/).filter(Boolean)
  .map(w => w.replace(/(ies)$/, 'y').replace(/(oes)$/, 'o').replace(/(ches|shes|xes|sses)$/, m => m.slice(0, -2)).replace(/s$/, ''));
const foodWords = foods.map(f => ({ code: f.food_code, desc: String(f.food_description || ''), w: new Set(plain(f.food_description)) }));
// A basic ingredient never resolves to a prepared dish (e.g. buttermilk -> "Pancake, buttermilk").
const DISHES = ['pancake', 'waffle', 'biscuit', 'muffin', 'cookie', 'pie', 'cake', 'dressing', 'sauce', 'soup', 'homemade', 'prepared', 'sandwich', 'dessert', 'pudding', 'bread', 'frosting', 'candy', 'candie', 'fast', 'burger', 'hamburger', 'cracker', 'sundae', 'dehydrated',
  // a basic (non-meat) ingredient never resolves to a meat product
  'sausage', 'pork', 'beef', 'ham', 'bacon']; // (not 'chicken' - eggs are "Egg, chicken, ...")
function resolveStaple(st) {
  for (const want of [st.want, st.alt, st.alt2, st.alt3].filter(Boolean)) {
    const hit = foodWords.filter(f => want.every(w => f.w.has(w)) && !(st.avoid || []).some(a => plain(a).every(x => f.w.has(x)))
        && !DISHES.some(d => !want.includes(d) && f.w.has(d)))
      .sort((a, b) => a.desc.length - b.desc.length)[0];
    if (hit) return hit;
  }
  return null;
}
function stapleFor(line) {
  const l = line.toLowerCase().replace(/\([^)]*\)/g, ' ');
  const st = STAPLES.find(s => s.re.test(l) && !(s.not && s.not.test(l)));
  if (!st) return null;
  const f = resolveStaple(st);
  return f ? { code: f.code, desc: f.desc, perCup: st.perCup || 0, each: st.each || 0 } : null;
}

// Weight from the recipe's own amount, when it uses a unit: ounces/pounds/grams directly, cups/spoons via weight per cup.
const FR = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125 };
function num(t) {
  t = t.trim().replace(/([0-9])([½⅓⅔¼¾⅛])/g, '$1 $2');
  let total = 0;
  for (const part of t.split(/\s+/)) {
    if (FR[part] != null) total += FR[part];
    else if (/^\d+\/\d+$/.test(part)) { const [a, b2] = part.split('/').map(Number); total += a / b2; }
    else if (/^\d+(\.\d+)?$/.test(part)) total += Number(part);
  }
  return total;
}
const UNITS = [
  [/^(cups?|c\.?)$/i, 'ml', 240], [/^(?:(?:tablespoons?|tbsps?|tbs)\.?)$/i, 'ml', 15], [/^T$/, 'ml', 15], [/^(?:(?:teaspoons?|tsps?)\.?)$/i, 'ml', 5], [/^t$/, 'ml', 5],
  [/^(ml|millilitres?|milliliters?)$/i, 'ml', 1], [/^(l|litres?|liters?)$/i, 'ml', 1000],
  [/^(oz\.?|ounces?)$/i, 'g', 28.35], [/^(lbs?\.?|pounds?)$/i, 'g', 453.6], [/^(g|grams?)$/i, 'g', 1], [/^(kg|kilograms?)$/i, 'g', 1000],
];
function gramsFromText(line, perCup) {
  const l = line.replace(/\([^)]*\)/g, ' ');
  const QTY = '((?:\\d+\\s+)?(?:\\d+\\/\\d+|\\d+(?:\\.\\d+)?)?\\s*[½⅓⅔¼¾⅛]?)';
  const re = new RegExp(`^\\s*(?:plus\\s+|and\\s+|\\+\\s*)?${QTY}\\s*(?:(?:-|–|to)\\s*${QTY})?\\s*([A-Za-z.]+)\\b`);
  let rest = l, grams = 0, ml = 0, found = false;
  for (let guard = 0; guard < 3; guard++) {
    const m = rest.match(re);
    if (!m || !m[1].trim()) break;
    const unit = UNITS.find(u => u[0].test(m[3]));
    if (!unit) break;
    let q = num(m[1]);
    if (m[2] && m[2].trim()) q = (q + num(m[2])) / 2; // "2-3 cups" -> 2.5
    if (!q) break;
    if (unit[1] === 'g') grams += q * unit[2]; else ml += q * unit[2];
    found = true;
    rest = rest.slice(m[0].length);
  }
  if (!found) {
    // "3 cans green beans" with no size: a standard can is about 398 g (a condensed soup can about 284 g)
    const cans = line.replace(/\([^)]*\)/g, ' ').match(/^\s*(\d+)\s+(?:large |small |regular )?cans?\b/i);
    if (cans && !/\(\s*\d/.test(line)) {
      const size = /condensed|cream of/i.test(line) ? 284 : 398;
      return Math.round(Number(cans[1]) * size * (/drained|rinsed/i.test(line) && !/undrained/i.test(line) ? 0.6 : 1));
    }
    const pk = line.match(/\((\d+(?:\.\d+)?)\s*-?\s*(oz\.?|ounces?|lbs?\.?|pounds?|g|grams?|kg)\)/i);
    if (pk) {
      const unit = UNITS.find(u => u[0].test(pk[2]));
      const lead = line.match(/^\s*(\d+)\b/);
      // Drained cans keep roughly 60% of the can's weight
      const drained = /drained|rinsed/i.test(line) ? 0.6 : 1;
      if (unit && unit[1] === 'g') return Math.round(Number(pk[1]) * unit[2] * (lead && !line.trim().startsWith('(') ? Number(lead[1]) : 1) * drained);
    }
    return null;
  }
  if (ml && !perCup) { lastMl = ml; return null; } // volume of an unknown ingredient: AI estimates, within sensible bounds
  return Math.round(grams + ml * (perCup || 0) / 240);
}
let lastMl = 0;

const sections = sectionTitles.map(t => plain(t.replace(/^(for the|ingredients for)\s+/i, '').replace(/:$/, '')).filter(w => w.length >= 3 && !['ingredient', 'for', 'the', 'and'].includes(w)));
// Typical weight per mL (cup = 240 mL) for foods that are much lighter than water. Used instead of the AI's guess
// when a recipe gives cups or spoons of these (the AI tends to assume 240 g per cup for everything).
const DENSITY = [
  [/spinach|lettuce|kale|arugula|greens|cabbage, shredded|baby leaves|basil leaves|cilantro|parsley|herbs/i, 0.13],
  [/chips|crisps|crackers|cereal|popcorn|marshmallows?|croutons|rice krispies|corn flakes|puffed/i, 0.13],
  [/mushrooms?/i, 0.3],
  [/shredded (cooked )?chicken|cooked,? (shredded|cubed|diced) chicken|chicken, (cooked|shredded)/i, 0.55],
  [/broccoli|cauliflower|onions?|peppers?|celery|carrots?|zucchini|squash|cucumber|tomato(es)? ,?chopped|green beans|apples?, sliced|sliced apples/i, 0.5],
  [/\bcorn\b|\bpeas\b|mixed vegetables|edamame/i, 0.6],
  [/nuts|almonds|pecans|walnuts|cashews|peanuts/i, 0.55],
  [/coconut, (shredded|flaked)|shredded coconut|flaked coconut/i, 0.35],
];
const items = lines.map((text, i) => {
  const staple = stapleFor(text);
  let cands = candidates(text);
  if (staple) cands = [{ code: staple.code, desc: staple.desc }, ...cands.filter(c => c.code !== staple.code)].slice(0, 10);
  lastMl = 0;
  let grams = gramsFromText(text, staple ? staple.perCup : 0);
  const ml = lastMl;
  if (grams == null && ml > 0 && !staple) {
    const d = DENSITY.find(x => x[0].test(text.replace(/\([^)]*\)/g, ' ')));
    if (d) grams = Math.round(ml * d[1]);
  }
  if (grams == null && staple && staple.each) {
    const m = text.replace(/\([^)]*\)/g, ' ').match(/^\s*(\d+(?:\.\d+)?|[½¼¾])(?:\s*(?:-|to)\s*(\d+))?\s+(?!cups?\b|tbsp|tablespoons?|tsp|teaspoons?|oz\b|ounces?|lbs?\b|pounds?|g\b|grams?|ml\b|cans?\b|packages?|bags?|boxes?|jars?|containers?)[a-z]/i);
    if (m) { const a = m[1] in FR ? FR[m[1]] : Number(m[1]); grams = Math.round((m[2] ? (a + Number(m[2])) / 2 : a) * staple.each); }
  }
  // A line that names one of this recipe's own sections (e.g. "6 brownie rounds" when there's a "Brownie Rounds" section) is a component: skip it.
  const coreWords = t => plain(t).filter(w => w.length >= 3 && !['cup', 'tbsp', 'tsp', 'recipe', 'batch', 'for', 'the', 'and', 'lot', 'piece'].includes(w));
  const lw = coreWords(text.replace(/[\d½¼¾⅓⅔⅛\/]+/g, ' '));
  const component = lw.length > 0 && sections.some(sw => sw.length && sw.every(w => lw.includes(w)) && lw.length <= sw.length + 1);
  return { index: i, text, candidates: cands, staple, gramsByCode: grams, ml, component };
});

// Printed nutrition (from a cookbook) saved in the notes or description?
const notesText = [r.description || '', ...(r.notes || []).filter(n => !/nutrition \(estimated\)|source|estimated \/ to check|related recipes/i.test(n.title || '')).map(n => `${n.title}: ${n.text}`)].join('\n');
const hasPrinted = /carbohydrate|carbs?\b[^\n]{0,15}\d|nutrition (facts|info|per)|per serving[^\n]{0,40}(cal|kcal|g\b)/i.test(notesText);

const schema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { index: { type: 'integer' }, food_code: { type: 'integer' }, grams: { type: 'number' }, skip: { type: 'boolean' } },
        required: ['index', 'food_code', 'grams', 'skip']
      }
    },
    printed: {
      type: 'object',
      properties: {
        found: { type: 'boolean' }, calories: { type: 'number' }, carbohydrate: { type: 'number' }, fibre: { type: 'number' },
        sugar: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, sodium: { type: 'number' }
      },
      required: ['found', 'calories', 'carbohydrate', 'fibre', 'sugar', 'protein', 'fat', 'sodium']
    }
  },
  required: ['items', 'printed']
};

const system = `You help calculate nutrition for family recipes using the Canadian Nutrient File.

For EACH ingredient line you get a numbered list of candidate foods from the database.
- food_code: the code of the candidate that IS this ingredient. It must be the same food, not just something similar or used the same way (sugar is never a fruit; hazelnut spread is not jam; maple syrup is not chocolate syrup). Prefer plain, raw or basic forms unless the recipe says cooked, canned, etc. For mixes (pancake mix, cake mix), pick the DRY mix, not a prepared one. Use 0 if no candidate is the same food.
- grams: the weight in grams of the amount used in the WHOLE recipe, as it goes into the recipe (dry mixes weighed dry). Typical weights: 1 cup flour 125, 1 cup sugar 200, 1 cup liquid 240, 1 cup shredded cheese 113, 1 large egg 50, 1 egg yolk 17, 1 egg white 33, 1 pita 60, 1 medium potato 170, 1 medium onion 110, 1 can (540 mL) beans drained 400. If no amount is given, estimate a typical amount for this recipe.
- skip: true for things with no real nutritional effect (salt, pepper, small amounts of dried herbs and spices, water, ice, cooking spray, baking soda or powder, extracts, "for greasing"). ALSO true for a line that is a component made from other ingredients already listed in this recipe (for example "chocolate ganache", "6 brownie rounds", "peanut butter mousse", "1 recipe pie crust" when its ingredients are listed), so nothing is counted twice. Otherwise false.
Return one entry per ingredient line, using its index.

printed: only if the recipe text below includes printed nutrition facts, copy the PER SERVING values (calories, grams of carbohydrate, fibre, sugar, protein, fat, milligrams of sodium) and set found to true. Otherwise found is false and all numbers are 0.

Return only JSON matching the schema.`;

const user = `Recipe: ${r.name}
Servings: ${r.recipeServings || r.recipeYield || 'not stated'}

Ingredients and candidates:
${items.map(it => `[${it.index}] ${it.text}\n${it.candidates.length ? it.candidates.map(c => `   ${c.code}: ${c.desc}`).join('\n') : '   (no candidates found)'}`).join('\n')}
${hasPrinted ? `\nRecipe notes (may include printed nutrition facts):\n${notesText}` : ''}`;

const think = truthy(s.useThinking);
return {
  json: {
    ready: true,
    it,
    slug: r.slug,
    name: r.name,
    items,
    hasPrinted,
    body: {
      model: MODEL,
      stream: false,
      think,
      format: schema,
      options: think
        ? { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 6144 }
        : { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 3000 },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
    }
  }
};
