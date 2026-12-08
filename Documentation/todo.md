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

The style is written down in [design.md](../design.md). Navigation, home, movie, show, season, episode and person, Movies, Shows, People, search, collections, My Services, watchlists, follows, Releases Radar, profile, ratings and activity pages, sign-in and sign-up, settings, edit profile, both share cards, the activity feed, admin and footer pages are done.

- [ ] Review the redone pages, then apply the same layout rules to the remaining ones (notifications, observe lists and requests, Find people, import, adult, 404).
- [ ] The published release post still has emoji and dashes. It is database content: edit it on /updates.
- [ ] Clear the copy findings left by the design check on pages not redone yet.
- [ ] Finish review of the redesign (Hallmark `references/gates.md`, section 6).
- [ ] Before shipping: update the user guides where they describe the old layout, including retaking the screenshots of the watchlist, calendar, profile, settings and share windows.
- [ ] Run the frontend tests (`npm test` in `Frontend/`) in CI.
- [ ] The ratings page sorts only the ratings loaded so far (100 at a time), so "Highest rating" is not the highest of all until everything is loaded.

## Fixes

Details of the security items are in [security/security.md](security/security.md), under "Other threats".

- [ ] Stop one large import from making everyone else wait, and limit the jobs one user can queue.
- [ ] Answer 400, not 500, to malformed input.
- [ ] Dates on title, season, episode and person pages can show one day early west of UTC: a date-only value is read as UTC midnight.
- [ ] Stop admins from granting an upgrade to their own account.
- [ ] "Where to watch" starts on the first country in the list (Andorra) for visitors with no region set. Pick a better default.
- [ ] Apply migration 050 to the live database (before pushing the new privacy text). Its first run erases the accounts already closed. A few days later, check `cron.job_run_details`.
- [ ] After 050: remove the photos nobody uses from the `avatars` bucket (Supabase dashboard, Storage).
- [ ] Alert if a closed account is still there after 30 days: the purge has one day of margin.
- [ ] After the push: publish the v2.1 post from [releases.md](releases.md) on /updates. It announces the privacy policy change.
- [ ] Profile statistics read at most 1000 ratings, so they are wrong beyond that.
- [ ] The profile banner and a poster used as avatar ignore the "Blur NSFW posters" setting.
- [ ] The title share card is downloaded at three times its size, which may be too large a canvas for iPhones. Check on a device.

## Clean-up

- [ ] Apply the clean code and testing rules to the rest of the frontend. `npm test` in `Frontend/` covers only the newer logic, and lint still reports errors.
