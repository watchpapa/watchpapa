import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  { ignores: ["node_modules", "coverage"] },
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
    // Names from outside are snake_case: database columns, TMDB and Discord
    // fields, postgres.js options. Variables and functions stay camelCase.
    files: [
      "src/{admin,announcements,content,import,lib,notify,pageMeta,rewards,routes,tmdb}/**/*.js",
      "src/{alerts,cron,db,monitors,searchQuery}.js",
      "test/**/*.js",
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
  prettier,
];
