import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  {
    // Linted only where Prettier is enforced: the code written under the new
    // workflow. The older worker code is left out on purpose (see .prettierignore).
    ignores: [
      "node_modules",
      "coverage",
      "src/*.js",
      "!src/alerts.js",
      "!src/audit.js",
      "!src/auditActions.js",
      "!src/auth.js",
      "!src/cron.js",
      "!src/db.js",
      "!src/env.js",
      "!src/httpStatus.js",
      "!src/monitors.js",
      "!src/ratelimit.js",
      "!src/trafficGuard.js",
      "src/routes/*",
      "!src/routes/insights.js",
      "!src/routes/referral.js",
      "src/tmdb/*",
      "!src/tmdb/client.js",
      "!src/tmdb/idList.js",
      "!src/tmdb/language.js",
      "!src/tmdb/locale.js",
      "!src/tmdb/lists.js",
      "!src/tmdb/nsfw.js",
      "!src/tmdb/recommend.js",
      "src/lib/*",
      "src/import/*",
      "!src/import/advance.js",
      "!src/import/commit.js",
      "!src/import/filmKey.js",
      "!src/import/jobRepo.js",
      "!src/import/rows.js",
      "!src/import/resolve.js",
      "!src/lib/csv.js",
      "!src/lib/letterboxdUri.js",
      "test/*.test.js",
      "!test/dates.test.js",
      "!test/streaks.test.js",
      "!test/ics.test.js",
      "!test/insightsService.test.js",
      "!test/insightsRoutes.test.js",
      "!test/referralRoutes.test.js",
      "!test/referralService.test.js",
      "!test/audit.test.js",
      "!test/alerts.test.js",
      "!test/auth.test.js",
      "!test/monitors.test.js",
      "!test/monitorsRun.test.js",
      "!test/csv.test.js",
      "!test/importResolve.test.js",
      "!test/client.test.js",
      "!test/locale.test.js",
      "!test/nsfw.test.js",
      "!test/recommend.test.js",
      "!test/tmdbFetch.test.js",
      "!test/trafficGuard.test.js",
      "!test/auditLog.test.js",
      "!test/ratelimit.test.js",
      "!test/env.test.js",
    ],
  },
  js.configs.recommended,
  {
    // `caches` is a Workers runtime global that Node does not list.
    languageOptions: { globals: { ...globals.node, caches: "readonly" } },
    rules: {
      // Real mistakes: errors (they come from js.configs.recommended above).
      // Clean-code smells: warnings, so they show up without blocking a commit.
      // Each warning is either fixed in a refactor commit or documented as known.
      complexity: ["warn", 8],
      "max-lines-per-function": [
        "warn",
        { max: 30, skipBlankLines: true, skipComments: true },
      ],
      "max-params": ["warn", 3],
      "no-magic-numbers": [
        "warn",
        { ignore: [-1, 0, 1, 2], ignoreArrayIndexes: true },
      ],
      "no-shadow": "warn",
      // Naming: camelCase, but ALL_CAPS constants (MAX_LINE_OCTETS) are allowed.
      camelcase: "error",
      eqeqeq: "error",
      "prefer-const": "error",
      "no-var": "error",
      curly: "error",
    },
  },
  {
    // Names from outside are snake_case: postgres.js options, Discord and TMDB
    // fields. Variables and functions stay camelCase.
    files: [
      "src/db.js",
      "src/alerts.js",
      "src/monitors.js",
      "src/tmdb/**/*.js",
      "src/import/**/*.js",
      "src/cron.js",
      "test/nsfw.test.js",
      "test/client.test.js",
      "test/locale.test.js",
      "test/importResolve.test.js",
    ],
    rules: { camelcase: ["error", { properties: "never" }] },
  },
  {
    // Tests are full of literal numbers and long `describe` blocks by design.
    files: ["test/**/*.js"],
    rules: {
      "no-magic-numbers": "off",
      "max-lines-per-function": "off",
      complexity: "off",
    },
  },
  {
    // E2E and database tests use names from outside: Supabase replies are snake_case by
    // contract (access_token, created_at, ...), and postgres.js has options like fetch_types.
    // Variables and functions must still be camelCase.
    files: ["test/e2e/**/*.js", "test/db/**/*.js", "test/monitors*.test.js"],
    rules: { camelcase: ["error", { properties: "never" }] },
  },
  prettier,
];
