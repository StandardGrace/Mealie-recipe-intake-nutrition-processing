// Read the AI's answer for this recipe.
const SRC = 'Build extraction request (no thinking)';
const RETRY = true;
const src = $(SRC).first().json;
const job = src.job;
let p;
try { p = JSON.parse($json.message.content); if (!p || !Array.isArray(p.ingredients)) throw new Error('no ingredients'); }
catch (e) {
  let why = 'Could not read the AI output';
  if ($json.error) why += ` - request failed: ${typeof $json.error === 'string' ? $json.error : ($json.error.message || JSON.stringify($json.error))}`;
  else if ($json.done_reason === 'length') why += ' - the AI ran out of room before finishing (cut off)';
  if (RETRY) why = `with thinking: ${src.firstError}; without thinking: ${why}`;
  return { json: { ...job, error: why } };
}
const text = src.docText || '';
function chooseName() {
  if (!job.target) return p.name;
  if (!job.nameClash) return job.target.name;
  const aiName = String(p.name || '').trim();
  return aiName && aiName.toLowerCase() !== job.nameClash.name.toLowerCase() ? aiName : job.target.name;
}
// Servings only count if the text itself gives a number ("Serves 6", "Makes 24"...); otherwise the nightly run estimates them.
const servingsStated = /\b(serves|servings|yield|yields)\s*[:\-]?\s*(about\s+)?\d/i.test(text) || /\bmakes\s+(about\s+)?\d/i.test(text);
return { json: { ...job,
  name: chooseName(), description: p.description,
  servings: servingsStated && Number(p.servings) > 0 ? Math.round(Number(p.servings)) : 0,
  prep_time: p.prep_time || '', cook_time: p.cook_time || '',
  ingredients: (p.ingredients || []).filter(i => i && String(i.text || '').trim()),
  instructions: (p.instructions || []).filter(s => String(s || '').trim()),
  notes: p.notes || '', retried: RETRY
} };
