// One item per recipe, so each one can be loaded in full.
return ($('Get all recipes').first().json.items || []).map(r => ({ json: { slug: r.slug } }));
