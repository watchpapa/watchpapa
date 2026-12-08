# Clean code principles in this codebase

This page lists the clean code principles that the newer Worker modules follow, and points at the code that shows each one. For every principle it also says **what enforces it** (a tool or a review) and **where the code falls short**, because a principle that is only claimed is not worth much. The modules in question are `worker/src/time`, `insights`, `referral` and `calendar`, the routes `insights.js` and `referral.js`, and their tests. Older Worker code is being brought up to the same rules module by module (started 2026-12-08); see [Code style](contributing.md#code-style) for what is covered.

Line numbers are as of 2026-12-01 (code files: commit `b377cbc`), updated on 2026-12-08 where the clean-up of the older code moved them. If a line no longer matches, search for the identifier in the link text. How to work with these rules day to day is in the [contributing guide](contributing.md).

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
| 13 | [Appropriate data types](#13-appropriate-data-types) | A review |
| 14 | [The principle of least astonishment](#14-the-principle-of-least-astonishment) | The tests (contract comments) and a review |
| 15 | [YAGNI](#15-yagni) | A review |
| 16 | [Modularity, cohesion and coupling](#16-modularity-cohesion-and-coupling) | A review; the imports show it |
| 17 | [Interfaces and encapsulation](#17-interfaces-and-encapsulation) | ES modules (what is not exported cannot be used); a review |
| 18 | [Composition over inheritance](#18-composition-over-inheritance) | A review |
| 19 | [What I decided against](#19-what-i-decided-against) | Not applicable |

### The course's terms, and where to find them

| Term | Principle |
|---|---|
| Good identifier names | [1](#1-meaningful-names) |
| Good functions: size, arguments, return values | [3](#3-small-functions-with-one-job) |
| Appropriate use of data types | [13](#13-appropriate-data-types) |
| Error handling and exceptions | [8](#8-one-error-policy) |
| Single Responsibility Principle | [3](#3-small-functions-with-one-job), [5](#5-layers-with-one-job-each) |
| Principle of Least Astonishment | [14](#14-the-principle-of-least-astonishment) |
| YAGNI | [15](#15-yagni) |
| Modularity, cohesion and coupling | [16](#16-modularity-cohesion-and-coupling) |
| Interfaces, encapsulation and information hiding | [17](#17-interfaces-and-encapsulation) |
| Inheritance and composition | [18](#18-composition-over-inheritance) |
| Refactoring in small steps, bad smells | [12](#12-small-safe-steps), [19](#19-what-i-decided-against) |
| Testable code: pure functions, dependency injection | [6](#6-dependencies-are-passed-in), [7](#7-pure-functions-no-hidden-input) |

Some of these were not planned as principles. They were already in the code, and a name for them makes them easier to find.

## 1. Meaningful names

A name says what a thing is, and carries its unit or role when that is not obvious.

- [`dayBeforeTheFirst` (dates.js:25)](../worker/src/time/dates.js#L25) names the `0` that makes `new Date(year, month, 0)` give the last day of a month.
- [`millisecondsPerDay` (dates.js:85)](../worker/src/time/dates.js#L85) carries its unit.
- [`startDateStr` (dates.js:80)](../worker/src/time/dates.js#L80) and `endDateStr` name roles, not order (`dateStr1`, `dateStr2`).
- [`isStillAlive` (streaks.js:32)](../worker/src/insights/streaks.js#L32) is a boolean that reads as a question.

**Enforced by:** ESLint `camelcase` ([eslint.config.js:90](../worker/eslint.config.js#L90)) checks the spelling. Whether a name is a good one is a review.
**Falls short:** error messages in `dates.js` are generic ("Invalid date string") and do not name the parameter, while `ics.js` messages do ("dateStr must be a valid YYYY-MM-DD string").

## 2. No magic numbers

A number that means something gets a name.

- [`monthsInYear` (dates.js:52)](../worker/src/time/dates.js#L52)
- [`millisecondsPerDay` (dates.js:85)](../worker/src/time/dates.js#L85)
- [`MIN_CODE_LENGTH` (referral/service.js:12)](../worker/src/referral/service.js#L12) and `MAX_CODE_LENGTH`
- [`BAD_REQUEST` (httpStatus.js:2)](../worker/src/httpStatus.js#L2) and the other status codes, shared by the routes and middlewares
- [`MAX_LINE_OCTETS` (ics.js:44)](../worker/src/calendar/ics.js#L44), the 75-octet limit of the ICS format
- [`LINE_END` (ics.js:5)](../worker/src/calendar/ics.js#L5), the CRLF that ends every line of an ICS file
- [`MIN_YEAR` (dates.js:33)](../worker/src/time/dates.js#L33), the first year the date core supports

**Enforced by:** ESLint `no-magic-numbers` ([eslint.config.js:84](../worker/eslint.config.js#L84)), as a warning. It allows -1, 0, 1 and 2.
**Falls short:** the rule is a warning, not an error, and it covers only the files on the whitelist. A review found two gaps in `ics.js` on 2026-11-30 and both are closed: the `"\r\n"` that ends output lines was written out six times and is now [`LINE_END` (ics.js:5)](../worker/src/calendar/ics.js#L5), and the `- 1` in [`MAX_LINE_OCTETS - 1` (ics.js:61)](../worker/src/calendar/ics.js#L61) has a comment (principle 4). The `"\r\n"` in the escaping code stays a literal on purpose: there it is a line break in the input text, not the end of an output line, and a comment says so.

## 3. Small functions with one job

- [`parseDateStr` (dates.js:3)](../worker/src/time/dates.js#L3) and [`daysInMonth` (dates.js:24)](../worker/src/time/dates.js#L24) were extracted so that `isValidDateStr` reads as a list of checks.
- [`isVisibleToOthers` (insights/service.js:24)](../worker/src/insights/service.js#L24) holds the whole visibility rule in one line, so the rule has a name and one place.
- The referral route was split into a route, a service and a repository (see principle 5).
- Arguments: a function with several inputs of a similar kind takes one object, so the call site names each one. [`getStreaksForViewer` (insights/service.js:31)](../worker/src/insights/service.js#L31) takes `{ repo, now, viewerId, profileId }`, so the two ids cannot be swapped by position. A function with two plain inputs stays positional: [`computeStreaks(dates, today)` (streaks.js:3)](../worker/src/insights/streaks.js#L3).
- Return values: an answer is a plain object or a boolean, never a mix. [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) returns, at [`lastWatchedOn: null` (streaks.js:17)](../worker/src/insights/streaks.js#L17), the same shape for "no logs" (zeros and `lastWatchedOn: null`) as for a streak, so the caller needs no special case. [`insertReferral` (referral/repo.js:19)](../worker/src/referral/repo.js#L19) returns `true` or `false`.

**Enforced by:** ESLint `max-lines-per-function` (30 lines, [eslint.config.js:79](../worker/eslint.config.js#L79)) and `complexity` (8, [eslint.config.js:78](../worker/eslint.config.js#L78)), both as warnings. On 2026-12-08 the lint run has 3 warnings, all in [`tmdb/client.js`](../worker/src/tmdb/client.js): `buildUrl` and `tmdbFetch` take four arguments, which every caller depends on, and the defaults of `tmdbFetch` count towards its complexity. They are known and left.
**Falls short:** [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) validates its input and counts streaks in one function. It stays under the lint limit, so I left it.

## 4. Comments say why, not what

- [`daysInMonth` (dates.js:16-23)](../worker/src/time/dates.js#L16-L23) explains the day-0 trick, which a reader would not guess.
- [`::text` (insights/repo.js:10)](../worker/src/insights/repo.js#L10) says why a `DATE` is cast to text: the driver would turn it into a `Date` object that can shift the day.
- [`soft-deleted` (insights/repo.js:20)](../worker/src/insights/repo.js#L20) says why a profile with `deleted_at` counts as not existing.
- [`Deliberately stricter` (insights/service.js:21-23)](../worker/src/insights/service.js#L21-L23) records a decision that differs from an older rule.
- [`two requests of one user` (referral/service.js:36-37)](../worker/src/referral/service.js#L36-L37) explains why the insert, and not the check before it, is where the database lets one request through.
- [`A continuation line` (ics.js:59-60)](../worker/src/calendar/ics.js#L59-L60) explains the `- 1`: the leading space of a continuation line counts towards the 75 octets.
- [`"en-CA" is chosen` (dates.js:121-122)](../worker/src/time/dates.js#L121-L122) says the locale is there because it formats as `YYYY-MM-DD` with Latin digits.
- [`No comparison function` (streaks.js:11-13)](../worker/src/insights/streaks.js#L11-L13) says why `.sort()` is enough: `YYYY-MM-DD` text sorts like the dates.

**Enforced by:** a review only. No tool can tell a useful comment from a useless one.
**Falls short:** a review found those last three places without a comment on 2026-11-30, and they got one on 2026-12-01. That shows the limit of a review-only rule: nothing finds the next missing comment except a reader.

## 5. Layers with one job each

A route turns a request into a call and an answer into a response. A service holds the rules. A repository holds the SQL. None of them knows the others' details.

| | Route (HTTP) | Service (rules) | Repository (SQL) |
|---|---|---|---|
| Streaks | [`createInsightsRoutes` (routes/insights.js:15)](../worker/src/routes/insights.js#L15) | [`getStreaksForViewer` (insights/service.js:31)](../worker/src/insights/service.js#L31) | [`createInsightsRepo` (insights/repo.js:39)](../worker/src/insights/repo.js#L39) |
| Referral | [`createReferralRoutes` (routes/referral.js:15)](../worker/src/routes/referral.js#L15) | [`useReferralCode` (referral/service.js:19)](../worker/src/referral/service.js#L19) | [`createReferralRepo` (referral/repo.js:30)](../worker/src/referral/repo.js#L30) |

The service answers with a name such as `OUTCOME.ALREADY_USED` ([referral/service.js:4](../worker/src/referral/service.js#L4)) and never with a status code. The route owns the status codes in [`REFUSALS` (routes/referral.js:6)](../worker/src/routes/referral.js#L6).

**Enforced by:** a review. The tests prove it: the route tests ([insightsRoutes.test.js](../worker/test/insightsRoutes.test.js), [referralRoutes.test.js](../worker/test/referralRoutes.test.js)) need no database, the service tests ([insightsService.test.js](../worker/test/insightsService.test.js), [referralService.test.js](../worker/test/referralService.test.js)) need no HTTP, and only the repository tests ([worker/test/db](../worker/test/db)) need Postgres.
**Falls short:** many of the older routes in `worker/src/routes` still mix all three jobs in one handler. The referral route was one of them.

## 6. Dependencies are passed in

Code that touches the outside world (login, database, clock) receives it as an argument, so a test can pass a fake.

- [`createInsightsRoutes` (routes/insights.js:15)](../worker/src/routes/insights.js#L15) takes `{ auth, loadStreaks }`.
- [`createReferralRoutes` (routes/referral.js:15)](../worker/src/routes/referral.js#L15) takes `{ auth, rateLimit, audit, useCode }`.
- [`getStreaks` (insights/service.js:10)](../worker/src/insights/service.js#L10) takes `{ repo, now, userId }`. The clock is a parameter.
- The one place that connects the real parts is the glue: [`loadStreaksFromDatabase` (insights/loadStreaks.js:7)](../worker/src/insights/loadStreaks.js#L7) and [`useReferralCodeFromDatabase` (referral/useCode.js:9)](../worker/src/referral/useCode.js#L9).

**Enforced by:** a review. Without this the route and service tests could not run without a database.
**Falls short:** the glue and the mounting in [`index.js`](../worker/src/index.js) are the parts that no fake can test. The glue is tested end to end against a throwaway database in [glue.test.js](../worker/test/db/glue.test.js). The mounting is only checked by hand.

## 7. Pure functions, no hidden input

A function that gets everything through its arguments gives the same result everywhere.

- [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) takes `today` as an argument and never reads the clock.
- [`todayInZone` (dates.js:107)](../worker/src/time/dates.js#L107) takes `now` and the timezone as arguments.

**Enforced by:** CI. The [`timezone` matrix (ci.yml:29)](../.github/workflows/ci.yml#L29) runs every unit test in UTC, Europe/Berlin, Pacific/Auckland and America/Los_Angeles. A hidden dependency on the machine's timezone would fail there.
**Falls short:** `daysInMonth` uses `new Date(year, month, 0)`, which is built in the machine's local time. It gives the right count in every zone the CI tries, but it is the one spot where the date code is not purely UTC.

## 8. One error policy

Invalid input throws a `RangeError`. A denial is one answer. An error from the database is not caught where it cannot be handled.

- [`RangeError` (dates.js:66)](../worker/src/time/dates.js#L66) for every invalid date in the date core, and [streaks.js:5](../worker/src/insights/streaks.js#L5) for invalid input to `computeStreaks`.
- The same in the calendar code: a `uid` with a line break ([ics.js:81](../worker/src/calendar/ics.js#L81)) and an invalid `now`, also for a calendar without events ([`assertValidNow` (ics.js:30)](../worker/src/calendar/ics.js#L30)), throw. Both were gaps the review of 2026-11-30 found.
- [`notFound` (routes/insights.js:9)](../worker/src/routes/insights.js#L9) is the single answer for an invalid id, a private profile, a block and an unknown profile, so nobody can tell them apart.
- A failing repository is not caught in the services or the routes; the global handler answers 500. Two tests pin this: [`does not catch an error` (insightsRoutes.test.js:122)](../worker/test/insightsRoutes.test.js#L122) and [`does not catch an error` (referralService.test.js:180)](../worker/test/referralService.test.js#L180).
- Where a safe fallback is right (an unknown timezone, a stored date the date core cannot read), the service decides it, not the date code: [`storedDates` (insights/service.js:13-17)](../worker/src/insights/service.js#L13-L17).

**Enforced by:** the tests. Each module states its error behaviour in a contract comment above its tests.
**Falls short:** the date core supports the years 1900 to 9999 ([`MIN_YEAR` (dates.js:33)](../worker/src/time/dates.js#L33)). Until 2026-12-01 it silently gave a wrong answer for the years 0000 to 0099 instead of throwing (`addDays("0050-01-01", 1)` returned `"1950-01-02"`, because `Date.UTC` reads those years as 1900 to 1999). It now rejects them. That check made the streak endpoint depend on the data: `watch_log` has no `CHECK` on `watched_at`, so an odd row would have turned into a 500, and the service now leaves such a row out. What is still open: the *result* of `addDays` is not range-checked, so `addDays("1900-01-01", -1)` returns `"1899-12-31"`, a date that `isValidDateStr` then rejects.

## 9. No duplication

- [`notFound` (routes/insights.js:9)](../worker/src/routes/insights.js#L9) is one function for five different "no" cases, so they can never differ.
- [`REFUSALS` (routes/referral.js:6)](../worker/src/routes/referral.js#L6) is a table from outcome to status and message, instead of four `if ... return c.json(...)` lines.
- [`utcTimeOf` (dates.js:11)](../worker/src/time/dates.js#L11) turns a date string into a UTC time once. `addDays` and `daysBetween` had the same two steps three times, with the same `month - 1` trap each time.
- [`partOf` (dates.js:126)](../worker/src/time/dates.js#L126) finds one part of a formatted date; `todayInZone` had three identical lines.
- [`insertUser` (fixtures.js:7)](../worker/test/db/helpers/fixtures.js#L7) and [`openConnection` (database.js:46)](../worker/test/db/helpers/database.js#L46) replace a "create a user" helper that was written in five database test files, and the Worker's connection settings that were written in three places.

**Enforced by:** jscpd ([worker/.jscpd.json](../worker/.jscpd.json)), which runs on every push in CI. On 2026-12-08 it finds 13 clones, 1.55% of the lines and below the 3% threshold: the lines that close the database connection (`audit.js`, `cron.js`, `monitors.js`), and the imports and route wiring (middleware, then a handler) that several route files repeat. They are short and left.
**Falls short:** [`TEXT_ESCAPES` (ics.js:7)](../worker/src/calendar/ics.js#L7) and the regular expression in `escapeText` ([ics.js:20](../worker/src/calendar/ics.js#L20)) list the same characters twice. In the E2E test the streak assertion is written out twice ([streak.e2e.test.js:224](../worker/test/e2e/streak.e2e.test.js#L224) and [:247](../worker/test/e2e/streak.e2e.test.js#L247)). jscpd does not flag either, because they are below its threshold. The same was true of the three repeats that the self-review of 2026-12-01 found (above): jscpd found 0 clones both before and after, so a person had to find them.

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

My own review of the code written after 28 October (2026-12-01) went the same way, each finding its own commit with the tests unchanged: `51685cc` extracts `utcTimeOf`, `ddea6ba` extracts `partOf`, `ed7da09` explains `isValidTimeZone`, `3ff4e15` removes a stale comment, an unreachable `?? ""` and a redundant regex flag in the referral code, and `3b8d629` shares one `insertUser` and one `openConnection` between the database tests. One finding I left alone on purpose (see principle 19).

For each fix a hand-run mutation check showed that a test fails when the fix is broken. One mutant survived at first because my own test data matched it by accident (a `uid` that began with `x` matched a `[x]` pattern); I changed the data.

**Enforced by:** commitlint checks that the message has the form `type(scope): subject`. Whether a commit really changes only one thing is a review.
**Falls short:** nothing proves that a refactoring commit leaves behaviour alone except the tests. Where the tests are thin, a refactoring is only as safe as they are.

## 13. Appropriate data types

Use the type that fits what the value is, and keep the facts the type cannot say in one place.

- A calendar date is the text `YYYY-MM-DD`, not a `Date`. A `Date` carries a time and a timezone; a day does not. [`::text` (insights/repo.js:10)](../worker/src/insights/repo.js#L10) casts the database `DATE` to text so the driver cannot turn it into a `Date` at the server's midnight, and [`computeStreaks` (streaks.js:3)](../worker/src/insights/streaks.js#L3) works on text and compares it with `<=` ([streaks.js:14](../worker/src/insights/streaks.js#L14)).
- An outcome is a name from a frozen object, not a loose string: [`OUTCOME` (referral/service.js:4)](../worker/src/referral/service.js#L4). The spelling lives in one place, and the route's `REFUSALS` table is keyed by it.
- A number with a unit says so in its name: [`millisecondsPerDay` (dates.js:85)](../worker/src/time/dates.js#L85).
- "Not allowed" and "does not exist" are the same `null` on purpose (principle 14).

**Enforced by:** a review.
**Falls short:** this is the *primitive obsession* smell. A date is a plain string, and nothing in its type says that it has been checked, so [`isValidDateStr` (dates.js:37)](../worker/src/time/dates.js#L37) is called again at every edge (`computeStreaks`, `addDays`, `daysBetween`, the service). The other choice, a small `CalendarDate` class, would have to be created and unwrapped at the database and JSON edges, where the value is text anyway. I took the repeated check over the extra type.

## 14. The principle of least astonishment

A function does what its name and its neighbours lead a reader to expect.

- A predicate answers `true` or `false` and does not throw ([`isValidDateStr` (dates.js:37)](../worker/src/time/dates.js#L37), [`isValidTimeZone` (dates.js:92)](../worker/src/time/dates.js#L92)). A function that transforms a value throws a `RangeError` for bad input ([`addDays` (dates.js:64)](../worker/src/time/dates.js#L64), [`daysBetween` (dates.js:80)](../worker/src/time/dates.js#L80)). A caller can tell which is which from the name.
- [`notFound` (routes/insights.js:9)](../worker/src/routes/insights.js#L9) gives the same answer for five different reasons, so the route never tells a caller something they should not know.
- Having no logs is a normal answer, not an error: zeros and `lastWatchedOn: null` ([streaks.js:17](../worker/src/insights/streaks.js#L17)).
- A bad `now` throws also when there is nothing to write ([`assertValidNow` (ics.js:30)](../worker/src/calendar/ics.js#L30)). Before the review of 2026-11-30, `serializeCalendar([], "garbage")` stayed quiet and threw as soon as the calendar had one event, which is the kind of surprise this principle is about.

**Enforced by:** the tests, which state each module's promises in a contract comment, and a review.
**Falls short:** `addDays("1900-01-01", -1)` returns `"1899-12-31"`, a date that `isValidDateStr` then rejects, so the result of one function is not always accepted by the next. And a denial is a `null` that the caller has to remember to handle ([`getStreaksForViewer` (insights/service.js:31)](../worker/src/insights/service.js#L31)); it is explained in a comment, but an exception would be louder.

## 15. YAGNI

Do not build what nothing needs yet.

- No `compareDates` helper: `YYYY-MM-DD` text already compares correctly with `<=`, so a wrapper would add nothing ([streaks.js:14](../worker/src/insights/streaks.js#L14)).
- The calendar feed was cut for time (details in principle 19), and so was a rule that streaks count only from launch day.
- No class, no plugin point and no configuration for the streak code: it has one caller.

**Enforced by:** a review.
**Falls short, and this is the clearest case in the codebase:** [`addDays` (dates.js:64)](../worker/src/time/dates.js#L64) and all of [`ics.js`](../worker/src/calendar/ics.js) (119 lines, 73 tests) have no caller in `src`. They were written for the calendar feed before anything needed them, and then the feed was cut. That is what YAGNI warns against. They stay, tested, and they cost upkeep: the review of 2026-11-30 spent fixes on them (a `uid` with a line break, an unchecked `now`). Deleting them would be the consistent move.

## 16. Modularity, cohesion and coupling

Each module has one topic, and the dependencies run in one direction.

- The folders are topics: `time/` (calendar dates and timezones), `insights/` (streaks), `referral/`, `calendar/` (ICS text). [`time/dates.js`](../worker/src/time/dates.js) is cohesive: every function is about calendar dates or timezones, and none reads the clock, the database or a request (`now` is passed in).
- Dependencies go one way and have no cycle: the date core imports nothing of ours; streaks ([`../time/dates.js` (streaks.js:1)](../worker/src/insights/streaks.js#L1)) and the ICS code ([`../time/dates.js` (ics.js:1)](../worker/src/calendar/ics.js#L1)) import it; the service imports the date core and streaks ([`../time/dates.js` (insights/service.js:1)](../worker/src/insights/service.js#L1), [`./streaks.js` (insights/service.js:2)](../worker/src/insights/service.js#L2)).
- The database is imported in two files only: [`../db.js` (loadStreaks.js:1)](../worker/src/insights/loadStreaks.js#L1) and [`../db.js` (useCode.js:1)](../worker/src/referral/useCode.js#L1). The two routes import Hono and nothing about SQL ([routes/insights.js:1](../worker/src/routes/insights.js#L1), [routes/referral.js:1-3](../worker/src/routes/referral.js#L1-L3)), and the services import no HTTP and no SQL.

**Enforced by:** a review. No tool checks the direction of imports here.
**Falls short:** the two glue functions take the whole Hono context `c` ([loadStreaks.js:7](../worker/src/insights/loadStreaks.js#L7), [useCode.js:9](../worker/src/referral/useCode.js#L9)) only to call `withSql`, so they are tied to Hono. The referral route also knows the service's outcome names (`OUTCOME`), which is a one-way dependency I accepted: the route has to turn each name into a status.

## 17. Interfaces and encapsulation

A module shows what a caller needs and hides how it works.

- Each repository exports one factory, [`createInsightsRepo` (insights/repo.js:39)](../worker/src/insights/repo.js#L39) and [`createReferralRepo` (referral/repo.js:30)](../worker/src/referral/repo.js#L30), and keeps its SQL functions private. The service sees three or four named questions and cannot tell that they use `sql`.
- The repository speaks the service's language: `insertReferral` answers `true` or `false`, and the Postgres error code `23505` never leaves the repository (principle 19).
- The service answers with a name and the route owns the status codes (principle 5), so a caller of the service knows nothing about HTTP.
- In the date core the helpers [`parseDateStr` (dates.js:3)](../worker/src/time/dates.js#L3) and [`daysInMonth` (dates.js:24)](../worker/src/time/dates.js#L24), and the constant `MIN_YEAR`, are not exported. A caller cannot come to depend on the day-0 trick.
- The date core exports five functions, and that is all the streak code needs.

**Enforced by:** the language: in an ES module, what is not exported cannot be imported. The rest is a review.
**Falls short:** [`escapeText` (ics.js:16)](../worker/src/calendar/ics.js#L16), `formatDate`, `formatTimestampUtc`, `foldLine` and `serializeEvent` are exported only so that the tests can reach them; [`serializeCalendar` (ics.js:97)](../worker/src/calendar/ics.js#L97) is the one function a caller would use. `DEFAULT_TIME_ZONE` ([service.js:4](../worker/src/insights/service.js#L4)) is exported for the same reason. The interface is wider than it needs to be.

## 18. Composition over inheritance

Build behaviour by putting parts together, not by extending a base class.

- There is no `class` and no `extends` in `time`, `insights`, `referral`, `calendar` or the two routes (checked with a search).
- Parts are passed in: [`createInsightsRoutes` (routes/insights.js:15)](../worker/src/routes/insights.js#L15), [`createReferralRoutes` (routes/referral.js:15)](../worker/src/routes/referral.js#L15) and [`getStreaks` (insights/service.js:10)](../worker/src/insights/service.js#L10) take their collaborators as arguments, and the real parts are chosen in one place, `index.js`: [`createReferralRoutes` (index.js:52)](../worker/src/index.js#L52) and [`createInsightsRoutes` (index.js:62)](../worker/src/index.js#L62).
- For the calendar events the choice was a plain shape instead of a hierarchy. An episode and a movie are both `{ uid, date, summary }` ([`episode` in ics.test.js:269](../worker/test/ics.test.js#L269), [`serializeEvent` (ics.js:71)](../worker/src/calendar/ics.js#L71)). They differ in their data, not in what they do, so subclasses would only add classes.

**Enforced by:** a review.
**Falls short:** this decision was never hard. No feature here needed polymorphism, and the code that would have built the events from TMDB data was cut, so the choice is easy to defend and was not tested by a real case.

## 19. What I decided against

A principle is easier to trust when you can see where it was weighed against something else.

- **Catching `23505` in the referral service** (the database's "unique violation" error). It would have put a Postgres error code into the rules. The insert in [`insertReferral` (referral/repo.js:19)](../worker/src/referral/repo.js#L19) uses `ON CONFLICT (referred_id) DO NOTHING` and answers true or false instead (`310cefd`).
- **Changing `delete_account()` so that a deleted account's data goes away.** It would have been a bigger and riskier change. The repository treats a soft-deleted profile as not existing instead ([insights/repo.js:20](../worker/src/insights/repo.js#L20)).
- **The calendar feed** (migration 050, endpoints, a picks screen). Cut for time. What exists is `ics.js` and its tests, with no caller. The same is true of `addDays`, which no production code calls. This is code written before it was needed, and I say so rather than hide it.
- **A rule that streaks only count from launch day.** Planned in the notes, not built.
- **Rejecting a future date on `UPDATE` of `watch_log` (migration 049).** The trigger that rejects a date later than today runs on `INSERT` only, and a signed-in user is allowed to `UPDATE` `watched_at` of their own rows (checked read-only on the live project), so a row can be moved into the future afterwards. It does not change a streak, because `computeStreaks` ignores days after today, and the app only inserts and deletes rows. I left it as it is and say so. Closing it would be `BEFORE INSERT OR UPDATE OF watched_at` with a failing database test first.
