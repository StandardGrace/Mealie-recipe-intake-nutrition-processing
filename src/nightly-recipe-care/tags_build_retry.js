// Second try for the tags, right away, without thinking (thinking sometimes runs out of room on long recipes).
const it = $json; // what "Read tags" passed on (including why the first try failed)
const b = $('Build tag request').first().json;
return { json: { ...it, body: { ...b.body, think: false, options: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 3000 } } } };
