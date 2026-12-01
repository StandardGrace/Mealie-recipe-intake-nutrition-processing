// Does this file hold one recipe or several?
// A quick check first (headings and title). The AI is only asked when the file looks like it might hold several.
const MODEL = 'qwen3:8b';
const src = $json;
const text = typeof src.text === 'string' ? src.text : '';
const base = { fileId: src.fileId, docName: src.name, kind: src.kind, scanned: !!src.scanned, readBy: src.readBy || '', visionProblem: src.visionProblem || '' };
const ONE = [{ name: '', title_in_document: '', kind: 'standalone', base_recipe: '' }];

if (src.readError || !text.trim()) {
  return { json: { ...base, askAI: false, docText: '', readError: src.readError || 'Could not read any text from the file', recipes: [] } };
}

const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
const ingredientHeadings = lines.filter(l => /^\W*(base\s+)?ingredients?\b.{0,25}$/i.test(l)).length;
const directionHeadings = lines.filter(l => /^\W*(directions|instructions|preparation|method)\b.{0,25}$/i.test(l)).length;
const titleHint = /\bways\b|\brecipes\b|^\s*\d+\s+[a-z]/i.test(src.name || '');
// Cookbook pages often have no "Ingredients" headings, but each recipe has its own servings line, nutrition or times.
const count = re => lines.filter(l => re.test(l)).length;
const servingLines = count(/^\W*(serves|servings|makes|yield)\b/i);
const nutritionLines = count(/nutrition(al)? (data|facts|information|info)|per serving/i);
const timeLines = count(/^\W*(preparation|prep|cooking|cook|total) time\b/i);
// Scans and photos (often a whole cookbook page, sometimes two recipes) are always checked by the AI.
const maybeSeveral = src.scanned || ingredientHeadings >= 2 || directionHeadings >= 2 || servingLines >= 2 || nutritionLines >= 2 || timeLines >= 2 || titleHint;

if (!maybeSeveral) {
  return { json: { ...base, askAI: false, docText: text, recipes: ONE, checkedBy: 'headings' } };
}

const schema = {
  type: 'object',
  properties: {
    recipes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          title_in_document: { type: 'string' },
          kind: { type: 'string', enum: ['standalone', 'variation'] },
          base_recipe: { type: 'string' }
        },
        required: ['name', 'title_in_document', 'kind', 'base_recipe']
      }
    }
  },
  required: ['recipes']
};

const system = `You read recipe documents (saved web pages, scanned cookbook pages, notes) and decide how many separate recipes each one contains.

ONE RECIPE (return exactly one entry):
- A single dish, even if each of its parts has its own ingredients and directions: a sauce, glaze, frosting, ganache, mousse, crust, layers, filling, dough, dip, dressing or topping made for it or served with it.
- If the document has steps that put the parts together (for example "To Assemble"), or its title names one dish and the sections are parts of it, it is ONE recipe.
- A single dish with alternative methods (for example "stovetop or microwave", "oven or slow cooker").
- Photo captions, tips, serving suggestions, nutrition info, ads, comments and website menus are NOT recipes.

SEVERAL RECIPES (one entry each):
- Different dishes collected in one document (for example "6 Desserts", "Pancakes From Around The World").
- "X Ways" documents where each version or flavour is its own dish. Each version is one entry.
- Two different recipes for the same dish (for example two cloud bread recipes). Each is one entry.
- A basic recipe that is a full dish people eat on its own (for example plain cauliflower rice) AND is used by another recipe in the document: both are entries. Sauces, dips, frostings, doughs and layers never count as a dish on their own.

FIELDS
- name: the dish name in title case. For a version of an "X Ways" document use "Base – Version", for example "Pita Chips – Cinnamon Sugar". Every name must be different: two recipes for the same dish get names that say how they differ (for example "Cloud Bread – Italian Herb"), never a number.
- title_in_document: the recipe's own heading exactly as it appears in the document text, so it can be found again. Copy it character for character. Never use a section heading like "Ingredients" or a credit line; if the recipe has no heading of its own, use "".
- kind: "variation" if this version relies on shared ingredients or steps written once elsewhere in the document; otherwise "standalone".
- base_recipe: for a variation, the heading of the shared part exactly as written (or "" if the shared part is at the top with no heading). For standalone, "".

Return only JSON matching the schema.`;

const user = `File name: ${src.name}

Document text:
${text}`;

return {
  json: {
    ...base,
    askAI: true,
    docText: text,
    headings: { ingredientHeadings, directionHeadings, servingLines, nutritionLines, timeLines, scanned: !!src.scanned, titleHint },
    body: {
      model: MODEL,
      stream: false,
      think: true,
      format: schema,
      // Qwen's recommended thinking-mode settings. Very long Docs get a bigger context window.
      options: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0, num_ctx: text.length > 16000 ? 12288 : 8192, num_predict: 4096 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    }
  }
};
