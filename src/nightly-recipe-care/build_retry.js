// Second try for the nutrition AI, right away, in the other mode (without thinking -> with thinking, or the reverse).
const b = $('Build AI request').first().json;
const think = !b.body.think;
return { json: { ...b, retry: true, firstError: $json.error || '', body: { ...b.body, think,
  options: think ? { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 6144 }
                 : { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, num_ctx: 8192, num_predict: 3000 } } } };
