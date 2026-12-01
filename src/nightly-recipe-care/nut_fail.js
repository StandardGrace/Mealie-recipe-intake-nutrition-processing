// Nutrition couldn't be worked out this time. Everything else still gets saved; nutrition is tried again tomorrow night.
const b = $('Build AI request').first().json;
const it = b.it;
// (only if the second try was for THIS recipe - n8n keeps the last recipe's data in nodes that didn't run this time)
let first = ''; try { const rb = $('Build AI request (retry)').first().json; if (rb.slug === b.slug && $json.slug === b.slug && $json.error) first = rb.firstError || ''; } catch (e) {}
const second = $json.error || $json.reason || b.reason || 'unknown';
const why = String(first && first !== second ? `first try: ${first}; second try: ${second}` : second).replace(/ - will try again tomorrow night$/, '');
return { json: { ...it, pending: [...it.pending, 'nutrition'], warnings: [...it.warnings, `Nutrition not done (${why}) - will try again tomorrow night`] } };
