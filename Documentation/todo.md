# To do

Work that is known and not done yet. Remove an item once it is finished.

## Check after the 2026-12-08 deploy

These need a signed-in browser. The public endpoints were already checked.

- [ ] Open the admin pages, and bulk disable a test reward code.
- [ ] Claim a reward code.
- [ ] Run a small import. It should move forward within a minute or two.

## Watch diary

- [ ] On the live site: log an episode, and start and finish a show, on the live site.
- [ ] "Suggested for you" does not read the watch diary, so a logged but unrated title can still be suggested.

## Top 100

- [ ] On the live site: open both lists, mark and unmark a title, and download a share card.
- [ ] Add screenshots to the "Working through the Top 100" guide.

## Notifications

- [ ] Run `node --test tests/rls_tests/stopped_show_rls.test.js` (it creates and removes two test accounts).
- [ ] The morning after: check that notifications arrived and that `[NOTIFY]` errors are not in `wrangler tail`.
- [ ] Phone and browser push, and an email summary: decided against for now. Push would need notice to users 30 days ahead.

## Redesign (branch `redesign/hallmark`)

The style is written down in [design.md](../design.md). Navigation, home, movie, show, season, episode and person, Movies, Shows, People, search, collections, My Services, watchlists, follows, Releases Radar, profile, ratings and activity pages, sign-in and sign-up, settings, edit profile, both share cards, the activity feed, admin and footer pages, notifications, observe lists and requests, Find people, import, adult and 404 are done.

- [ ] Review the redone pages.
- [ ] The published release post still has emoji and dashes. It is database content: edit it on /updates.
- [ ] Clear the copy findings left by the design check.
- [ ] Finish review of the redesign (Hallmark `references/gates.md`, section 6).
- [ ] Run the frontend tests (`npm test` in `Frontend/`) in CI.
- [ ] The ratings page sorts only the ratings loaded so far (100 at a time), so "Highest rating" is not the highest of all until everything is loaded.

## Fixes

Details of the security items are in [security/security.md](security/security.md), under "Other threats".

- [ ] Stop one large import from making everyone else wait, and limit the jobs one user can queue.
- [ ] Answer 400, not 500, to malformed input.
- [ ] Dates on title, season, episode and person pages can show one day early west of UTC: a date-only value is read as UTC midnight.
- [ ] Stop admins from granting an upgrade to their own account.
- [ ] "Where to watch" starts on the first country in the list (Andorra) for visitors with no region set. Pick a better default.
- [ ] After 2026-12-09 02:30 UTC, check that the first account purge ran (`cron.job_run_details`), then mark it fixed in security.md.
- [ ] Remove the photos nobody uses from the `avatars` bucket (Supabase dashboard, Storage).
- [ ] Alert if a closed account is still there after 30 days: the purge has one day of margin.
- [ ] Delete account with a real Google account, up to the last button: signing in again must come back to `/settings/delete-account` (Supabase → Authentication → URL configuration).
- [ ] Check that "Secure password change" is on in the Supabase auth settings (see security.md).
- [ ] Profile statistics read at most 1000 ratings, so they are wrong beyond that.
- [ ] The profile banner and a poster used as avatar ignore the "Blur NSFW posters" setting.
- [ ] A missing file under `/assets/` answers 200 with `index.html` and may be cached for 4 hours. The app now reloads itself, but a real 404 would be better.
- [ ] The title share card is downloaded at three times its size, which may be too large a canvas for iPhones. Check on a device.

## Clean-up

- [ ] Apply the clean code and testing rules to the rest of the frontend. `npm test` in `Frontend/` covers only the newer logic, and lint still reports errors.
