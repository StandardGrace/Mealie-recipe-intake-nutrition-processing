// The best few image results. Results whose page title shares words with the recipe name (usually a recipe
// page for this very dish) come first; general photo sites, whose titles only describe the picture, come
// after. Skips Pinterest (collages), video and social sites, pictures already used on another recipe, and
// WebP files (the vision model can't open them). Watermarks are fine (family use only).
// A couple of spares are kept, in case some downloads fail.
const s = $('Settings').first().json;
const n = Number(s.candidatesPerRecipe) || 4;
const r = $('Loop Over Recipes').first().json;
if ($json.error) return [{ json: { none: true, why: `image search failed (${$json.error.message || JSON.stringify($json.error)})` } }];
const BLOCK = /pinimg\.com|pinterest\.|youtube\.|ytimg\.com|facebook\.|fbcdn|instagram\.|tiktok/i;
const STOP = new Set('a an and the with of in on for to recipe recipes easy best homemade simple quick my our grandma grandmas s n style'.split(' '));
const words = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')
  .split(' ').filter(w => w.length > 1 && !STOP.has(w)).map(w => w.replace(/(ies)$/, 'y').replace(/(?<=[a-z]{3})s$/, ''));
const want = new Set(words(r.name));
let used = {};
try { used = ($getWorkflowStaticData('global').usedPhotos) || {}; } catch (e) {}
const key = u => String(u || '').split('?')[0].toLowerCase();
// For a replacement: skip the page the wrong photo came from, and the picture itself if we put it there.
const pageKey = u => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').split(/[?#]/)[0].replace(/\/+$/, '');
const avoid = new Set((r.replace ? r.avoidPages || [] : []).map(pageKey));
const seen = new Set(), found = [];
let skippedUsed = 0, skippedWebp = 0;
($json.results || []).forEach((x, order) => {
  const img = String(x.img_src || '');
  if (!/^https?:\/\//i.test(img) || /\.(svg|gif)(\?|$)/i.test(img)) return;
  if (BLOCK.test(img) || BLOCK.test(String(x.url || ''))) return;
  if (/\.webp(\?|$)|[?&](fm|format)=webp/i.test(img)) { skippedWebp++; return; }
  const m = String(x.resolution || '').match(/(\d+)\s*[x×]\s*(\d+)/);
  if (m) {
    const w = +m[1], h = +m[2];
    if (w < 400 || h < 300 || w * h > 3e6 || w / h > 2 || w / h < 0.6) return;
  }
  if (seen.has(key(img))) return;
  seen.add(key(img));
  if (used[key(img)] && (used[key(img)] !== r.slug || r.replace)) { skippedUsed++; return; }
  if (avoid.size && avoid.has(pageKey(x.url))) { skippedUsed++; return; }
  const t = words(`${x.title || ''} ${x.url || ''}`);
  const hits = [...want].filter(w => t.includes(w)).length;
  found.push({ img, page: String(x.url || ''), title: String(x.title || '').slice(0, 120), match: want.size ? hits / want.size : 0, order });
});
found.sort((a, b) => b.match - a.match || a.order - b.order);
const out = found.slice(0, n + 2);
if (!out.length) {
  const bits = [];
  if (skippedUsed) bits.push(`${skippedUsed} already used${r.replace ? ' (or the wrong photo being replaced)' : ' on another recipe'}`);
  if (skippedWebp) bits.push(`${skippedWebp} WebP`);
  return [{ json: { none: true, why: ($json.results || []).length ? `no usable image results (too small, wrong shape, or Pinterest/video/social sites${bits.length ? '; ' + bits.join(', ') : ''})` : 'the image search found nothing' } }];
}
return out.map(c => ({ json: c }));
