// Turn one file's recipe(s) into what Mealie expects. Tags, servings estimates, nutrition and conversions come later, from the nightly run.
const d = $json;
const tagItems = $('Get tag list').first().json.items || [];
const tagByName = Object.fromEntries(tagItems.map(t => [t.name.toLowerCase(), t]));
// Names are compared the way Mealie makes its web addresses: "Crêpes" and "Crepes" count as the same name.
const key = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const taken = new Set(($('Get all recipes').first().json.items || []).flatMap(r => [key(r.name), String(r.slug || '')]));
const fileUrl = d.kind === 'doc' ? `https://docs.google.com/document/d/${d.fileId}/edit` : `https://drive.google.com/file/d/${d.fileId}/view`;
const n = d.recipes.length, multi = n > 1;
const payloads = d.recipes.map((r, idx) => {
  let name = String(r.name || d.docName).trim();
  const fileBase = d.docName.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  if (taken.has(key(name)) && key(fileBase) !== key(name)) name = `${name} (${fileBase})`;
  let k = 2; const baseName = name;
  while (taken.has(key(name))) name = `${baseName} ${k++}`;
  taken.add(key(name));
  let lastSection = '';
  const recipeIngredient = (r.ingredients || []).map(ing => {
    let section = String(ing.section || '').trim();
    if (/^ingredients?:?$/i.test(section)) section = '';
    const title = section && section !== lastSection ? section : '';
    lastSection = section;
    return { title, note: ing.text, originalText: ing.text, quantity: 0, unit: null, food: null, disableAmount: true };
  });
  const recipeInstructions = (r.instructions || []).map(text => ({ title: '', text, ingredientReferences: [] }));
  const noSteps = !recipeInstructions.length;
  const check = [];
  if (d.scanned) check.push(`Read from a scan or photo by ${d.readBy === 'vision model' ? 'the AI vision model' : 'OCR'} - check the ingredients and amounts against the original.${d.visionProblem ? ` (The vision model couldn't read it: ${d.visionProblem}.)` : ''}`);
  if (noSteps) check.push('No steps found in the file - the recipe may be incomplete.');
  if (multi) check.push(`Split out by AI from a file holding ${n} recipes; check it took the right ingredients and steps.`);
  if (r.listError) check.push(`Could not check whether this file holds more than one recipe (${r.listError}); imported as one recipe.`);
  if (r.retried) check.push('Read on a second attempt without AI thinking.');
  const notes = [];
  if (r.notes) notes.push({ title: 'Notes', text: r.notes });
  if (check.length) notes.push({ title: 'Estimated / to check', text: check.join('\n') });
  notes.push({ title: 'Source', text: `Imported from the Drive Inbox, file "${d.docName}"${multi ? ` (recipe ${idx + 1} of ${n})` : ''}: ${fileUrl}` });
  const tags = [];
  const nr = tagByName['needs review'];
  if (nr && (d.scanned || noSteps || r.needsReview || r.listError)) tags.push({ id: nr.id, name: nr.name, slug: nr.slug });
  const payload = { name, description: r.description || '', prepTime: r.prep_time || '', cookTime: r.cook_time || '',
    recipeIngredient, recipeInstructions, notes, tags, orgURL: fileUrl, extras: { intake_file_id: d.fileId } };
  if (r.servings > 0) { payload.recipeServings = r.servings; payload.recipeYield = `${r.servings} servings`; }
  return payload;
});
return { json: { fileId: d.fileId, docName: d.docName, kind: d.kind, scanned: d.scanned, readBy: d.readBy || '', multi, payloads } };
