// Build the AI request for ONE recipe (a whole file, or one recipe out of a file that holds several).
// Only the recipe itself is read here; tags, servings estimates, nutrition and conversions are added by the nightly workflow.
const MODEL = 'qwen3:8b';
const job = { ...$json };
const text = job.text || '';
delete job.text;
if (job.idle) return { json: { ready: false, idle: true } };
if (job.failedEarly || !text.trim()) {
  return { json: { ready: false, ...job, error: job.failedEarly || 'Could not read any text from the file' } };
}
const schema = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    description: { type: 'string' },
    servings: { type: 'number' },
    prep_time: { type: 'string' },
    cook_time: { type: 'string' },
    ingredients: { type: 'array', items: { type: 'object', properties: { section: { type: 'string' }, text: { type: 'string' } }, required: ['section', 'text'] } },
    instructions: { type: 'array', items: { type: 'string' } },
    notes: { type: 'string' }
  },
  required: ['name', 'description', 'servings', 'prep_time', 'cook_time', 'ingredients', 'instructions', 'notes']
};
const system = `You convert recipe documents into structured data. The text may come from a saved web page (with menus, ads,
comments and other clutter around the recipe) or from a scanned cookbook page read by OCR (with odd line breaks or misread characters).

COPYING
- Copy ingredients and instructions faithfully. Never invent ingredients, never change amounts or units.
- Ignore everything that is not part of the recipe: website menus, ads, comments, "jump to recipe", ratings, author bios, other recipes.
- Where OCR clearly misread a character (for example "1/2 cup fiour" or "350°P"), write the obvious correct word.
- Copy every amount exactly, including the whole number in front of a fraction: "1½ cups" stays "1½ cups", never "1/2 cup".
  OCR often reads ½ as "%", "Y2" or "Vz" and ¼ as "Y4": "1% cups" means "1½ cups". Never drop or change a number.
- ingredients: one entry per ingredient line, text as written. If the recipe has a sub-section (for example a separate glaze or sauce), put that sub-section name in "section"; otherwise "".
- instructions: one entry per step, in order, without bullet symbols or step numbers.
- name: the recipe title in normal title case.
- description: one short, plain sentence describing the dish.
- notes: any tips or notes that belong to the recipe, otherwise "". If nutrition information is printed with the recipe (calories, carbohydrates, fibre...), copy it into the notes exactly, with the serving size it refers to.

SERVINGS AND TIMES
- servings: only if the text says how many it serves or makes; otherwise 0.
- prep_time and cook_time: copy if stated (for example "15 minutes"), otherwise "".

Return only JSON matching the schema.`;
let task = '';
if (job.target) {
  const t = job.target;
  task = (job.jobCount > 1
      ? `\n\nTASK: This document contains ${job.jobCount} separate recipes (${job.siblings.join('; ')}). Extract ONLY the recipe "${t.title_in_document || t.name}" and ignore the others.`
      : `\n\nTASK: Extract ONLY the recipe "${t.title_in_document || t.name}" and ignore anything else in the text.`) +
    (t.kind === 'variation'
      ? ` It is one version of a shared base recipe${t.base_recipe ? ` ("${t.base_recipe}")` : ''}: where this version lists its own ingredients and amounts, use those (not the base recipe's); take from the base only what this version relies on (for example steps it says to follow), so the recipe is complete on its own.`
      : '') +
    (job.nameClash
      ? ` A different recipe is already called "${job.nameClash.name}", so give this one a more descriptive name that tells it apart (for example by its main ingredient or style), not a number.`
      : ` Name it exactly "${t.name}".`);
}
const user = `File name: ${job.docName}

${job.textScope === 'whole document' ? 'Document text' : 'Text (the part of the document for this recipe)'}:
${text}${task}`;
return { json: { ready: true, job, docText: text, body: {
  model: MODEL, stream: false, think: true, format: schema,
  options: { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0, num_ctx: text.length > 16000 ? 12288 : 8192, num_predict: 6144 },
  messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
} } };
