// Which country "Where to watch" shows. `chosen` are the viewer's countries and
// `available` the ones that have the title.

const eitherOf = new Intl.ListFormat("en", { type: "disjunction" });

function chosenWithTitle(chosen, available) {
  return chosen.filter((code) => available.includes(code));
}

// The pick is checked each time: the settings can arrive after the title, and a country
// picked before then must not stay on screen.
export function shownRegion(picked, chosen, available) {
  const own = chosenWithTitle(chosen, available);
  const choices = own.length > 0 ? own : available;
  return choices.includes(picked) ? picked : (choices[0] ?? null);
}

export function soleRegionNote(chosen, available, nameOf) {
  const own = chosenWithTitle(chosen, available);
  if (own.length !== 1) return null;

  const missing = chosen.filter((code) => code !== own[0]).map(nameOf);
  const without = missing.length > 0 ? ` Not available in ${eitherOf.format(missing)}.` : "";
  return `Showing ${nameOf(own[0])}.${without}`;
}
