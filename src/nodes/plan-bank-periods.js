// The latest 12 of the planned months, for the monthly bank summaries.
return $('Plan extraction').all().slice(-12).map((i) => ({ json: { key: i.json.key, from: i.json.from, to: i.json.to } }));
