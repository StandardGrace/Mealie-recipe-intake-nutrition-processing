// Pick where to cut: the biggest sensible photo box the vision model found on any page. A box has to be a
// real part of the page (3% to 95% of it), at least 300x200 pixels, and photo-shaped.
const job = $('Photo job').first().json;
const pages = $('Find photo').all();
const first = pages[0] && pages[0].json;
if (!first || first.noPages) return { json: { found: false, fileId: job.fileId, why: (first && first.why) || 'could not get the scanned pages' } };
function boxes(text) {
  const out = [];
  const num = '(-?\\d+(?:\\.\\d+)?)';
  const re = new RegExp(`\\[\\s*${num}\\s*,\\s*${num}\\s*,\\s*${num}\\s*,\\s*${num}\\s*\\]`, 'g');
  let m;
  while ((m = re.exec(String(text || '')))) out.push(m.slice(1, 5).map(Number));
  return out;
}
const answers = $input.all().map(i => i.json);
const notes = [];
let best = null;
answers.forEach((a, k) => {
  const pg = pages[k] && pages[k].json;
  if (!pg) return;
  if (a.error || !a.message) { notes.push(`page ${pg.page}: vision model gave no answer`); return; }
  const found = boxes(a.message.content);
  if (!found.length) { notes.push(`page ${pg.page}: no photo`); return; }
  for (const [x1, y1, x2, y2] of found) {
    const bx = [Math.max(0, Math.min(x1, x2)), Math.max(0, Math.min(y1, y2)), Math.min(1000, Math.max(x1, x2)), Math.min(1000, Math.max(y1, y2))];
    const frac = (bx[2] - bx[0]) * (bx[3] - bx[1]) / 1e6;
    // 1% inset trims the page or border edge that boxes often include
    const ix = (bx[2] - bx[0]) * 0.01, iy = (bx[3] - bx[1]) * 0.01;
    const x = Math.round((bx[0] + ix) / 1000 * pg.w), y = Math.round((bx[1] + iy) / 1000 * pg.h);
    const w = Math.round((bx[2] - bx[0] - 2 * ix) / 1000 * pg.w), h = Math.round((bx[3] - bx[1] - 2 * iy) / 1000 * pg.h);
    if (frac < 0.03) { notes.push(`page ${pg.page}: photo area too small`); continue; }
    if (frac > 0.95) { notes.push(`page ${pg.page}: the "photo" was the whole page`); continue; }
    if (w < 300 || h < 200) { notes.push(`page ${pg.page}: photo too small (${w}x${h})`); continue; }
    if (w / h > 3 || w / h < 0.33) { notes.push(`page ${pg.page}: odd shape for a photo (${w}x${h})`); continue; }
    if (!best || w * h > best.w * best.h) best = { k, page: pg.page, x, y, w, h, ext: pg.ext };
  }
});
if (!best) return { json: { found: false, fileId: job.fileId, why: `no photo found on the page${pages.length > 1 ? 's' : ''} (${notes.join('; ') || 'no answer'})` } };
return { json: { found: true, fileId: job.fileId, page: best.page, x: best.x, y: best.y, w: best.w, h: best.h },
  binary: { photo: pages[best.k].binary.page } };
