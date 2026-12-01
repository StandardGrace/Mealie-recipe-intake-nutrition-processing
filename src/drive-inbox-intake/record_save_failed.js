const c = $('Check saves').first().json;
return { json: { status: 'failed', file: c.docName, reason: c.problems.join(' | '), inbox: 'left in the Inbox - tried again tomorrow night' + (c.recipes.length ? ` (the ${c.recipes.length} recipe(s) that were made were deleted again)` : '') } };
