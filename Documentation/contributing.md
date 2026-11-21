# Developer guide

For someone who joins the project and has to be productive without being onboarded: how to run things, how we work, what the tools check, and what a good change looks like. The README says outside contributions are not accepted without permission; this guide is for people who have been invited.

For what the system does and where things are, read [CONTEXT.md](../CONTEXT.md) (routes, schema, conventions) and the [README](../README.md). This guide is about **how we work**.

## 1. Day one

You need Node.js 22.

```bash
git clone https://github.com/watchpapa/watchpapa.git
cd watchpapa
(cd worker && npm install) && (cd Frontend && npm install)
```

Installing in `worker/` also installs the git hooks (see section 4). Then check that everything is green:

```bash
cd worker
npm test                 # unit tests (Vitest), a few seconds
npm run format:check     # Prettier
npm run lint             # ESLint
npm run dup              # copy-paste detector
```

End-to-end tests drive a real browser. Once, install the browser: `cd Frontend && npx playwright install chromium`. Then `cd worker && npm run test:e2e` (or `npm run test:e2e` from the repo root).

To run the app locally, follow the Quick start in the README.

## 2. Where tests live

| What                                                           | Where                   | Run with                                       |
| -------------------------------------------------------------- | ----------------------- | ---------------------------------------------- |
| Unit tests of the Worker                                       | `worker/test/*.test.js` | `cd worker && npm test`                        |
| End-to-end tests (browser, network faked)                      | `worker/test/e2e/`      | `cd worker && npm run test:e2e`                |
| Database trigger tests (a throwaway Postgres in Docker, no real data) | `worker/test/db/` | `cd worker && npm run test:db`, needs Docker running |
| Database policy tests (live database, rolled back) | `tests/rls_tests/` | `npm run test:rls` from the root, needs `.env` |
| Other root suites (unit, backup, smoke)                        | `tests/`                | see the README, "Running the tests"            |

A test file next to the code it covers is named after the module: `worker/src/time/dates.js` is tested in `worker/test/dates.test.js`.

## 3. How we work

- **One change, one commit.** A commit does one thing and its message says why, not only what.
- **Tests first where the behaviour is new.** Write the test, see it fail for the right reason (not because of a typo or a broken setup), then write the code. In the history this shows as a `test(...)` commit followed by a `feat(...)` commit.
- **Refactor in small steps.** Pick one smell (duplicated code, a magic number, a name that says nothing), make sure the tests are green, change only that, run the tests again, commit as `refactor(...)`. A refactor commit never changes behaviour. If you find a bug on the way, fix it in its own commit with a failing test first.
- **Pure functions where you can.** Code that touches the outside world (database, network, the clock) is passed in as an argument, so it can be tested with a fake. The date code never reads the clock: `now` is a parameter.

## 4. Commits and what the hooks check

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, for example `refactor(time): extract daysInMonth to explain the Date trick`. Common types: `feat`, `fix`, `test`, `refactor`, `chore`, `ci`, `docs`, `style`. Only the first line has a length limit.

On every commit, git hooks (Husky) run:

1. **ESLint** and the **Prettier check** on the staged JavaScript files,
2. **the unit tests related to those files** (Vitest looks at what imports what),
3. **commitlint** on the message.

If a hook fails, the commit does not happen: fix the problem and commit again. Do not skip the hooks.

On every push, CI (`.github/workflows/ci.yml`) runs all worker unit tests **in four timezones** (UTC, Europe/Berlin, Pacific/Auckland, America/Los_Angeles), plus the format check, lint and the copy-paste detector. CI is the safety net: it runs everything, the hook only runs what is related. CI does not run the E2E tests or the root suites.

## 5. Code style

**Formatting** is Prettier's job: run `npm run format`, do not argue about it. Settings are in `worker/.prettierrc`.

**Names**

