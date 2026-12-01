const fs = require('fs'); const run = require('../test-harness/run.js');
const AF = Object.getPrototypeOf(async function () {}).constructor;
const runA = async (file, items, nodes, bufs) => {
  const f = new AF('$', '$input', '$json', fs.readFileSync(file, 'utf8'));
  const $ = n => ({ first: () => ({ json: nodes[n][0], binary: (nodes[n + '#bin'] || [])[0] }), all: () => nodes[n].map((j, k) => ({ json: j, binary: (nodes[n + '#bin'] || [])[k] })) });
  const ctx = { helpers: { getBinaryDataBuffer: async (i, k) => bufs[i], prepareBinaryData: async (b, n, m) => ({ fileName: n, mimeType: m, len: b.length }) } };
  const out = await f.call(ctx, $, { all: () => items, first: () => items[0] }, items[0] && items[0].json);
  return Array.isArray(out) ? out : [out];
};
(async () => {
  const tags = { items: [{ id: 'o', name: 'Photo: Online', slug: 'po' }, { id: 'u', name: 'Photo: Ours', slug: 'pu' }, { id: 'd', name: 'Dinner', slug: 'd' }] };
  const all = { items: [
    { slug: 'web', name: 'Web', image: 'abc', orgURL: 'https://site.com/x', tags: [{ id: 'd', name: 'Dinner', slug: 'd' }] },
    { slug: 'hand', name: 'Hand', image: 'def', orgURL: '', tags: [] },
    { slug: 'tagged', name: 'T', image: 'g', tags: [{ name: 'Photo: Ours' }] },
    { slug: 'nophoto', name: 'No', image: null, tags: [] }] };
  const N = { Settings: [{ previewOnly: false, maxPerRun: 2, retryAfterDays: 30, candidatesPerRecipe: 3, visionModel: 'qwen3-vl:8b-instruct' }], 'Get tag list': [tags], 'Get all recipes': [all] };
  console.log('FIXES', run('tag_fixes.js', [], N).map(f => `${f.slug} -> ${f.tag} [${f.payload.tags.map(t => t.name)}]`));
  console.log('NEED', run('need_photos.js', [], N));
  const today = new Date().toISOString().slice(0, 10);
  const full = [{ slug: 'a', name: 'Maple Bacon Pork Tenders (Air Fryer)', createdAt: '2026-01-01', recipeIngredient: [{ note: '1 lb pork (≈ 455 g)' }], extras: {} },
    { slug: 'b', name: 'Old', createdAt: '2020-01-01', recipeIngredient: [], extras: { photo_search: `none:${today}` } },
    { slug: 'c', name: 'Newest Soup!', createdAt: '2026-11-30', recipeIngredient: [], extras: { photo_search: 'none:2025-01-01' } },
    { error: { message: '404' } }];
  // first load: one recipe failed (error item), the retry brought it back
  const firstLoad = full.map((r, k) => k === 0 ? { error: { message: 'timeout' } } : r);
  const asked = full.map(r => ({ slug: r.slug }));
  const fl = run('failed_loads.js', firstLoad, { ...N, 'Need photos': asked });
  console.log('FAILED LOADS', fl);
  const picked = run('pick.js', [], { ...N, 'Need photos': [...asked, { slug: 'never-came' }], 'Get full recipes': firstLoad, 'Get full recipes (retry)': [full[0]] });
  console.log('UNREADABLE', picked[0].unreadable);
  console.log('PICK', picked.map(p => `${p.slug}: ${p.query} ${JSON.stringify(p.ingredients || [])}`), picked[0].eligible, picked[0].waiting);
  const results = { results: [{ img_src: 'https://i.pinimg.com/x.jpg', url: 'https://pinterest.com' }, { img_src: 'https://a.com/1.jpg', url: 'https://a.com', resolution: '1200 x 800', title: 'A' },
    { img_src: 'https://b.com/2.png', url: 'https://b.com', resolution: '200 x 150' }, { img_src: 'https://c.com/3.webp', url: 'https://c.com' }, { img_src: 'https://d.com/4.svg' }, { img_src: 'https://e.com/5.jpg', url: 'https://www.shutterstock.com/x' }, { img_src: 'https://f.com/6.jpg', url: 'https://f.com' },
    { img_src: 'https://unsplash.com/p1.jpg?w=1080', url: 'https://unsplash.com/photos/brown-cookies-on-plate', title: 'brown cookies on plate' },
    { img_src: 'https://site.com/maple-bacon-pork.jpg', url: 'https://site.com/maple-bacon-pork-tenders-air-fryer/', title: 'Air Fryer Maple Bacon Pork Tenderloin' }] };
  const cands = run('candidates.js', [results], { ...N, 'Loop Over Recipes': [picked[0]] });
  console.log('CANDS', cands.map(c => c.img));
  const png = (w, h) => { const b = Buffer.alloc(40); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  const webp = (w, h) => { const b = Buffer.alloc(40); b.write('RIFF', 0); b.write('WEBP', 8); b.write('VP8X', 12); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
  const dl = [{ json: {}, binary: { data: { mimeType: 'image/jpeg' } } }, { json: {}, binary: { data: { mimeType: 'image/webp' } } }, { json: { error: { message: '403 Forbidden' } } }];
  const pc = await runA('prepare_checks.js', dl, { ...N, 'Loop Over Recipes': [picked[0]], Candidates: cands }, [png(1200, 800), webp(900, 700), null]);
  console.log('PREP', pc.map(p => `${p.json.img} ${p.json.w}x${p.json.h} ${p.json.ext} ${p.binary.photo.mimeType}`), pc[0].json.rejectedEarlier);
  const ans = [{ message: { content: JSON.stringify({ dish_seen: 'bacon wrapped pork', is_food_photo: true, single_dish: true, matches: true, confidence: 85 }) } },
    { message: { content: JSON.stringify({ dish_seen: 'brown cookies', is_food_photo: true, single_dish: true, matches: false, confidence: 90 }) } }];
  const w = await runA('winner.js', ans.map(j => ({ json: j })), { 'Prepare checks': pc.map(p => p.json), 'Prepare checks#bin': pc.map(p => p.binary) }, []);
  console.log('WINNER', w[0].json, !!(w[0].binary && w[0].binary.photo));
  const oc = run('outcome.js', [w[0].json], { ...N, 'Loop Over Recipes': [picked[0]] });
  console.log('OUTCOME', oc[0]);
  const fresh = { slug: 'a', tags: [{ id: 'd', name: 'Dinner', slug: 'd' }], notes: [{ title: 'Nutrition (estimated)', text: 'x' }, { title: 'Source', text: 's' }], extras: { nightly_fp: 'fp1' } };
  const bu = run('build_update.js', [fresh], { ...N, Outcome: [oc[0]], 'Upload photo': [{}] })[0];
  console.log('UPDATE', JSON.stringify(bu));
  console.log('RECORD', run('record.js', [{}], { Outcome: [oc[0]], 'Build update': [bu] })[0]);
  const none = run('outcome.js', [{ none: true, why: 'no picture passed the check' }], { ...N, 'Loop Over Recipes': [picked[0]] })[0];
  const bu2 = run('build_update.js', [fresh], { ...N, Outcome: [none] })[0];
  console.log('NONE UPDATE', JSON.stringify(bu2.payload), run('record.js', [{}], { Outcome: [none], 'Build update': [bu2] })[0].status);
  console.log(run('report.js', [{ status: 'photo added' }, { status: 'no photo found' }], { ...N, 'Pick recipes': [picked[0]], 'Tag fixes': run('tag_fixes.js', [], N) })[0]);
})();
