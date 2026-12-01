// The vision model's verdicts: keep the best picture that passes every check.
const checks = $('Prepare checks').all();
const answers = $input.all().map(i => i.json);
const notes = [...(checks[0].json.rejectedEarlier || [])];
// Errors from Ollama come wrapped in several layers of quoted JSON: dig out the readable message.
function why(e) {
  let t = (e && (e.message || e.description)) || '';
  if (!t) { try { t = typeof e === 'string' ? e : JSON.stringify(e); } catch (x) { t = String(e); } }
  t = String(t);
  t = t.replace(/\\+/g, '');
  const m = t.match(/"message"\s*:\s*"([^"]{3,})"/) || t.match(/"error"\s*:\s*"([^"{][^"]{2,})"/);
  return (m ? m[1] : t).slice(0, 160);
}
let best = null;
answers.forEach((a, k) => {
  const c = checks[k]; if (!c) return;
  let v = null;
  try { v = JSON.parse(a.message.content); } catch (e) {}
  if (!v) { notes.push(`vision model gave no answer for a ${c.json.ext} ${c.json.w}x${c.json.h}${a.error ? ` (${why(a.error)})` : ''}`); return; }
  const fails = ['is_food_photo', 'single_dish', 'matches'].filter(f => v[f] !== true);
  const conf = Number(v.confidence) || 0;
  const seen = String(v.dish_seen || '').slice(0, 60);
  if (fails.length || conf < 70) { notes.push(`rejected: looks like ${seen || '?'} (${fails.length ? fails.join(', ') + ' failed' : 'low confidence'}, ${conf})`); return; }
  // Highest confidence wins; on a tie, the better-ranked search result (recipe pages first).
  if (!best || conf > best.conf) best = { k, c, conf, seen };
});
if (!best) return { json: { none: true, why: `no picture passed the check: ${notes.join('; ')}` } };
return { json: { found: true, img: best.c.json.img, page: best.c.json.page, title: best.c.json.title, size: `${best.c.json.w}x${best.c.json.h}`, ext: best.c.json.ext, confidence: best.conf, looksLike: best.seen },
  binary: { photo: best.c.binary.photo } };
