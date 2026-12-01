// Ask the AI which tags fit this recipe (and how many servings, if the recipe doesn't say).
const MODEL = 'qwen3:8b';
const it = $json;
const r = it.work;
const MAIN = ['Chicken','Beef','Ground Beef','Pork','Ham','Bacon','Sausage','Turkey','Lamb','Fish','Seafood','Eggs','Beans & Lentils','Pasta','Rice','Potatoes','Vegetarian'];
const METHOD = ['Crock-Pot','Pressure Cooker','Oven-Baked','Stovetop','Grill/BBQ','Air Fryer','No-Cook','One-Pot','Sheet Pan','Make-Ahead/Freezer'];
const MEAL = ['Breakfast','Lunch','Dinner','Side Dish','Appetizer/Snack','Soup & Stew','Salad','Sandwich/Wrap','Dessert','Bread & Baking','Sauce/Gravy/Dressing','Drink'];
const OCCASION = ['Holiday','Christmas','Thanksgiving','Easter','Crowd/Potluck'];
const list = v => ({ type: 'array', items: { type: 'string', enum: v } });
const schema = {
  type: 'object',
  properties: {
    main_ingredients: list(MAIN), cooking_methods: list(METHOD), meal_types: list(MEAL), occasions: list(OCCASION),
    quick: { type: 'boolean' }, servings: { type: 'number' }, servings_reason: { type: 'string' }
  },
  required: ['main_ingredients', 'cooking_methods', 'meal_types', 'occasions', 'quick', 'servings', 'servings_reason']
};
const system = `You add tags to family recipes. Pick from each list only what clearly applies. Definitions:
- main_ingredients: the main protein or base of the dish. "Vegetarian" ONLY if the dish has no meat, poultry, fish or seafood at all.
- cooking_methods: how it is cooked. "Oven-Baked" = cooked or baked in the oven. "Crock-Pot" = slow cooker. "Make-Ahead/Freezer" = the recipe says it can be made ahead or frozen.
- meal_types: what kind of dish it is.
  - "Dinner" = a main course. "Side Dish" = served alongside a main, never the main itself. "Appetizer/Snack" = finger food or starters; for side dishes vs appetizers pick whichever fits best.
  - "Dessert" = a sweet dish eaten after a meal (cakes, pies, cookies, puddings). Never use it for savoury dishes.
  - "Bread & Baking" = recipes whose result IS a bread or baked good (loaves, buns, muffins, biscuits, scones). Do NOT use it just because something goes in the oven; that is "Oven-Baked".
  - "Sandwich/Wrap" includes burritos, wraps and sandwiches.
- occasions: only if the recipe itself points to that occasion.
- quick: true only if prep plus cook time is clearly 30 minutes or less.
- servings: the number of adult servings. If the recipe says how many it serves or makes, use that. Otherwise estimate realistically from the quantities.
- servings_reason: one short phrase explaining the number (for example "8 tortillas makes 8 burritos" or "stated in recipe").

Return only JSON matching the schema.`;
const ingLine = i => String((i.food || i.unit) ? (i.display || '') : (i.note || i.originalText || i.display || '')).trim();
const user = `Recipe: ${r.name}
${r.description ? `Description: ${r.description}\n` : ''}Servings: ${r.recipeServings || r.recipeYield || 'not stated'}
Times: prep ${r.prepTime || '?'}, cook ${r.cookTime || r.performTime || '?'}, total ${r.totalTime || '?'}
Tags already on it: ${(r.tags || []).map(t => t.name).join(', ') || 'none'}

Ingredients:
${(r.recipeIngredient || []).map(i => (i.title ? `[${i.title}]\n` : '') + '- ' + ingLine(i)).join('\n')}

Steps:
${(r.recipeInstructions || []).map((s, n) => `${n + 1}. ${s.text || ''}`).join('\n')}`;
return { json: { ...it, body: {
  model: MODEL, stream: false, think: true, format: schema,
  options: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 6144 },
  messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
} } };
