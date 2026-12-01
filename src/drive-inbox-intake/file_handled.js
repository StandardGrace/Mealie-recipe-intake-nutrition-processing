// What happened to the file in the Inbox.
const moveErr = $('Move file').first().json.error;
let file;
if (!moveErr) file = 'moved to Mealie Imported';
else if (!$json.error) file = 'could not be moved, so it was renamed "✓ Imported – ..." in the Inbox';
else file = 'could not be moved or renamed - it stays in the Inbox, but will not be imported again; you can remove it';
return { json: { file } };
