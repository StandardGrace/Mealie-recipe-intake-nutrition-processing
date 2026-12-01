// Did Health Canada send the food list? (one item, so the run doesn't repeat for every food)
return { json: { ok: $('Get CNF foods').all().some(i => i.json && i.json.food_code) } };
