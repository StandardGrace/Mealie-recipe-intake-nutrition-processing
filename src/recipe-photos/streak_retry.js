// Before loading the next recipe: how many loads in a row have failed?
// After 5 in a row, Mealie isn't answering, so the rest are skipped instead of each waiting for a timeout.
const MAX_IN_A_ROW = 5;
let streak = 0;
try { streak = $('Note reload result').last().json._streak || 0; } catch (e) { /* first recipe: nothing loaded yet */ }
return { json: { slug: $json.slug, streak, keepGoing: streak < MAX_IN_A_ROW } };
