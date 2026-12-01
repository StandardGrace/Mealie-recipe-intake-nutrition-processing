// One item per food to look up (each food only once). Always at least one item, so the run keeps going.
// Lines the AI marked as negligible are only looked up when they're not obviously trivial (salt, water, spices...).
const NEGLIGIBLE = /\b(pepper|peppercorns?|cloves?|seasoning|spices?|herbs?|mustard|bou?ill?on|bullion|matcha|chil(?:i|e|ie)s?|jalape[nñ]os?|cumin|paprika|oregano|basil|thyme|rosemary|sage|parsley|cilantro|dill|cinnamon|nutmeg|allspice|ginger|turmeric|curry powder|garlic powder|onion powder|red pepper flakes|cayenne|vanilla|food colou?ring|extract|zest)\b/i;
const TRIVIAL = /\b(water|ice|salt|cooking spray|spray|for greasing|greasing|baking soda|baking powder|cream of tartar|yeast|gelatin|wafer paper|rice paper|toothpicks?|skewers?|foil|parchment)\b|to taste|as needed/i;
const codes = [...new Set($json.picks
  .filter(p => p.food_code > 0 && p.grams > 0 && !(p.skip && (NEGLIGIBLE.test(p.text) || TRIVIAL.test(p.text))))
  .map(p => p.food_code))];
return (codes.length ? codes : [0]).map((food_code, i) => ({ json: i === 0 ? { food_code, ai: $json } : { food_code } }));
