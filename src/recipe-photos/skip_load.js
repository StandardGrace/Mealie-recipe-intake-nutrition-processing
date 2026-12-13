// Mealie didn't answer 5 loads in a row: don't send this one (it would only wait for a timeout).
return { json: { error: 'not loaded: Mealie stopped answering (5 loads in a row failed)', slug_not_loaded: $json.slug } };
