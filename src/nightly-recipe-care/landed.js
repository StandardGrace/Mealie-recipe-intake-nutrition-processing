// Mealie didn't answer the save in time - but it may have finished it anyway. Sending the save again while
// the first one is still running can duplicate the ingredient list, so check first.
const mark = $('Prepare save').first().json.payload.extras.nightly_save;
const r = $json;
if (r && r.slug && r.extras && r.extras.nightly_save === mark) return { json: { landed: true } };
if (!r || r.error || !r.slug) return { json: { landed: false, error: 'Mealie was too slow to answer, even when checking afterwards - nothing sent again, so it will be tried tomorrow night' } };
return { json: { landed: false, tryAgain: true } };
