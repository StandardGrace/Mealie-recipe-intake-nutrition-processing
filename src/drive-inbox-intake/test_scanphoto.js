const fs = require('fs');
const AF = Object.getPrototypeOf(async function () {}).constructor;
const runA = async (file, items, nodes, bufs = []) => {
  const f = new AF('$', '$input', '$json', fs.readFileSync(file, 'utf8'));
  const $ = n => { if (!(n in nodes)) throw new Error(`node ${n} not run`); return { first: () => nodes[n][0], all: () => nodes[n] }; };
  const ctx = { helpers: { getBinaryDataBuffer: async (i, k) => bufs[i] && (bufs[i][k] || bufs[i]), prepareBinaryData: async (b, n, m) => ({ fileName: n, mimeType: m, body: b.toString() }) } };
  const out = await f.call(ctx, $, { all: () => items, first: () => items[0] }, items[0] && items[0].json);
  return Array.isArray(out) ? out : [out];
};
const jpg = (w, h) => { const b = Buffer.alloc(30); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xc0; b.writeUInt16BE(17, 4); b[6] = 8; b.writeUInt16BE(h, 7); b.writeUInt16BE(w, 9); return b; };
(async () => {
  const Settings = [{ json: { previewOnly: false, visionModel: 'qwen3-vl:8b-instruct' } }];
  const prep = [{ json: { fileId: 'F2', docName: 'Lemon Loaf scan.pdf', kind: 'pdf', scanned: true, multi: false,
    payloads: [{ name: 'Lemon Loaf', description: 'A tangy loaf', recipeIngredient: [{ note: '2 cups flour' }, { note: '1 lemon' }], recipeInstructions: [1, 2], notes: [], tags: [] }] } }];
  const checkSaves = [{ json: { fileId: 'F2', docName: 'Lemon Loaf scan.pdf', photoWanted: true, photoMode: 'scan', recipes: [{ name: 'Lemon Loaf', slug: 'lemon-loaf', tags: [{ id: 'n', name: 'Needs Review', slug: 'nr' }] }], scanned: true, readBy: 'vision model' } }];
  const N = { Settings, 'Prepare recipes': prep, 'Check saves': checkSaves };
  const job = await runA('photo_job.js', [], N);
  console.log('JOB', job[0].json);
  N['Photo job'] = job;
  // two pages from Stirling (unzipped), page 2 is the one with the photo
  const pagesIn = [{ json: {}, binary: { page_2: { fileName: 'scan-2.jpg', mimeType: 'image/jpeg' }, page_1: { fileName: 'scan-1.jpg', mimeType: 'image/jpeg' } } }];
  const find = await runA('find_photo.js', pagesIn, N, [{ page_1: jpg(1700, 2200), page_2: jpg(1700, 2200) }]);
  console.log('FIND', find.map(f => [f.json, f.binary.page.fileName, JSON.parse(f.binary.request.body).options.num_ctx]));
  N['Find photo'] = find;
  const answers = [{ json: { message: { content: '[]' } } }, { json: { message: { content: '```json\n[{"bbox_2d": [80, 520, 920, 960], "label": "food photo"}, {"bbox_2d": [0, 0, 1000, 1000], "label": "food photo"}]\n```' } } }];
  const area = await runA('choose_area.js', answers, N);
  console.log('AREA', area[0].json, !!area[0].binary);
  // nothing found anywhere
  console.log('AREA none', (await runA('choose_area.js', [{ json: { message: { content: '[]' } } }, { json: { error: { message: 'timeout' } } }], N))[0].json.why);
  // no pages
  const np = await runA('find_photo.js', [{ json: { error: { message: '500 Stirling down' } } }], N);
  console.log('NOPAGES', np[0].json);
  console.log('AREA nopages', (await runA('choose_area.js', np, { ...N, 'Find photo': np }))[0].json);
  N['Choose photo area'] = area;
  const cut = [{ json: area[0].json, binary: { photo: { fileName: 'photo.jpg', mimeType: 'image/jpeg' } } }];
  const chk = await runA('check_cut.js', cut, N, [{ photo: jpg(1400, 950) }]);
  console.log('CHECK', chk[0].json, JSON.parse(chk[0].binary.request.body).messages[0].content.split('\n')[0]);
  console.log('CHECK err', (await runA('check_cut.js', [{ json: { error: { message: 'gm: crop failed' } } }], N))[0].json);
  N['Check cut photo'] = chk;
  const ok = await runA('scan_result.js', [{ json: { message: { content: JSON.stringify({ dish_seen: 'sliced lemon loaf', is_food_photo: true, mostly_photo: true, whole_photo: true, matches: false, confidence: 95 }) } } }], N);
  console.log('RESULT ok', ok[0].json, !!ok[0].binary.photo);
  const bad = await runA('scan_result.js', [{ json: { message: { content: JSON.stringify({ dish_seen: 'ingredient list text', is_food_photo: false, mostly_photo: false, whole_photo: true, matches: false, confidence: 20 }) } } }], N);
  console.log('RESULT bad', bad[0].json.why);
  console.log('RESULT nofind', (await runA('scan_result.js', [{ json: { found: false, why: 'no photo found on the pages (page 1: no photo)' } }], N))[0].json);
  // upload + tag: stale Pick photo from an earlier file F1 must be ignored
  const tags = [{ json: { items: [{ id: 'o', name: 'Photo: Online', slug: 'po' }, { id: 's', name: 'Photo: Scan', slug: 'ps' }] } }];
  const N2 = { ...N, 'Get tag list': tags, 'Scan photo result': ok, 'Pick photo': [{ json: { found: true, fileId: 'F1', slug: 'old', size: '800x600' } }] };
  const up = await runA('photo_uploaded.js', [{ json: {} }], N2);
  console.log('UPLOADED', up[0].json.photo, up[0].json.tags.map(t => t.name));
  N2['Photo uploaded'] = up;
  const done = await runA('photo_done.js', [{ json: {} }], N2);
  console.log('DONE', done[0].json);
  N2['Photo done'] = done; N2['File handled'] = [{ json: { file: 'moved to Mealie Imported' } }];
  console.log('SAVED', (await runA('record_saved.js', [], N2))[0].json.photo);
  // web PDF path still works, with a stale Scan photo result from an earlier file
  const N3 = { ...N2, 'Check saves': [{ json: { ...checkSaves[0].json, fileId: 'F3', photoMode: 'pdf', scanned: false, recipes: [{ name: 'Muffins', slug: 'muffins', tags: [] }] } }],
    'Pick photo': [{ json: { found: true, fileId: 'F3', slug: 'muffins', size: '900x700' } }] };
  const up3 = await runA('photo_uploaded.js', [{ json: {} }], N3);
  console.log('WEB UPLOADED', up3[0].json.photo, up3[0].json.tags.map(t => t.name));
  // preview record
  const NP = { ...N, 'Scan photo result': [{ json: { ...ok[0].json, preview: true } }] };
  const prev = await runA('record_preview.js', [{ json: { whatever: 1 } }], NP);
  console.log('PREVIEW', prev[0].json.photo, prev[0].json.recipes[0].name);
  const prevStale = await runA('record_preview.js', [], { ...N, 'Scan photo result': [{ json: { found: true, fileId: 'OTHER' } }] });
  console.log('PREVIEW stale', prevStale[0].json.photo);
})();
