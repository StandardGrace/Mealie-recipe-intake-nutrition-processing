// One item per recipe to create.
const doc = $('Prepare recipes').first().json;
return doc.payloads.map((payload, index) => ({ json: { fileId: doc.fileId, docName: doc.docName, multi: doc.multi, index, payload } }));
