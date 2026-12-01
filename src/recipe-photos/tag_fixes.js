// Recipes that already have a photo but no photo tag: tag them by where the photo most likely came from.
// Imported from a website (Mealie grabs the site's photo) -> Photo: Online. Anything else -> Photo: Ours.
const tags = $('Get tag list').first().json.items || [];
const online = tags.find(t => /^photo:\s*online$/i.test(t.name));
const ours = tags.find(t => /^photo:\s*ours$/i.test(t.name));
const fixes = [];
for (const r of ($('Get all recipes').first().json.items || [])) {
  if (!r.image) continue;
  if ((r.tags || []).some(t => /^photo:/i.test(t.name))) continue;
  const url = String(r.orgURL || '');
  const fromWeb = /^https?:\/\//i.test(url) && !/google\.com|googleusercontent\.com/i.test(url);
  const tag = fromWeb ? online : ours;
  if (!tag) continue;
  fixes.push({ slug: r.slug, name: r.name, tag: tag.name,
    payload: { tags: [...(r.tags || []).map(t => ({ id: t.id, name: t.name, slug: t.slug })), { id: tag.id, name: tag.name, slug: tag.slug }] } });
}
return fixes.length ? fixes.map(f => ({ json: f })) : [{ json: { none: true } }];
