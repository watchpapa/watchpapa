# Clean code principles in this codebase

This page lists the clean code principles that the newer Worker modules follow, and points at the code that shows each one. For every principle it also says **what enforces it** (a tool or a review) and **where the code falls short**, because a principle that is only claimed is not worth much. The modules in question are `worker/src/time`, `insights`, `referral` and `calendar`, the routes `insights.js` and `referral.js`, and their tests. The older Worker code is outside this page on purpose; see [Code style](contributing.md#code-style) for why.

Line numbers are as of 2026-12-01, after the review fixes and the CI change (code files: commit `b377cbc`). If a line no longer matches, search for the identifier in the link text. How to work with these rules day to day is in the [contributing guide](contributing.md).

## At a glance

| # | Principle | Enforced by |
|---|---|---|
| 1 | [Meaningful names](#1-meaningful-names) | ESLint for the spelling style (`camelcase`), a review for the meaning |
| 2 | [No magic numbers](#2-no-magic-numbers) | ESLint (`no-magic-numbers`, as a warning) |
| 3 | [Small functions with one job](#3-small-functions-with-one-job) | ESLint (`max-lines-per-function`, `complexity`) |
| 4 | [Comments say why, not what](#4-comments-say-why-not-what) | A review only |
| 5 | [Layers with one job each](#5-layers-with-one-job-each) | A review; the tests prove it |
| 6 | [Dependencies are passed in](#6-dependencies-are-passed-in) | A review; the tests would be impossible without it |
| 7 | [Pure functions, no hidden input](#7-pure-functions-no-hidden-input) | CI runs the tests in four timezones |
| 8 | [One error policy](#8-one-error-policy) | The tests (a contract comment above each `describe`) |
| 9 | [No duplication](#9-no-duplication) | jscpd (copy-paste detector) |
| 10 | [Tests as a specification](#10-tests-as-a-specification) | A review; mutation checks by hand |
| 11 | [Automated style and hygiene](#11-automated-style-and-hygiene) | Prettier, ESLint, jscpd, Husky, commitlint, CI |
| 12 | [Small, safe steps](#12-small-safe-steps) | commitlint checks the format; the discipline is a review |
| 13 | [What I decided against](#13-what-i-decided-against) | Not applicable |

## 1. Meaningful names

A name says what a thing is, and carries its unit or role when that is not obvious.

- [`dayBeforeTheFirst` (dates.js:16)](../worker/src/time/dates.js#L16) names the `0` that makes `new Date(year, month, 0)` give the last day of a month.
- [`millisecondsPerDay` (dates.js:83)](../worker/src/time/dates.js#L83) carries its unit.
- [`startDateStr` (dates.js:72)](../worker/src/time/dates.js#L72) and `endDateStr` name roles, not order (`dateStr1`, `dateStr2`).
- [`isStillAlive` (streaks.js:32)](../worker/src/insights/streaks.js#L32) is a boolean that reads as a question.

**Enforced by:** ESLint `camelcase` ([eslint.config.js:48](../worker/eslint.config.js#L48)) checks the spelling. Whether a name is a good one is a review.
**Falls short:** error messages in `dates.js` are generic ("Invalid date string") and do not name the parameter, while `ics.js` messages do ("dateStr must be a valid YYYY-MM-DD string").

## 2. No magic numbers

A number that means something gets a name.

- [`monthsInYear` (dates.js:43)](../worker/src/time/dates.js#L43)
- [`millisecondsPerDay` (dates.js:83)](../worker/src/time/dates.js#L83)
- [`MIN_CODE_LENGTH` (referral/service.js:12)](../worker/src/referral/service.js#L12) and `MAX_CODE_LENGTH`
- [`BAD_REQUEST` (routes/referral.js:4)](../worker/src/routes/referral.js#L4), `NOT_FOUND` and `CONFLICT`
- [`MAX_LINE_OCTETS` (ics.js:44)](../worker/src/calendar/ics.js#L44), the 75-octet limit of the ICS format
- [`LINE_END` (ics.js:5)](../worker/src/calendar/ics.js#L5), the CRLF that ends every line of an ICS file
- [`MIN_YEAR` (dates.js:24)](../worker/src/time/dates.js#L24), the first year the date core supports

**Enforced by:** ESLint `no-magic-numbers` ([eslint.config.js:42](../worker/eslint.config.js#L42)), as a warning. It allows -1, 0, 1 and 2.
**Falls short:** the rule is a warning, not an error, and it covers only the files on the whitelist. A review found two gaps in `ics.js` on 2026-11-30 and both are closed: the `"\r\n"` that ends output lines was written out six times and is now [`LINE_END` (ics.js:5)](../worker/src/calendar/ics.js#L5), and the `- 1` in [`MAX_LINE_OCTETS - 1` (ics.js:61)](../worker/src/calendar/ics.js#L61) has a comment (principle 4). The `"\r\n"` in the escaping code stays a literal on purpose: there it is a line break in the input text, not the end of an output line, and a comment says so.

## 3. Small functions with one job

- [`parseDateStr` (dates.js:3)](../worker/src/time/dates.js#L3) and [`daysInMonth` (dates.js:15)](../worker/src/time/dates.js#L15) were extracted so that `isValidDateStr` reads as a list of checks.
- [`isVisibleToOthers` (insights/service.js:24)](../worker/src/insights/service.js#L24) holds the whole visibility rule in one line, so the rule has a name and one place.
- The referral route was split into a route, a service and a repository (see principle 5).

**Enforced by:** ESLint `max-lines-per-function` (30 lines, [eslint.config.js:37](../worker/eslint.config.js#L37)) and `complexity` (8, [eslint.config.js:36](../worker/eslint.config.js#L36)), both as warnings. The lint run currently has 0 warnings.
**Falls short:** [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) validates its input and counts streaks in one function. It stays under the lint limit, so I left it.

## 4. Comments say why, not what

- [`daysInMonth` (dates.js:7-14)](../worker/src/time/dates.js#L7-L14) explains the day-0 trick, which a reader would not guess.
- [`::text` (insights/repo.js:10)](../worker/src/insights/repo.js#L10) says why a `DATE` is cast to text: the driver would turn it into a `Date` object that can shift the day.
- [`soft-deleted` (insights/repo.js:20)](../worker/src/insights/repo.js#L20) says why a profile with `deleted_at` counts as not existing.
- [`Deliberately stricter` (insights/service.js:21-23)](../worker/src/insights/service.js#L21-L23) records a decision that differs from an older rule.
- [`two requests of one user` (referral/service.js:37-38)](../worker/src/referral/service.js#L37-L38) explains why the insert, and not the check before it, is where the database lets one request through.
- [`A continuation line` (ics.js:59-60)](../worker/src/calendar/ics.js#L59-L60) explains the `- 1`: the leading space of a continuation line counts towards the 75 octets.
- [`"en-CA" is chosen` (dates.js:115-116)](../worker/src/time/dates.js#L115-L116) says the locale is there because it formats as `YYYY-MM-DD` with Latin digits.
- [`No comparison function` (streaks.js:11-13)](../worker/src/insights/streaks.js#L11-L13) says why `.sort()` is enough: `YYYY-MM-DD` text sorts like the dates.

**Enforced by:** a review only. No tool can tell a useful comment from a useless one.
**Falls short:** a review found those last three places without a comment on 2026-11-30, and they got one on 2026-12-01. That shows the limit of a review-only rule: nothing finds the next missing comment except a reader.

## 5. Layers with one job each

A route turns a request into a call and an answer into a response. A service holds the rules. A repository holds the SQL. None of them knows the others' details.

| | Route (HTTP) | Service (rules) | Repository (SQL) |
|---|---|---|---|
| Streaks | [`createInsightsRoutes` (routes/insights.js:16)](../worker/src/routes/insights.js#L16) | [`getStreaksForViewer` (insights/service.js:31)](../worker/src/insights/service.js#L31) | [`createInsightsRepo` (insights/repo.js:39)](../worker/src/insights/repo.js#L39) |
| Referral | [`createReferralRoutes` (routes/referral.js:18)](../worker/src/routes/referral.js#L18) | [`useReferralCode` (referral/service.js:20)](../worker/src/referral/service.js#L20) | [`createReferralRepo` (referral/repo.js:30)](../worker/src/referral/repo.js#L30) |

The service answers with a name such as `OUTCOME.ALREADY_USED` ([referral/service.js:4](../worker/src/referral/service.js#L4)) and never with a status code. The route owns the status codes in [`REFUSALS` (routes/referral.js:9)](../worker/src/routes/referral.js#L9).

**Enforced by:** a review. The tests prove it: the route tests ([insightsRoutes.test.js](../worker/test/insightsRoutes.test.js), [referralRoutes.test.js](../worker/test/referralRoutes.test.js)) need no database, the service tests ([insightsService.test.js](../worker/test/insightsService.test.js), [referralService.test.js](../worker/test/referralService.test.js)) need no HTTP, and only the repository tests ([worker/test/db](../worker/test/db)) need Postgres.
**Falls short:** many of the older routes in `worker/src/routes` still mix all three jobs in one handler. The referral route was one of them.

## 6. Dependencies are passed in

Code that touches the outside world (login, database, clock) receives it as an argument, so a test can pass a fake.

- [`createInsightsRoutes` (routes/insights.js:16)](../worker/src/routes/insights.js#L16) takes `{ auth, loadStreaks }`.
- [`createReferralRoutes` (routes/referral.js:18)](../worker/src/routes/referral.js#L18) takes `{ auth, rateLimit, audit, useCode }`.
- [`getStreaks` (insights/service.js:10)](../worker/src/insights/service.js#L10) takes `{ repo, now, userId }`. The clock is a parameter.
- The one place that connects the real parts is the glue: [`loadStreaksFromDatabase` (insights/loadStreaks.js:7)](../worker/src/insights/loadStreaks.js#L7) and [`useReferralCodeFromDatabase` (referral/useCode.js:9)](../worker/src/referral/useCode.js#L9).

**Enforced by:** a review. Without this the route and service tests could not run without a database.
**Falls short:** the glue and the mounting in [`index.js`](../worker/src/index.js) are the parts that no fake can test. The glue is tested end to end against a throwaway database in [glue.test.js](../worker/test/db/glue.test.js). The mounting is only checked by hand.

## 7. Pure functions, no hidden input

A function that gets everything through its arguments gives the same result everywhere.

- [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) takes `today` as an argument and never reads the clock.
- [`todayInZone` (dates.js:101)](../worker/src/time/dates.js#L101) takes `now` and the timezone as arguments.

**Enforced by:** CI. The [`timezone` matrix (ci.yml:29)](../.github/workflows/ci.yml#L29) runs every unit test in UTC, Europe/Berlin, Pacific/Auckland and America/Los_Angeles. A hidden dependency on the machine's timezone would fail there.
**Falls short:** `daysInMonth` uses `new Date(year, month, 0)`, which is built in the machine's local time. It gives the right count in every zone the CI tries, but it is the one spot where the date code is not purely UTC.

## 8. One error policy

Invalid input throws a `RangeError`. A denial is one answer. An error from the database is not caught where it cannot be handled.

- [`RangeError` (dates.js:57)](../worker/src/time/dates.js#L57) for every invalid date in the date core, and [streaks.js:5](../worker/src/insights/streaks.js#L5) for invalid input to `computeStreaks`.
- The same in the calendar code: a `uid` with a line break ([ics.js:81](../worker/src/calendar/ics.js#L81)) and an invalid `now`, also for a calendar without events ([`assertValidNow` (ics.js:30)](../worker/src/calendar/ics.js#L30)), throw. Both were gaps the review of 2026-11-30 found.
- [`notFound` (routes/insights.js:10)](../worker/src/routes/insights.js#L10) is the single answer for an invalid id, a private profile, a block and an unknown profile, so nobody can tell them apart.
- A failing repository is not caught in the services or the routes; the global handler answers 500. Two tests pin this: [`does not catch an error` (insightsRoutes.test.js:122)](../worker/test/insightsRoutes.test.js#L122) and [`does not catch an error` (referralService.test.js:180)](../worker/test/referralService.test.js#L180).
- Where a safe fallback is right (an unknown timezone, a stored date the date core cannot read), the service decides it, not the date code: [`storedDates` (insights/service.js:13-17)](../worker/src/insights/service.js#L13-L17).

**Enforced by:** the tests. Each module states its error behaviour in a contract comment above its tests.
**Falls short:** the date core supports the years 1900 to 9999 ([`MIN_YEAR` (dates.js:24)](../worker/src/time/dates.js#L24)). Until 2026-12-01 it silently gave a wrong answer for the years 0000 to 0099 instead of throwing (`addDays("0050-01-01", 1)` returned `"1950-01-02"`, because `Date.UTC` reads those years as 1900 to 1999). It now rejects them. That check made the streak endpoint depend on the data: `watch_log` has no `CHECK` on `watched_at`, so an odd row would have turned into a 500, and the service now leaves such a row out. What is still open: the *result* of `addDays` is not range-checked, so `addDays("1900-01-01", -1)` returns `"1899-12-31"`, a date that `isValidDateStr` then rejects.

## 9. No duplication

- [`notFound` (routes/insights.js:10)](../worker/src/routes/insights.js#L10) is one function for five different "no" cases, so they can never differ.
- [`REFUSALS` (routes/referral.js:9)](../worker/src/routes/referral.js#L9) is a table from outcome to status and message, instead of four `if ... return c.json(...)` lines.

**Enforced by:** jscpd ([worker/.jscpd.json](../worker/.jscpd.json)), which runs on every push in CI. It currently finds 0 clones.
**Falls short:** [`TEXT_ESCAPES` (ics.js:7)](../worker/src/calendar/ics.js#L7) and the regular expression in `escapeText` ([ics.js:20](../worker/src/calendar/ics.js#L20)) list the same characters twice. In the E2E test the streak assertion is written out twice ([streak.e2e.test.js:224](../worker/test/e2e/streak.e2e.test.js#L224) and [:247](../worker/test/e2e/streak.e2e.test.js#L247)). jscpd does not flag either, because they are below its threshold.

## 10. Tests as a specification

- A comment above each `describe` states what the function promises, before the tests: [streaks.test.js:5](../worker/test/streaks.test.js#L5), [insightsRoutes.test.js:4](../worker/test/insightsRoutes.test.js#L4), [referralService.test.js:4](../worker/test/referralService.test.js#L4).
- Each test is one Given / When / Then, with a table (`it.each`) for similar inputs.
- Fake repositories are plain objects: [`makeFakeRepo` (insightsService.test.js:23)](../worker/test/insightsService.test.js#L23) and [`makeFakeRepo` (referralService.test.js:22)](../worker/test/referralService.test.js#L22).
- Coverage is a floor, not a goal. To see whether a test would notice a wrong result, break the code on purpose and check that a test fails.

**Enforced by:** a review, and mutation checks that I run by hand for each layer.
**Falls short:** the mutation checks are not automated, so nothing stops a weak test from being added later. The fake `sql` in the referral route tests recognises a statement by a fragment of its text ([`STATEMENTS` (referralRoutes.test.js:45)](../worker/test/referralRoutes.test.js#L45)), so the SQL text and the fake have to change together.

## 11. Automated style and hygiene

| Tool | Where it is configured | What it does |
|---|---|---|
| Prettier | [worker/.prettierrc](../worker/.prettierrc) | formatting |
| ESLint | [worker/eslint.config.js](../worker/eslint.config.js) | real mistakes as errors, smells (complexity, long functions, magic numbers) as warnings |
| jscpd | [worker/.jscpd.json](../worker/.jscpd.json) | copy-paste detection |
| Husky | [pre-commit](../worker/.husky/pre-commit), [commit-msg](../worker/.husky/commit-msg) | runs the checks on staged files, the related tests and commitlint before a commit |
| commitlint | [worker/commitlint.config.js](../worker/commitlint.config.js) | Conventional Commits |
| GitHub Actions | [ci.yml](../.github/workflows/ci.yml) | format, lint, jscpd and the unit tests in four timezones, and a second job with the database tests, on every push |

**Falls short:** the tools cover a whitelist, not the whole Worker: [`ignores` (eslint.config.js:9)](../worker/eslint.config.js#L9) and [.prettierignore](../worker/.prettierignore) leave the older code alone on purpose, because reformatting it would bury the history. CI runs the database tests in a second job (added 2026-12-01), but not the E2E tests, so those depend on someone running them. I could not run the new job on GitHub from here; it was checked by running the same command on Node 22, the version CI uses.

## 12. Small, safe steps

A refactoring changes structure and never behaviour. The proof is that the tests do not change and stay green. The referral route shows it in the history (`git show <hash>`):

1. `b4a4ea0` pins today's behaviour with 11 characterization tests, before any change.
2. `2f3806f` moves the SQL into a repository.
3. `a74f1d9` moves the rules into a service.
4. `cb37321` makes the route a factory with its dependencies passed in.
5. `9d33724` changes the tests so they pass fakes in instead of mocking modules. No assertion changed.
6. `8874709` mounts the factory in `index.js`.

A behaviour change is kept apart from these steps. The race fix has a failing test first (`a42e210`) and the fix after it (`310cefd`).

The review of 2026-11-30 was applied the same way, one finding per commit. Behaviour changes have their tests written and run red first. Those unit tests are committed together with the fix, because the pre-commit hook runs the related tests and blocks a red commit, so the red run is shown in the terminal, not in the history:

- `e3d8f63` rejects years before 1900, and `0aa2bfd` makes the streak service leave out stored dates the date core cannot read.
- `657fcbe` rejects a line break in an event `uid`, and `be03c85` checks `now` also for a calendar without events.
- `4742189` stops the Vite server when the E2E start fails (checked with a probe, a test is not possible there).
- `77f7d3d` names `LINE_END` (a refactoring: no test changed), and `a2c637c`, `17df74c` and `b377cbc` add the missing "why" comments.

For each fix a hand-run mutation check showed that a test fails when the fix is broken. One mutant survived at first because my own test data matched it by accident (a `uid` that began with `x` matched a `[x]` pattern); I changed the data.

**Enforced by:** commitlint checks that the message has the form `type(scope): subject`. Whether a commit really changes only one thing is a review.
**Falls short:** nothing proves that a refactoring commit leaves behaviour alone except the tests. Where the tests are thin, a refactoring is only as safe as they are.

## 13. What I decided against

A principle is easier to trust when you can see where it was weighed against something else.

- **Catching `23505` in the referral service** (the database's "unique violation" error). It would have put a Postgres error code into the rules. The insert in [`insertReferral` (referral/repo.js:19)](../worker/src/referral/repo.js#L19) uses `ON CONFLICT (referred_id) DO NOTHING` and answers true or false instead (`310cefd`).
- **Changing `delete_account()` so that a deleted account's data goes away.** It would have been a bigger and riskier change. The repository treats a soft-deleted profile as not existing instead ([insights/repo.js:20](../worker/src/insights/repo.js#L20)).
- **The calendar feed** (migration 050, endpoints, a picks screen). Cut for time. What exists is `ics.js` and its tests, with no caller. The same is true of `addDays`, which no production code calls. This is code written before it was needed, and I say so rather than hide it.
- **A rule that streaks only count from launch day.** Planned in the notes, not built.
