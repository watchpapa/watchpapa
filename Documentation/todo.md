# To do

Work that is known and not done yet. Remove an item once it is finished.

## Check after the 2026-12-08 deploy

These need a signed-in browser. The public endpoints were already checked.

- [ ] Sign in.
- [ ] Open the admin pages, and bulk disable a test reward code.
- [ ] Claim a reward code.
- [ ] Run a small import. It should move forward within a minute or two.
- [ ] Open a movie page and a show page.

## Redesign (branch `redesign/hallmark`)

The style is written down in [design.md](../design.md). Navigation, home, movie, show, season, episode and person, Movies, Shows, People, search, collections, My Services, watchlists, follows, Releases Radar, profile and ratings pages and the title share card are done.

- [ ] Review the core pages, then apply the same layout rules to the remaining pages (auth, settings, edit profile, activity feed, admin, static pages).
- [ ] Redraw the profile and recap share cards in the new style.
- [ ] Clear the copy findings left by the design check (dashes, dot separators and spaced capitals on pages not redone yet).
- [ ] Finish review of the redesign (Hallmark `references/gates.md`, section 6).
- [ ] Before shipping: add the release note and update the user guides where they describe the old layout, including retaking the screenshots of the watchlist, calendar and profile pages.
- [ ] Run the frontend tests (`npm test` in `Frontend/`) in CI.
- [ ] The ratings page sorts only the ratings loaded so far (20 at a time), so "Highest rating" is not the highest of all until everything is loaded.

## Fixes

Details are in [security/security.md](security/security.md), under "Other threats".

- [ ] Stop one large import from making everyone else wait, and limit the jobs one user can queue.
- [ ] Answer 400, not 500, to malformed input.
- [ ] Dates on title, season, episode and person pages can show one day early west of UTC: a date-only value is read as UTC midnight.
- [ ] Stop admins from granting an upgrade to their own account.
- [ ] "Where to watch" starts on the first country in the list (Andorra) for visitors with no region set. Pick a better default.

## Clean-up

- [ ] Apply the clean code and testing rules to the frontend. It has no test runner, so set one up first.
