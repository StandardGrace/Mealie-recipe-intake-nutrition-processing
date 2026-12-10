// Every recipe from the loop above, in the same order as the list (the count of failures in a row is dropped).
return $input.all().map(i => { const { _streak, ...j } = i.json; return { json: j }; });
