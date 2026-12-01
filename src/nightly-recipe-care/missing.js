// Foods the database didn't answer for (busy or timed out) get a second, slower try.
const asked = $('Foods to look up').all().map(i => i.json.food_code).filter(c => c > 0);
const got = new Set($input.all().map(i => i.json).filter(n => n && n.food_code && n.nutrient_name_id).map(n => n.food_code));
const missing = asked.filter(c => !got.has(c));
return (missing.length ? missing : [0]).map(food_code => ({ json: { food_code } }));