- `camelCase` for variables, parameters and functions (`daysToAdd`, `parseDateStr`). ESLint enforces it.
- `UPPER_SNAKE_CASE` only for fixed values defined once at module level (`MAX_LINE_OCTETS`). Objects created at runtime are camelCase.
- No abbreviations that not everyone knows (`url` and `id` are fine, `exp`, `t0` and `req` are not).
- Put the unit in the name when it is not obvious: `timeoutMs`, `oneHourFromNowInSeconds`.
- Name roles, not order: `startDateStr` / `endDateStr`, not `dateStr1` / `dateStr2`.
- Booleans start with `is`.

**Comments** say _why_, or what something means, never what the next line already says. If a comment explains a line of code, try a better name first. Explain tricks (`daysInMonth` has a comment because day `0` of the next month is not obvious) and rules from outside (the 75-octet limit of the ICS format).

**Loops**: use `map`, `filter` and `join` when you turn one list into another. Use a plain `for` or `for...of` when you carry state across iterations or need to stop early (counting streaks, folding a line).

**Errors**: a function that gets invalid input throws a `RangeError` with a clear message, for every kind of invalid input (wrong type or wrong value), so callers need one `catch`. Where a safe fallback is right (an unknown timezone), the **service** decides it, not the date code.

**Libraries**: prefer what the platform has (`Intl`, `TextEncoder`, `Date.UTC`). There is no date library on purpose. Adding a dependency needs a reason you can write in one sentence; pin development tools to an exact version when their output must not change (Prettier is pinned).

**Know the limits of the tools**: Prettier, ESLint and the copy-paste detector currently cover only the newer modules (`worker/src/time`, `worker/src/insights`, `worker/src/referral`, `worker/src/calendar`, the routes `worker/src/routes/insights.js` and `referral.js`, their tests, and the E2E tests). The older worker code uses a different style and is left alone on purpose, because reformatting it would bury the history. New code goes inside the tools' scope from the start. ESLint reports real mistakes as errors and style smells (complexity, long functions, magic numbers) as warnings: a warning is either fixed in a refactor commit or written down as known.

## 6. Testing

- **Contract first.** A comment above each `describe` states what the function promises, before the tests. Tests are `Given / When / Then`, one reason to fail per test, and a table (`it.each`) for similar inputs.
- **Test what can really happen.** Boundaries (leap days, the 74/75/76 octet limits), invalid input, and daylight-saving days; not years nobody uses.
- **Same result everywhere.** Pass the clock in, and run the date code under several timezones: `TZ=Pacific/Auckland npm test`. The DST dates in the tests are European, so Europe/Berlin must be one of the zones.
- **Coverage is a floor, not a goal.** It shows what no test ran; it does not show that a test would notice a wrong result. When in doubt, break the code on purpose (change a `<=` to `<`) and check that a test fails.
- **Fakes, not network.** Unit and E2E tests never call a real service. E2E tests intercept every request in the browser (`page.route`), start the frontend through `worker/test/e2e/helpers/environment.js`, and fake the logged-in user. A real database is for the few tests that need one (triggers, policies), in rolled-back transactions.
- **An E2E test changes with the code.** Write a small one early, even if it is red, and realign it as the feature grows; write down each change and why.

## 7. Tools

| Tool                           | Used for                                                 |
| ------------------------------ | -------------------------------------------------------- |
| Vitest, `@vitest/coverage-v8`  | unit tests and coverage                                  |
| Playwright                     | end-to-end tests                                         |
| Prettier, ESLint, jscpd        | formatting, lint, copy-paste detection                   |
| Husky, lint-staged, commitlint | the commit hooks                                         |
| GitHub Actions                 | CI                                                       |
| CodeRabbit                     | optional: suggestions on a pull request, used now and then, not on every commit; it reviews, it does not run tests |
| Claude Code, Cursor            | AI assistance, see below                                 |

## 8. AI assistance

AI tools are used in this project. The rule is the same as for any code: **you review it, you understand it, and you can explain every line you commit.** If you cannot explain a change, do not commit it; ask. AI output follows this guide like anything else: tests first, small commits, names and comments that a stranger can read.
