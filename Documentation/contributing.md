# Contributing to watchpapa.tv

This guide shows you how to set up a local copy of watchpapa.tv, make a change and check it. It also covers how we work (commits, hooks, code style and tests), configuration, deployment and common setup problems. You need basic knowledge of Git, npm and the command line.

For what the system does and where things are, read [CONTEXT.md](../CONTEXT.md) (routes, schema, conventions) and the [README](../README.md).

## Table of contents

- [Before you start](#before-you-start)
- [Set up a local copy](#set-up-a-local-copy)
- [Configuration](#configuration)
- [Project layout](#project-layout)
- [How we work](#how-we-work)
- [Project rules](#project-rules)
- [Code style](#code-style)
- [Commits and what the hooks check](#commits-and-what-the-hooks-check)
- [Testing](#testing)
- [Tools](#tools)
- [AI assistance](#ai-assistance)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Report a bug or ask a question](#report-a-bug-or-ask-a-question)

## Before you start

watchpapa.tv is a personal project under an all-rights-reserved license. The project does not accept outside contributions without written permission. To offer help, contact the owner through the [contact page](https://watchpapa.tv/contact) first. This guide is for people who have been invited.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Set up a local copy

### Prerequisites

* Node.js 22 and npm
  ```sh
  node --version   # should print v22.x
  ```
* An application programming interface (API) key for [The Movie Database (TMDB)](https://www.themoviedb.org/settings/api)
* A Supabase project that has the watchpapa schema. You need its uniform resource locator (URL), publishable key and session-pooler connection string. The numbered files in [Backend/src/db/migrations/](../Backend/src/db/migrations/) create the schema.

### Installation

1. Clone the repository.
   ```sh
   git clone https://github.com/watchpapa/watchpapa.git
   cd watchpapa
   ```
2. Install the packages for the Worker and the frontend.
   ```sh
   (cd worker && npm install) && (cd Frontend && npm install)
   ```
   Both installs finish without errors. Installing in `worker/` also installs the git hooks (see [Commits and what the hooks check](#commits-and-what-the-hooks-check)). Only the root test suites need the root `package.json`.

### Check that everything works

These checks need no keys and no database.

```sh
cd worker
npm test                 # unit tests (Vitest), a few seconds
npm run format:check     # Prettier
npm run lint             # ESLint
npm run dup              # copy-paste detector
```

The end-to-end tests drive a real browser. Install the browser once with `cd Frontend && npx playwright install chromium`. Then run `cd worker && npm run test:e2e` (or `npm run test:e2e` from the repository root).

### Run the app locally

1. Create the local configuration files from the examples. Then add your TMDB key and your Supabase URL and key.
   ```sh
   cp worker/.dev.vars.example worker/.dev.vars   # TMDB_API_KEY_SECRET
   cp Frontend/.env.example Frontend/.env         # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
   ```
2. Start the Worker API. Put the database connection string in a shell variable, not in `.dev.vars`.
   ```sh
   export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="postgres://USER:PASS@HOST:5432/postgres?sslmode=require"
   cd worker && npm run dev
   ```
   Wrangler starts the API on `http://localhost:8787`.
3. Open a second terminal and check that the API runs.
   ```sh
   curl http://localhost:8787/health
   ```
   You should see this output.
   ```json
   {"status":"ok"}
   ```
4. Start the frontend from the repository root.
   ```sh
   cd Frontend && npm run dev
   ```
5. Open `http://localhost:5173`. The home page shows live posters from TMDB. Vite forwards `/api` requests to the Worker, so you do not need to configure cross-origin access locally.

### Next steps

- [How we work](#how-we-work)
- [Testing](#testing)

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Configuration

| What | Where | Notes |
|---|---|---|
| TMDB API key | `worker/.dev.vars` locally. `wrangler secret put TMDB_API_KEY_SECRET` in production. | A secret. Never commit it. |
| Database connection | Shell variable `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` locally. `HYPERDRIVE` binding in production. | Use the Supabase session pooler URL. |
| Worker settings | `vars` in [worker/wrangler.jsonc](../worker/wrangler.jsonc) | `ALLOWED_ORIGINS`, `SUPABASE_URL`, `BATCH_MAX`, `BATCH_SUBREQ_BUDGET`, `IMPORT_CHUNK_MAX`, `RELEASES_MAX_SHOWS`, `SITEMAP_PAGES`, `RECOMMENDATIONS_MAX_SEEDS`, `RECOMMENDATIONS_PROVIDER_CHECK_MAX`, `SHOW_STATUS_BACKFILL_MAX` |
| Rate limits and cron | `worker/wrangler.jsonc` | The `RL_GLOBAL` and `RL_MUTATION` bindings, and two cron triggers (imports every minute, notifications every two) |
| Frontend settings | `Frontend/.env` locally. Pages environment variables in production. | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL` |
| Test settings | Root `.env` | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. The smoke tests also read `VITE_SUPABASE_PUBLISHABLE_KEY` from `Frontend/.env`. |
| Backup and deploy secrets | GitHub Actions secrets | `SUPABASE_DB_POOLER_URL`, `AGE_PUBLIC_KEY`, `R2_*`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| Database schema | `Backend/src/db/migrations/` | Numbered Structured Query Language (SQL) migrations that you only append to |

> [!IMPORTANT]
> In production, set `VITE_API_BASE_URL` to `https://api.watchpapa.tv`. The frontend calls the Worker from another origin. Without this value, the app cannot reach the API.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Project layout

```text
watchpapa/
├── Frontend/                 # React app (Cloudflare Pages)
│   ├── functions/            #   Pages Function: real 404s and link-preview tags
│   ├── src/pages/            #   one component per route: app/, auth/, admin/
│   ├── src/features/         #   data hooks grouped by domain (content, rating, follows)
│   ├── src/components/       #   shared interface components
│   └── src/lib/              #   API client, Supabase client, TMDB image URLs
├── worker/                   # Cloudflare Worker API (Hono)
│   ├── src/routes/           #   one file per route group, admin routes in routes/admin/
│   ├── src/tmdb/             #   TMDB client, normalization, recommendations, adult-content filter
│   ├── src/import/           #   comma-separated values (CSV) import: resolve titles, commit rows
│   ├── src/time/             #   pure date and timezone functions
│   ├── src/insights/         #   watch streaks: pure logic, service, SQL
│   ├── src/referral/         #   using a referral code: rules, SQL, wiring
│   ├── src/calendar/         #   ICS (calendar file) serializer, not used by a route yet
│   ├── test/                 #   Vitest unit tests; e2e/ (browser tests) and db/ (database tests) have their own scripts
│   └── wrangler.jsonc        #   bindings, variables, cron trigger, routes
├── Backend/src/db/migrations/  # numbered SQL migrations
├── scripts/db-backup.sh      # nightly encrypted database backup
├── tests/                    # rls_tests, unit, backup, smoke
├── Documentation/            # user guides, deployment, database, security, compliance
├── .github/workflows/        # worker tests (CI), nightly database backup, manual Worker deploy
└── CONTEXT.md                # codebase reference: routes, schema, conventions
```

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## How we work

To make a change, follow these steps.

1. Agree on the change with the owner. See [Before you start](#before-you-start).
2. Create a branch for your change. A push to the `production` branch deploys automatically, so do not push to it directly.
3. Make the change. Follow the [project rules](#project-rules) and the [code style](#code-style).
4. Run the tests that cover your change. See [Testing](#testing).
5. Update `CONTEXT.md` and any other documentation that the change affects.
6. Commit your work in small steps. Follow [Commits and what the hooks check](#commits-and-what-the-hooks-check).
7. Open a pull request and describe what you changed and why.

These habits apply to every change.

- **One change, one commit.** A commit does one thing and its message says why, not only what.
- **Tests first where the behaviour is new.** Write the test, see it fail for the right reason (not because of a typo or a broken setup), then write the code. In the history this shows as a `test(...)` commit followed by a `feat(...)` commit.
- **Refactor in small steps.** Pick one smell (duplicated code, a magic number, a name that says nothing), make sure the tests are green, change only that, run the tests again, commit as `refactor(...)`. A refactor commit never changes behaviour. If you find a bug on the way, fix it in its own commit with a failing test first.
- **Pure functions where you can.** Code that touches the outside world (database, network, the clock) is passed in as an argument, so it can be tested with a fake. The date code never reads the clock: `now` is a parameter.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Project rules

Follow these rules when you change code.

- Never store content such as movies, shows or people. Read it live through the Worker. Use the hooks in `Frontend/src/features/content/` to call those endpoints.
- Key user tables by `tmdb_id`. The frontend reads them with supabase-js under row-level security (RLS). Route anything that needs several tables at once through the Worker.
- Do not pass arrays as bind parameters in Worker queries. The database connection sets `fetch_types: false`, so `= ANY(${arr})` fails. Pass a comma-separated string with `string_to_array(...)` or use `IN ${sql(arr)}`.
- Add a new numbered migration file. Do not edit an existing one.
- Update [CONTEXT.md](../CONTEXT.md) after every meaningful change.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Code style

For the principles behind these rules, with the code that shows each one and where the code falls short, read [Clean code principles](clean-code-principles.md).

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

**Know the limits of the tools**: Prettier, ESLint and the copy-paste detector cover the whole Worker (`src/` and, except for the copy-paste detector, `test/`), so a new file is checked without being added anywhere. The frontend has none of these tools except its own ESLint; the pure rules in `Frontend/src/lib/` can be tested with Node's built-in runner (`npm test` in `Frontend/`, tests in `Frontend/test/`), which neither CI nor the commit hook runs yet. Components and hooks have no unit tests. ESLint reports real mistakes as errors and style smells (complexity, long functions, magic numbers) as warnings: a warning is either fixed in a refactor commit or written down as known. To clean up code that has no tests, first pin its behaviour with tests, then refactor in small commits.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Commits and what the hooks check

A clear commit message tells the next reader what changed and why. Messages follow [Conventional Commits](https://www.conventionalcommits.org/). Follow these rules.

1. Use this structure.
   ```text
   <type>(<scope>): <summary>

   <body>

   <footer>
   ```
2. Choose one type.

   | Type | Use for |
   |---|---|
   | `feat` | A new feature |
   | `fix` | A bug fix |
   | `docs` | A documentation change |
   | `refactor` | A code change that does not alter behavior |
   | `test` | A new or updated test |
   | `style` | Formatting only, no change to what the code does |
   | `ci` | A change to the CI configuration |
   | `chore` | Build, tooling or dependency work |

3. Add a scope in brackets when it helps. Use the part of the project that changed, such as `worker`, `frontend`, `db` or a module like `time`.
4. Write the summary in the imperative mood. Start with a verb, as in "Add follow limit check". Keep it under 72 characters. Do not end it with a period. The hook rejects a first line over 100 characters.
5. Leave one blank line after the summary. Use the body to explain why you made the change, not what the code does. Wrap lines at 72 characters. The hook does not check body lines.
6. Make one logical change per commit. Do not mix a fix with a refactor.
7. Put references in the footer, such as `Closes #12`.

This is a good example.

```text
fix(worker): stop passing arrays as bind parameters

The database connection sets fetch_types: false, so = ANY(${arr})
fails with a 500 error. Pass a comma-separated string instead.

Closes #12
```

A refactor commit with a module as its scope looks like this: `refactor(time): extract daysInMonth to explain the Date trick`.

On every commit, git hooks (Husky) run:

1. **ESLint** and the **Prettier check** on the staged JavaScript files,
2. **the unit tests related to those files** (Vitest looks at what imports what),
3. **commitlint** on the message.

If a hook fails, the commit does not happen: fix the problem and commit again. Do not skip the hooks.

On every push, CI (`.github/workflows/ci.yml`) runs all worker unit tests **in four timezones** (UTC, Europe/Berlin, Pacific/Auckland, America/Los_Angeles), plus the format check, lint and the copy-paste detector. CI is the safety net: it runs everything, the hook only runs what is related. A second job, `database`, runs the database tests (`npm run test:db`) once, in a throwaway Postgres container on the runner; it also starts when a migration in `Backend/src/db/migrations` changes. CI does not run the E2E tests or the root suites.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Testing

**Where tests live**

| What | Where | Run with |
| --- | --- | --- |
| Unit tests of the Worker | `worker/test/*.test.js` | `cd worker && npm test` |
| End-to-end tests (browser, network faked) | `worker/test/e2e/` | `cd worker && npm run test:e2e` |
| Database tests (a throwaway Postgres in Docker, no real data) | `worker/test/db/` | `cd worker && npm run test:db`, needs Docker running |
| Database policy tests (live database, rolled back) | `tests/rls_tests/` | `npm run test:rls` from the root, needs `.env` |
| Other root suites (unit, backup, smoke) | `tests/` | see the table of commands below |

A test file next to the code it covers is named after the module: `worker/src/time/dates.js` is tested in `worker/test/dates.test.js`.

**How we test**

- **Contract first.** A comment above each `describe` states what the function promises, before the tests. Tests are `Given / When / Then`, one reason to fail per test, and a table (`it.each`) for similar inputs.
- **Test what can really happen.** Boundaries (leap days, the 74/75/76 octet limits), invalid input, and daylight-saving days; not years nobody uses.
- **Same result everywhere.** Pass the clock in, and run the date code under several timezones: `TZ=Pacific/Auckland npm test`. The DST dates in the tests are European, so Europe/Berlin must be one of the zones.
- **Coverage is a floor, not a goal.** It shows what no test ran; it does not show that a test would notice a wrong result. When in doubt, break the code on purpose (change a `<=` to `<`) and check that a test fails.
- **Fakes, not network.** Unit and E2E tests never call a real service. E2E tests intercept every request in the browser (`page.route`), start the frontend through `worker/test/e2e/helpers/environment.js`, and fake the logged-in user. A real database is for the few tests that need one (triggers, policies), in rolled-back transactions.
- **An E2E test changes with the code.** Write a small one early, even if it is red, and realign it as the feature grows; write down each change and why.

**Commands**

Run `npm install` once in the repository root before you run the root test suites.

| Command | Where | What it does |
|---|---|---|
| `npm run dev` | `Frontend/` | Starts the Vite development server |
| `npm run build` | `Frontend/` | Creates a production build in `dist/` |
| `npm run lint` | `Frontend/` | Runs ESLint |
| `npm test` | `Frontend/` | Runs the tests of the frontend's pure rules (`node --test`) |
| `npm run dev` | `worker/` | Starts the Worker locally with Wrangler |
| `npm test` | `worker/` | Runs the Worker unit tests |
| `npm run test:db` | `worker/` | Runs the database tests in a throwaway Postgres container. Needs Docker. |
| `npm run test:rls` | root | Tests the RLS policies and audit triggers against a live database inside rolled-back transactions |
| `npm run test:unit` | root | Tests the breached-password check and the password-write guard |
| `npm run test:e2e` | root | Runs Playwright against the real interface with all network calls mocked. Run `cd Frontend && npx playwright install chromium` first. |
| `npm run test:backup` | root | Tests the backup pipeline and runs a restore test. Needs Docker and [`age`](https://github.com/FiloSottile/age). |
| `npm run test:smoke` | root | Checks the live Supabase project and a Worker. Creates and deletes one temporary user. The Worker is `https://api.watchpapa.tv` unless you set `WORKER_URL`. |

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Tools

| Tool | Used for |
| --- | --- |
| Vitest, `@vitest/coverage-v8` | unit tests and coverage |
| Playwright | end-to-end tests |
| Prettier, ESLint, jscpd | formatting, lint, copy-paste detection |
| Husky, lint-staged, commitlint | the commit hooks |
| GitHub Actions | CI |
| CodeRabbit | optional: suggestions on a pull request, used now and then, not on every commit; it reviews, it does not run tests |
| Claude Code, Cursor | AI assistance, see below |

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## AI assistance

AI tools are used in this project. The rule is the same as for any code: **you review it, you understand it, and you can explain every line you commit.** If you cannot explain a change, do not commit it; ask. AI output follows this guide like anything else: tests first, small commits, names and comments that a stranger can read.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Deployment

A push to the `production` branch deploys both parts automatically.

| Part | How it deploys |
|---|---|
| Frontend | Cloudflare Pages git build. The project is `watchpapa` and the root directory is `Frontend/`. |
| Worker API | Cloudflare Workers Builds. The project is `watchpapa-api` and the root directory is `worker/`. The API runs at `api.watchpapa.tv`. |
| Database | You apply new files from `Backend/src/db/migrations/` to Supabase. |

If Workers Builds is unavailable, run the **Deploy Worker (manual backup)** workflow from the GitHub Actions tab.

A nightly GitHub Actions job backs up the database. It runs `pg_dump`, encrypts the dump with `age` and uploads it to a private Cloudflare R2 bucket. The bucket keeps backups for 30 days. The Supabase Free plan has no built-in backups. [deployment.md](deployment.md) describes the secrets and the restore steps.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Troubleshooting

These problems can appear while you work on a local copy. For problems on the live site, read the troubleshooting table in [deployment.md](deployment.md).

| Problem | What to check |
|---|---|
| The Worker returns 500 errors on user-data routes | Run `npx wrangler tail` and check the Hyperdrive binding identifier (ID) in `wrangler.jsonc`. Also check that no query passes an array as a bind parameter. |
| A background import stops | Run `npx wrangler tail` and look for `[IMPORT]` lines every minute. The next run retries a step that fails. |

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>

## Report a bug or ask a question

To report a bug or ask a question, [open an issue](https://github.com/watchpapa/watchpapa/issues) or use the [contact page](https://watchpapa.tv/contact). Include the steps that cause the problem and what you expected to happen.

<p align="right">(<a href="#contributing-to-watchpapatv">back to top</a>)</p>
