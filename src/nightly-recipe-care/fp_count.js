// How many existing recipes got their fingerprint saved (one at a time, so Mealie isn't flooded).
const rs = $input.all().map(i => i.json);
const ok = rs.filter(r => r && r.slug && !r.error).length;
const failed = rs.length - ok;
return { json: { ok, failed } };
