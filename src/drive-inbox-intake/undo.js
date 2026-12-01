// Delete the recipes that were made from this file, since not all of them could be saved.
const c = $json;
return c.recipes.length ? c.recipes.map(r => ({ json: { slug: r.slug } })) : [{ json: { nothing: true } }];
