// Recipes Mealie didn't send (busy or timed out) get a second, slower try.
const asked = $('Need photos').all().map(i => i.json.slug).filter(Boolean);
const got = $input.all().map(i => i.json);
const failed = asked.filter((slug, i) => !(got[i] && got[i].slug));
return failed.length ? failed.map(slug => ({ json: { slug, retry: true } })) : [{ json: { none: true } }];
