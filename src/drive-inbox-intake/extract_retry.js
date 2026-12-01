// The first try (with thinking) failed: try once more right away without thinking.
const first = $('Build extraction request').first().json;
return { json: { ...first, firstError: $json.error || 'unknown', body: { ...first.body, think: false,
  options: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, num_ctx: first.body.options.num_ctx, num_predict: 4096 } } } };
