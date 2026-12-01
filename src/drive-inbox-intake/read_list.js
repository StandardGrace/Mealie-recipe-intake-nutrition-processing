// Read the AI's list of recipes in this file.
const plan = { ...$('Plan recipes').first().json };
delete plan.body;
const ONE = [{ name: '', title_in_document: '', kind: 'standalone', base_recipe: '' }];

let p = null;
let why = '';
try {
  p = JSON.parse($json.message.content);
} catch (e) {
  why = 'Could not read the AI output';
  if ($json.error) why += ` - request failed: ${typeof $json.error === 'string' ? $json.error : ($json.error.message || JSON.stringify($json.error))}`;
  else if ($json.done_reason === 'length') why += ' - the AI ran out of room before finishing (cut off)';
}

let recipes = (p && Array.isArray(p.recipes)) ? p.recipes.filter(r => r && String(r.name || '').trim()) : [];
if (!recipes.length) {
  // Couldn't tell: import the Doc as one recipe (like before) and flag it for review.
  return { json: { ...plan, checkedBy: 'AI (failed)', listError: why || 'The AI returned no recipes', needsReview: true, recipes: ONE } };
}

// Safety rule: if the names only differ by cooking method ("– Microwave", "– Stove-Top"), it's ONE recipe.
const METHOD_WORDS = /\b(microwave|stove\s*-?\s*top|stovetop|oven|slow\s*cooker|crock\s*-?\s*pot|instant\s*pot|pressure\s*cooker|air\s*fryer|method|version|for the)\b/gi;
const core = n => String(n || '').replace(METHOD_WORDS, ' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
if (recipes.length > 1 && core(recipes[0].name) && recipes.every(r => core(r.name) === core(recipes[0].name))) {
  return { json: { ...plan, checkedBy: 'AI (alternative methods kept as one recipe)', aiFound: [core(recipes[0].name).replace(/\b\w/g, c => c.toUpperCase())], recipes: ONE } };
}

// Make sure every name is different.
const seen = new Set();
recipes = recipes.map(r => {
  let name = String(r.name).trim();
  let n = 2;
  while (seen.has(name.toLowerCase())) name = `${String(r.name).trim()} (${n++})`;
  seen.add(name.toLowerCase());
  return {
    name,
    title_in_document: String(r.title_in_document || '').trim(),
    kind: r.kind === 'variation' ? 'variation' : 'standalone',
    base_recipe: String(r.base_recipe || '').trim()
  };
});

// "X Ways" Docs: every name must say what the dish is. "Vanilla Bean" from "Banana Ice Cream 4 Ways"
// becomes "Banana Ice Cream – Vanilla Bean"; "Spicy Pita Chips" already says it and stays as is.
const docTitle = String(plan.docName || '');
if (/\bways\b/i.test(docTitle)) {
  const base = docTitle
    .replace(/["“”]/g, '')
    .replace(/\b(\d+|two|three|four|five|six|seven|eight)\s+ways\b/ig, '')
    .replace(/^[\s\-–:]+|[\s\-–:]+$/g, '')
    .replace(/\s{2,}/g, ' ').trim();
  const last = (base.split(' ').pop() || '').toLowerCase();
  const stem = last.endsWith('oes') ? last.slice(0, -2) : last.replace(/s$/, '');
  if (base && stem.length >= 3) {
    recipes = recipes.map(r => r.name.toLowerCase().includes(stem) ? r : { ...r, name: `${base} – ${r.name}` });
  }
}

return {
  json: {
    ...plan,
    checkedBy: 'AI',
    aiFound: recipes.map(r => r.name),
    recipes: recipes.length === 1 ? ONE : recipes
  }
};
