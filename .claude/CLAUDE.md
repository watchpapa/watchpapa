# Project Instructions

All paths are relative to the repository root.

## Before writing code

Read the parts of these that cover what you are about to change. They are the source of truth; the lists below are the short version.

- `Documentation/contributing.md`: project rules, code style, testing, commits
- `Documentation/clean-code-principles.md`: each principle with an example in the code
- `CONTEXT.md`: routes, schema, key conventions, common workflow patterns

To check signed-in pages, use the test account in `CLAUDE.local.md` (ignored by git, only on the owner's machine). Never copy its password into a tracked file.

## Clean code

- `camelCase` names; `UPPER_SNAKE_CASE` only for fixed module-level values. Put the unit or role in the name, no uncommon abbreviations, booleans start with `is`.
- No magic numbers. Small functions with one job.
- Comments say why, not what.
- Route (HTTP), service (rules) and repository (SQL) are separate. The database, network and clock are passed in.
- Invalid input throws a `RangeError`. Safe fallbacks are decided in the service.
- No duplication, and build nothing that has no caller yet.
- Prefer platform features over a new dependency; a new one needs a one-sentence reason.
- A refactoring takes one smell at a time, never changes behaviour and has its own commit.
- Prettier, ESLint and jscpd check the whole Worker. Code without tests gets its behaviour pinned by tests before it is refactored, each in its own commit.

## Testing

- Test first for new behaviour, and see it fail for the right reason. A bug fix starts with a failing test.
- A contract comment above each `describe`; Given / When / Then; one reason to fail per test; `it.each` for similar inputs.
- Unit and E2E tests never call a real service. Use a real database only for what needs one (SQL, triggers, policies).
- Pass the clock in; date code must pass in several time zones, including Europe/Berlin.
- Coverage is a floor. When in doubt, break the code on purpose and check that a test fails.
- In `worker/`, run `npm test`, `npm run format:check`, `npm run lint` and `npm run dup` before saying the work is done; `npm run test:db` for SQL or migrations (needs Docker).

## Project rules

- Never store movie, show or people content; read it live from TMDB through the Worker. User tables are keyed by `tmdb_id`.
- No array bind parameters in Worker SQL (`fetch_types: false`): use `IN ${sql(arr)}` or `string_to_array`.
- Migrations are one-way: add a new numbered file, never edit an applied one.
- Watch the Worker Free-plan limits (50 subrequests, 10 ms CPU per request).
- UI that shows watch-provider data credits JustWatch.
- Do not add a `wrangler.toml` to `Frontend/`.
- Conventional Commits, one logical change per commit, never skip the hooks. The hook blocks a red commit, so commit a unit test together with its fix.
- Do not create a new branch unless the user asks; make changes on the current branch. This overrides the branch step in `Documentation/contributing.md`, which is for invited contributors.
- A push to `production` deploys: push only when the user says so.

## Security

Apply to every change:

- Every Worker query on user data is scoped to the signed-in user: the Worker's database role bypasses RLS.
- Every new table has RLS and a test in `tests/rls_tests/`.
- A new `SECURITY DEFINER` function checks the caller itself and has `EXECUTE` revoked from `anon` and `authenticated` explicitly unless they need it (`REVOKE ... FROM PUBLIC` is not enough).
- SQL is parameterized, each route validates its input, mutations use `auditLog()` with an allowlist and the mutation rate limit.
- Roles are read from the database, never from the token.
- Secrets never go into the repo, the frontend bundle, logs or error responses.

Record concerns as you find them:

- The moment you find a weakness, risk or security incident, including in code you were only reading, write it into `Documentation/security/security.md` (under the matching threat, or "Other threats") with the date, the impact and its status, and tell the user in your reply. Do not wait until the task is done.
- When one is fixed, update its entry.
- **The repository is public.** Never write secrets, personal data or step-by-step exploit instructions. If an unfixed weakness is serious, ask the user before committing or pushing the note.
- For a possible exposure of personal data, tell the user at once and follow `Documentation/compliance/DATA_BREACH_RESPONSE_PLAN.md` (72-hour deadline).

## Keep the documentation current

Updating docs is part of the change, not a later task. Do not describe things that no longer exist.

| When you change | Also update |
|---|---|
| Anything meaningful | `CONTEXT.md` |
| Tables, policies or functions | `Documentation/database/schema.md` (re-run the queries at its end) and the migration table in `CONTEXT.md` |
| Infrastructure, deploys, secrets, config | `Documentation/deployment.md`, `Documentation/tech-stack.md`, `Documentation/contributing.md` |
| Auth, access control, data flows, security | `Documentation/security/security.md` |
| Plans, limits, referrals, rewards | `Documentation/subscription_system.md` |
| Announcements | `Documentation/announcements_system.md` |
| Something users see or do | `Documentation/tutorial.md`, `how-to.md`, `How-Tos/`, `about.md`, `conceptual.md`, `releases.md`, and the footer pages in `StaticInfoPages` |
| What personal data is collected or who processes it | `Documentation/compliance/` and the privacy page. A new processor needs notice to users 30 days ahead: tell the user first |
| Code that `Documentation/clean-code-principles.md` links to | Its line numbers |

Each compliance document has a `*_GOOGLE_DOCS.txt` twin: edit both together.
