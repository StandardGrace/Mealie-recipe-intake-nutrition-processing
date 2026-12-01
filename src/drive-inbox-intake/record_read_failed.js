const d = $json;
return { json: { status: 'failed', file: d.docName, reason: d.failures.map(x => `${x.recipe}: ${x.reason}`).join(' | '), inbox: 'left in the Inbox - tried again tomorrow night' } };
