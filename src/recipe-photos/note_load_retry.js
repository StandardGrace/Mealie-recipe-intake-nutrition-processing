// Pass on what Mealie sent for this recipe, and keep count of failed loads in a row.
const r = $json;
const ok = !!(r && r.slug);
const streak = ok ? 0 : ($('Failures in a row (retry)').first().json.streak || 0) + 1;
return { json: { ...r, _streak: streak } };
