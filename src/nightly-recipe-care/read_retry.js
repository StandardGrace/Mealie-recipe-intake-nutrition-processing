// Read the AI's picks. Only codes that were actually offered as candidates are accepted.
const src = $('Build AI request (retry)').first().json;
let p;
try {
  p = JSON.parse($json.message.content);
} catch (e) {
  let why = 'Could not read the AI output';
  if ($json.error) why += ` - request failed: ${typeof $json.error === 'string' ? $json.error : ($json.error.message || JSON.stringify($json.error))}`;
  else if ($json.done_reason === 'length') why += ' - the AI ran out of room before finishing (cut off)';
  return { json: { slug: src.slug, name: src.name, error: why } };
}
const byIndex = {};
for (const x of (p.items || [])) if (x && Number.isInteger(x.index)) byIndex[x.index] = x;

const picks = src.items.map(it => {
  const x = byIndex[it.index] || {};
  // Common ingredients use the fixed database food; otherwise the AI's pick (only if it was offered).
  let offered = it.staple ? { code: it.staple.code, desc: it.staple.desc } : it.candidates.find(c => c.code === x.food_code);
  // Mixes, boxes, packets and dehydrated products go in dry: never use a "prepared" version, or a dehydrated one for a ready liquid
  if (offered && !it.staple) {
    const d = offered.desc.toLowerCase();
    const isMix = /\bmix\b|\bbox\b|packet|package|envelope|\bpkg\b/i.test(it.text);
    if (isMix && /prepared/.test(d) && !/unprepared/.test(d)) {
      const dry = it.candidates.find(c => /dry|unprepared/i.test(c.desc) && !/(?<!un)prepared/i.test(c.desc) && c.desc.split(',')[0] === offered.desc.split(',')[0]);
      if (dry) offered = dry;
    }
    if (!isMix && /dehydrated|dry mix|powder/.test(d) && /broth|stock|sauce|soup|gravy/i.test(it.text) && !/powder|granules|bouillon|dry|mix|packet/i.test(it.text)) {
      const ready = it.candidates.find(c => !/dehydrated|dry mix|powder/i.test(c.desc) && c.desc.split(',')[0] === offered.desc.split(',')[0]);
      offered = ready || null;
    }
  }
  // Weight from the recipe's own units when possible; otherwise the AI's estimate.
  let grams = it.gramsByCode != null && it.gramsByCode > 0 ? it.gramsByCode : (Number(x.grams) > 0 ? Number(x.grams) : 0);
  // Safety net for cups/spoons of other foods: almost every food weighs between 0.4 and 1.4 g per mL.
  if (!(it.gramsByCode > 0) && it.ml > 0 && grams > 0) grams = Math.min(Math.max(grams, it.ml * 0.4), it.ml * 1.4);
  return {
    text: it.text,
    skip: !!x.skip || it.component,
    food_code: offered ? offered.code : 0,
    food: offered ? offered.desc : '',
    grams,
    how: `${it.staple ? 'common ingredient' : 'AI pick'}, ${it.gramsByCode ? 'weight from recipe units' : 'weight estimated by AI'}`,
    component: !!it.component,
    answered: !!byIndex[it.index]
  };
});
const pr = p.printed || {};
const printed = src.hasPrinted && pr.found && Number(pr.carbohydrate) > 0 ? pr : null;
return { json: { slug: src.slug, name: src.name, picks, printed } };
