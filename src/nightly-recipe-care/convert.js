// ---- UNIT CONVERSION: adds the other system's amount in brackets, marked with ≈ ----
// Ingredients: cups/spoons -> grams for common ingredients (known weight per cup), mL for everything else;
// oz/lb -> g; g/kg -> oz/lb; mL/L -> cups/spoons. Steps: °F <-> °C.
const STAPLES = [ // weight per cup, same list as the nutrition workflow
  { re: /self[- ]?rising flour/, perCup: 125 }, { re: /whole[- ]?wheat flour/, perCup: 120 }, { re: /cake flour/, perCup: 115 },
  { re: /bread flour/, perCup: 127 },
  { re: /(all[- ]?purpose|plain|white)? ?flour/, not: /rice|almond|coconut|chickpea|besan|corn|oat|peanut|potato|tapioca|buckwheat|rye|soy|spelt|tortilla/, perCup: 125 },
  { re: /pancake mix|baking mix|bisquick|cake mix|brownie mix/, perCup: 120 },
  { re: /brown sugar/, perCup: 220 }, { re: /(powdered|icing|confectioners'?) sugar/, perCup: 120 },
  { re: /\bsugar\b/, not: /brown|powdered|icing|confectioner|coconut|maple|substitute|free/, perCup: 200 },
  { re: /\bhoney\b/, perCup: 340 }, { re: /maple syrup/, perCup: 315 },
  { re: /\bbutter\b/, not: /peanut|almond|apple|nut butter|buttermilk|cookie butter/, perCup: 227 },
  { re: /\brice\b.*\bcooked\b|\bcooked\b.*\brice\b/, not: /flour|cauliflower|vinegar|krispie/, perCup: 160 },
  { re: /\brice\b/, not: /flour|cauliflower|vinegar|krispie|wild|brown/, perCup: 185 },
  { re: /(rolled|old[- ]fashioned|quick)? ?oats\b/, perCup: 80 }, { re: /cocoa/, perCup: 85 },
  { re: /(semi[- ]?sweet|chocolate) chips?|chocolate chunks?/, not: /white|milk choc/, perCup: 170 },
  { re: /cheddar|mozzarella/, perCup: 113 }, { re: /parmesan/, perCup: 100 }, { re: /cream cheese/, perCup: 230 },
];
const perCupFor = line => {
  const l = line.toLowerCase().replace(/\([^)]*\)/g, ' ');
  const st = STAPLES.find(s => s.re.test(l) && !(s.not && s.not.test(l)));
  return st ? st.perCup : 0;
};

const FR = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125 };
function num(t) {
  t = String(t || '').trim().replace(/([0-9])([½⅓⅔¼¾⅛])/g, '$1 $2');
  let total = 0, prevWhole = false;
  for (const part of t.split(/\s+/)) {
    if (FR[part] != null) { total += FR[part]; prevWhole = false; }
    else if (/^\d+\/\d+$/.test(part)) {
      let [a, b] = part.split('/').map(Number);
      // "41/2" is a typo for 4 1/2 (a real fraction like 3/2 is left alone)
      if (a >= 10 && a > b && (a % 10) < b) total += Math.floor(a / 10) + (a % 10) / b; else total += a / b;
      prevWhole = false;
    }
    else if (/^\d+(\.\d+)?$/.test(part)) {
      // "1 20 oz can" = one 20-oz can; "2 16oz bags" = 32 oz
      total = prevWhole ? total * Number(part) : total + Number(part);
      prevWhole = true;
    }
  }
  return total;
}
// [pattern, system, kind, factor to mL or g]
const UNITS = [
  [/^(cups?|c\.?)$/i, 'imp', 'ml', 240], [/^(?:(?:tablespoons?|tbsps?|tbs)\.?)$/i, 'imp', 'ml', 15], [/^T$/, 'imp', 'ml', 15],
  [/^(?:(?:teaspoons?|tsps?)\.?)$/i, 'imp', 'ml', 5], [/^t$/, 'imp', 'ml', 5], [/^(pints?|pt\.?)$/i, 'imp', 'ml', 473], [/^(quarts?|qt\.?)$/i, 'imp', 'ml', 946],
  [/^(oz\.?|ounces?)$/i, 'imp', 'g', 28.35], [/^(lbs?\.?|pounds?)$/i, 'imp', 'g', 453.6],
  [/^(ml|millilitres?|milliliters?)$/i, 'met', 'ml', 1], [/^(l|litres?|liters?)$/i, 'met', 'ml', 1000],
  [/^(g|grams?|gr\.?)$/i, 'met', 'g', 1], [/^(kg|kilograms?|kilos?)$/i, 'met', 'g', 1000],
];
const HAS_METRIC = /[\d½⅓⅔¼¾⅛]\s*(ml|mL|millilit|g\b|grams?|kg|l\b|litre|liter)|°c|ºc|˚c/i;
const HAS_IMPERIAL = /[\d½⅓⅔¼¾⅛]\s*(cups?|tbsp|tablespoon|tsp|teaspoon|oz|ounce|lbs?\b|pound)|°f|ºf|˚f/i;

