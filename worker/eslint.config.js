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
      "!src/requestBody.js",
      "!src/uuid.js",
      "!src/plans.js",
      "!src/paging.js",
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
      "!src/routes/admin",
      "src/routes/admin/*",
      "!src/routes/admin/auditLog.js",
      "!src/routes/admin/referrals.js",
      "!src/routes/admin/tierRewards.js",
      "!src/routes/admin/rewardCodes.js",
      "!src/routes/admin/stats.js",
      "!src/routes/admin/users.js",
      "!src/routes/admin/index.js",
      "!src/routes/admin/announcements.js",
      "!src/routes/announcements.js",
      "!src/routes/rewards.js",
      "!src/routes/import.js",
      "!src/routes/insights.js",
      "!src/routes/referral.js",
      "src/tmdb/*",
      "!src/tmdb/pathIds.js",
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
      "!src/import/validateJob.js",
      "!src/import/resolve.js",
      "!src/lib/csv.js",
      "!src/lib/letterboxdUri.js",
      "test/discover.test.js",
      "test/meta.test.js",
      "test/normalize.test.js",
      "test/pagesMiddleware.test.js",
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
      "src/routes/import.js",
      "src/rewards/**/*.js",
      "src/admin/**/*.js",
      "src/announcements/**/*.js",
      "test/nsfw.test.js",
      "test/client.test.js",
      "test/locale.test.js",
      "test/importResolve.test.js",
      "test/importRoutes.test.js",
      "test/rewardsRoute.test.js",
      "test/announcementsRoute.test.js",
      "test/admin*.test.js",
      "test/content*.test.js",
      "test/publicRoutes.test.js",
      "test/metaRoute.test.js",
      "src/routes/rewards.js",
      "src/routes/announcements.js",
      "src/routes/admin/announcements.js",
      "src/routes/admin/index.js",
      "src/routes/admin/users.js",
      "src/routes/admin/stats.js",
      "src/routes/admin/rewardCodes.js",
      "src/routes/admin/tierRewards.js",
      "src/routes/admin/referrals.js",
      "src/routes/admin/auditLog.js",
      "test/tierRewards.test.js",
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
