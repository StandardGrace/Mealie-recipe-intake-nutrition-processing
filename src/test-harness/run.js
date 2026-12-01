// Tiny n8n Code-node emulator: run(file, inputItems, nodeOutputs)
const fs = require('fs');
module.exports = function run(file, input, nodes = {}) {
  const code = fs.readFileSync(file, 'utf8');
  const wrap = arr => ({ first: () => arr[0], all: () => arr, item: arr[0] });
  const $ = name => { if (!(name in nodes)) throw new Error('no node ' + name); return wrap(nodes[name].map(j => ({ json: j }))); };
  const items = input.map(j => ({ json: j }));
  const $input = { first: () => items[0], all: () => items, item: items[0] };
  const f = new Function('$', '$input', '$json', code);
  let out = f($, $input, items[0] && items[0].json);
  if (!Array.isArray(out)) out = [out];
  return out.map(o => o.json);
};