// Read the amount(s) at the start of the line: "1/3 cup plus 2 TBSP", "2-3 cups", "1 ½ lb".
function readAmount(line) {
  const l = line.replace(/\([^)]*\)/g, ' ');
  const QTY = '((?:\\d+\\s+)?(?:\\d+\\/\\d+|\\d+(?:\\.\\d+)?)?\\s*[½⅓⅔¼¾⅛]?)';
  const re = new RegExp(`^[\\s.,]*(?:plus\\s+|and\\s+|\\+\\s*)?${QTY}\\s*(?:(-|–|to)\\s*${QTY})?\\s*(fl\\.?\\s*oz\\.?|fluid ounces?|[A-Za-z.]+)\\b`);
  let rest = l, lo = 0, hi = 0, sys = null, kind = null, ok = false;
  for (let guard = 0; guard < 3; guard++) {
    const m = rest.match(re);
    if (!m || !m[1].trim()) break;
    let unit, u = m[4];
    if (/^fl/i.test(u)) unit = [null, 'imp', 'ml', 29.57];
    else unit = UNITS.find(x => x[0].test(u));
    if (!unit) break;
    if ((sys && sys !== unit[1]) || (kind && kind !== unit[2])) break;
    let a = num(m[1]);
    if (!a) break;
    let b = m[3] && m[3].trim() ? num(m[3]) : a;
    // "1-1/2 cups" is one and a half, not a range from 1 down to 1/2
    if (b < 1 && b < a && Number.isInteger(a)) { a = a + b; b = a; }
    // "1 - 8 oz package" / "2 - 14.5 oz cans" = a count of packages of that size, not a range
    else if (m[2] && m[2] !== 'to' && Number.isInteger(a) && a <= 4 && b >= 4 * a && /^(oz|ounce|fl|fluid|ml|millil|g\b|gram)/i.test(u)) { a = a * b; b = a; }
    lo += a * unit[3]; hi += b * unit[3];
    sys = unit[1]; kind = unit[2]; ok = true;
    rest = rest.slice(m[0].length);
  }
  return ok ? { lo, hi, sys, kind } : null;
}

const roundG = g => g < 10 ? Math.round(g * 2) / 2 : g < 500 ? Math.round(g / 5) * 5 : Math.round(g / 10) * 10;
const roundMl = ml => ml < 15 ? Math.round(ml * 2) / 2 : ml < 250 ? Math.round(ml / 5) * 5 : Math.round(ml / 10) * 10;
const metricText = (v, kind) => {
  if (kind === 'g') return v >= 1000 ? `${Math.round(v / 100) / 10} kg` : `${roundG(v)} g`;
  return v >= 1000 ? `${Math.round(v / 100) / 10} L` : `${roundMl(v)} mL`;
};
const FRAC = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
function nice(x, step) { // whole number plus a kitchen fraction
  let w = Math.floor(x), f = x - w;
  const best = FRAC.reduce((p, c) => Math.abs(c[0] - f) < Math.abs(p[0] - f) ? c : p);
  if (best[0] === 1) { w += 1; return `${w}`; }
  return w ? `${w}${best[1] ? ' ' + best[1] : ''}` : (best[1] || `${Math.round(x * 100) / 100}`);
}
const imperialText = (v, kind) => {
  if (kind === 'g') {
    const oz = v / 28.35;
    return oz >= 16 ? `${Math.round(v / 453.6 * 10) / 10} lb` : `${oz < 2 ? Math.round(oz * 4) / 4 : Math.round(oz * 2) / 2} oz`;
  }
  if (v < 15) return `${nice(v / 5)} tsp`;
  if (v < 60) return `${nice(v / 15)} tbsp`;
  const c = nice(v / 240);
  return `${c} cup${v / 240 > 1.1 ? 's' : ''}`;
};

