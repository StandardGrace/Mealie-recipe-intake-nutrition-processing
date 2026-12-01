// One result line per recipe (after saving, or straight from "Save?" in preview mode / when there was nothing to do).
const p = $('Prepare save').first().json;
if (p.idle) return { json: { status: 'idle' } };
const err = p.save && $json.error;
const n = p.nutrition;
return { json: {
  status: err ? 'failed' : (p.preview ? 'preview' : 'saved'),
  recipe: p.name, why: p.what,
  done: p.changes.join('; '),
  ...(n ? { netCarbs: n.netCarbs, rating: n.rating } : {}),
  ...(n && n.unmatched ? { notMatched: n.unmatched } : {}),
  ...(p.warnings.length ? { warnings: p.warnings.join(' | ') } : {}),
  ...(err ? { reason: typeof err === 'string' ? err : (err.message || JSON.stringify(err)) } : {}),
  link: `http://your-server:9925/g/home/r/${p.slug}`,
  ...(p.preview && p.addedNote ? { addedNote: p.addedNote } : {}),
  ...(p.preview && n ? { nutritionNote: n.note } : {})
} };
