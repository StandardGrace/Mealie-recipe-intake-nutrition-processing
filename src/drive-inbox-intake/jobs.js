// One job per recipe. For files holding several recipes, each job gets only its own part of the text
// (plus the shared base part for "X Ways" versions), so the AI isn't confused by the other recipes.

const BASE = 'http://your-server:9925';
// Hidden characters (zero-width spaces, soft hyphens) can hide inside copied headings, so they're removed first.
// Accents are dropped too (Mealie treats "Crêpes" and "Crepes" as the same name).
const norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '').toLowerCase().replace(/[“”"'‘’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const GENERIC = /^(ingredients?|directions|instructions|preparation|method|steps|notes?|recipe notes|filling|frosting|dough|topping|for later use)$/;

// Returns { i: line number or -1, exact: true if the whole line matched }.
function findLine(lines, title) {
  const t = norm(title);
  if (!t || GENERIC.test(t)) return { i: -1 };
  const exact = [];
  for (let i = 0; i < lines.length; i++) if (norm(lines[i]) === t) exact.push(i);
  if (exact.length === 1) return { i: exact[0], exact: true };
  // A heading repeated right below itself (a photo caption) still counts - use the first one.
  if (exact.length > 1 && exact[exact.length - 1] - exact[0] <= 3) return { i: exact[0], exact: true };
  if (exact.length > 1) return { i: -1 }; // a line that repeats across the Doc (like a credit line) can't mark a recipe
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/[*#_\\]/g, '').trim();
    const l = norm(raw);
    // Loose match on heading-like lines only - not ingredient lines such as "1 recipe cauliflower rice".
    if (!l || l.length > t.length + 25 || /^[\d½¼¾⅓⅔⅛]/.test(raw) || /[.,:;]$/.test(raw)) continue;
    if (l.includes(t) || (t.includes(l) && l.length >= t.length * 0.6)) return { i, exact: false };
  }
  return { i: -1 };
}
const INGREDIENT_HEADING = /^\W*(base\s+)?ingredients?\b.{0,25}$/i;

// Names already in Mealie, to spot clashes.
const existingByName = {};
for (const r of ($('Get all recipes').first().json.items || [])) existingByName[norm(r.name)] = r;
const usedInRun = {};

const jobs = [];
const planned = $input.all().map(i => i.json).filter(d => d && d.fileId);
if (!planned.length) return [{ json: { idle: true } }];
for (const d of planned) {
  const meta = {
    fileId: d.fileId, docName: d.docName, kind: d.kind, scanned: !!d.scanned, readBy: d.readBy || '', visionProblem: d.visionProblem || '',
    checkedBy: d.checkedBy || '', aiFound: d.aiFound || [], listError: d.listError || '', needsReview: !!d.needsReview
  };
  if (d.readError) {
    jobs.push({ json: { ...meta, jobIndex: 0, jobCount: 1, target: null, siblings: [], text: '', textScope: '', failedEarly: d.readError } });
    continue;
  }
  const all = d.recipes || [];
  if (all.length <= 1) {
    jobs.push({ json: { ...meta, jobIndex: 0, jobCount: 1, target: null, siblings: [], text: d.docText, textScope: 'whole document' } });
    continue;
  }

  // Find where each recipe starts: by its heading, or failing that by its name.
  const lines = d.docText.split(/\r?\n/);
  // Best match first: exact heading, exact name, loose heading, loose name.
  const locate = r => {
    const byTitle = findLine(lines, r.title_in_document);
    const byName = findLine(lines, r.name);
    const options = [
      byTitle.exact && { i: byTitle.i, q: 4 }, byName.exact && { i: byName.i, q: 3 },
      byTitle.i >= 0 && { i: byTitle.i, q: 2 }, byName.i >= 0 && { i: byName.i, q: 1 }
    ].filter(Boolean);
    return options[0] || { i: -1, q: 0 };
  };
  const hits = all.map(locate);
  // If two recipes claim the same line, the better match keeps it (a tie means neither is reliable).
  let starts = hits.map((h, idx) => {
    if (h.i < 0) return -1;
    const rivals = hits.filter((o, j) => j !== idx && o.i === h.i);
    if (!rivals.length) return h.i;
    return rivals.every(o => o.q < h.q) ? h.i : -1;
  });
  // A first recipe with no heading of its own (it starts right at the top of the Doc) begins on line 0.
  if (starts[0] === -1 && starts.slice(1).some(s => s > 0)) starts[0] = 0;
  const found = starts.filter(s => s >= 0);
  const firstStart = found.length ? Math.min(...found) : lines.length;
  const endAfter = s => { const later = found.filter(x => x > s); return later.length ? Math.min(...later) : lines.length; };
  const section = s => lines.slice(s, endAfter(s)).join('\n').trim();
  const intro = lines.slice(0, firstStart).join('\n').trim();

  const kept = all;
  const n = kept.length;
  let k = 0;

  all.forEach((orig, idx) => {
    let r = orig;
    let text = d.docText;
    let textScope = 'whole document';
    const s = starts[idx];
    // Scans keep the whole text: OCR often puts a recipe's ingredients above its own title (columns read out of order),
    // so cutting the text at the headings would lose them. The AI is told which recipe to take instead.
    if (s >= 0 && !d.scanned) {
      const own = section(s);
      // A "version" that has its own full ingredient list doesn't need the base recipe's text.
      if (r.kind === 'variation' && own.split('\n').some(l => INGREDIENT_HEADING.test(l.replace(/[*#_]/g, '').trim()))) r = { ...r, kind: 'standalone', base_recipe: '' };
      const parts = [];
      if (r.kind === 'variation') {
        // Shared base: the intro at the top, plus the base section if it has its own heading.
        if (intro) parts.push(intro);
        if (r.base_recipe) {
          const sib = all.findIndex(x => norm(x.title_in_document) === norm(r.base_recipe) || norm(x.name) === norm(r.base_recipe));
          const b = sib >= 0 ? starts[sib] : findLine(lines, r.base_recipe).i;
          if (b >= 0 && b >= firstStart && b !== s) parts.push(section(b));
        }
      }
      parts.push(own);
      // Only use the cut-down text if it looks like a real recipe part.
      if (own.split('\n').filter(l => l.trim()).length >= (r.kind === 'variation' ? 1 : 3)) {
        text = parts.join('\n\n').trim();
        textScope = r.kind === 'variation' ? 'own section + shared base' : 'own section';
      }
    }

    // Name clash with a recipe already in Mealie, or with another Doc in this run?
    let nameClash = null;
    const key = norm(r.name);
    if (existingByName[key]) {
      const e = existingByName[key];
      nameClash = { with: 'Mealie', name: e.name, link: `${BASE}/g/home/r/${e.slug}`, source: e.orgURL || '' };
    } else if (usedInRun[key] && usedInRun[key] !== d.fileId) {
      nameClash = { with: 'this run', name: r.name };
    }
    if (!usedInRun[key]) usedInRun[key] = d.fileId;

    // Tell the AI which recipe to take by the heading actually found in the text (or its name if none was found).
    const foundHeading = s >= 0 ? lines[s].replace(/[*#_\\]/g, '').trim() : '';
    const heading = foundHeading && !GENERIC.test(norm(foundHeading)) ? foundHeading : r.name;
    jobs.push({ json: { ...meta, jobIndex: k++, jobCount: n, target: { ...r, title_in_document: heading }, siblings: kept.map(x => x.name), text, textScope, headingUsed: r.title_in_document, nameClash } });
  });
}
return jobs;