function convertIngredient(line) {
  if (!line || line.includes('≈')) return null;
  if (HAS_METRIC.test(line) && HAS_IMPERIAL.test(line)) return null; // already gives both
  const a = readAmount(line);
  if (!a) return null;
  let text;
  if (a.sys === 'imp') {
    if (a.kind === 'ml') {
      const pc = perCupFor(line);
      const conv = v => pc ? metricText(v * pc / 240, 'g') : metricText(v, 'ml');
      text = a.lo === a.hi ? conv(a.lo) : `${conv(a.lo).split(' ')[0]}–${conv(a.hi)}`;
    } else text = a.lo === a.hi ? metricText(a.lo, 'g') : `${metricText(a.lo, 'g').split(' ')[0]}–${metricText(a.hi, 'g')}`;
  } else {
    text = a.lo === a.hi ? imperialText(a.lo, a.kind) : `${imperialText(a.lo, a.kind)}–${imperialText(a.hi, a.kind)}`;
  }
  return `${line.trim()} (≈ ${text})`;
}

// Steps: 350°F -> 350°F (175°C); 200°C -> 200°C (400°F). Skips temperatures that already give both.
const fToC = f => { const c = (f - 32) * 5 / 9; return c < 100 ? Math.round(c) : Math.round(c / 5) * 5; };
const cToF = c => { const f = c * 9 / 5 + 32; return f >= 250 ? Math.round(f / 25) * 25 : Math.round(f); };
function convertStep(text) {
  if (!text || text.includes('≈')) return null;
  const DEG = '\\s*(?:°|º|˚|degrees?)?\\s*';
  const re = new RegExp(`(\\d{2,3})(?:\\s*(?:-|–|to)\\s*(\\d{2,3}))?${DEG}(F|C|Fahrenheit|Celsius)\\b`, 'g');
  let changed = false;
  const out = text.replace(re, (m, a, b, unit, offset, whole) => {
    const after = whole.slice(offset + m.length, offset + m.length + 22);
    const isF = /^f/i.test(unit);
    // Already followed by the other unit, e.g. "350ºF (180ºC)" or "400°F/200°C"
    const R = '^\\s*[(/]?\\s*\\d{2,3}(\\s*[-–]\\s*\\d{2,3})?\\s*(°|º|˚|degrees)?\\s*';
    if (new RegExp(R + (isF ? 'c\\b' : 'f\\b'), 'i').test(after)) return m;
    // Preceded by the other unit, e.g. "200°C (400°F)" - the second half
    const before = whole.slice(Math.max(0, offset - 14), offset);
    if (/[(/]\s*$/.test(before) && (isF ? /\d\s*(°|º|˚|degrees)?\s*c\s*[(/]\s*$/i : /\d\s*(°|º|˚|degrees)?\s*f\s*[(/]\s*$/i).test(before)) return m;
    const conv = isF ? fToC : cToF;
    const sym = isF ? '°C' : '°F';
    changed = true;
    return `${m} (≈ ${conv(Number(a))}${b ? '–' + conv(Number(b)) : ''}${sym})`;
  });
  return changed ? out : null;
}

// ---- Apply to this recipe ----
const it = $json;
const w = { ...it.work };
const STRIP = /\s*\(≈ [^)]*\)/g;
const redo = !!it.plan.changed; // ingredients were edited: take off the old conversions and work them out again
let ingN = 0, stepN = 0;
w.recipeIngredient = (w.recipeIngredient || []).map(ing => {
  const freeText = ing.disableAmount !== false || (!ing.unit && !ing.food && !Number(ing.quantity));
  if (!freeText) return ing; // lines Mealie has split into amount / unit / food are left alone
  const current = String(ing.note || ing.originalText || ing.display || '');
  const before = redo ? current.replace(STRIP, '') : current;
  const after = convertIngredient(before) || before;
  if (after === current) return ing;
  ingN++;
  return { ...ing, note: after };
});
w.recipeInstructions = (w.recipeInstructions || []).map(st => {
  const current = st.text || '';
  const before = redo ? current.replace(STRIP, '') : current;
  const after = convertStep(before) || before;
  if (after === current) return st;
  stepN++;
  return { ...st, text: after };
});
const fields = new Set(it.fields);
if (ingN) fields.add('recipeIngredient');
if (stepN) fields.add('recipeInstructions');
return { json: { ...it, work: w, fields: [...fields], changes: [...it.changes, ingN || stepN ? `conversions: ${ingN} ingredient line(s), ${stepN} step(s)` : 'no conversions needed'] } };
